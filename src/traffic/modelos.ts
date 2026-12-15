import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Modelos low-poly de los vehículos, solo con cajas y cilindros de colores planos (sin modelos externos ni fotos).
 * Marco local: +z hacia delante, +x a la izquierda del conductor, y arriba, origen en el centro del vehículo a ras de suelo.
 * Cada modelo se separa por material para poder instanciar: pintura (el color de la carrocería lo pone cada vehículo),
 * detalles (paragolpes, faros, parrilla… colores fijos), vidrios (translúcidos, para ver al conductor) y luces de freno.
 */
export interface ModeloGeo {
  pintura: THREE.BufferGeometry;
  detalles: THREE.BufferGeometry;
  vidrio: THREE.BufferGeometry | null;
  luces: THREE.BufferGeometry;
  /** Faros delanteros (material sin iluminación: brillan de noche) y puntos donde va su halo (coordenadas locales). */
  faros: THREE.BufferGeometry;
  haloFaros: [number, number, number][];
  /** Centros de las ruedas (x, z) y su radio / ancho. */
  ruedas: [number, number][];
  radioRueda: number;
  anchoRueda: number;
  /** Posición (x, y del torso, z) del conductor de un auto; null en motos (lo dibuja el sistema de NPCs). */
  conductor: [number, number, number] | null;
  /** Moto: altura del asiento y z del jinete. */
  jinete: { y: number; z: number } | null;
}

const COL = { vidrio: '#3b4a5e', oscuro: '#1d1e22', faro: '#fff1b8', placa: '#ecebe3', gris: '#6f747c', cromo: '#b8bdc4', luzFreno: '#ff2a1a', blanco: '#f4f4f0', taxiBanda: '#1d1d20' };

function colorear(g: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const c = new THREE.Color(color), n = g.attributes.position.count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}
/** Caja de w×h×d con centro (x, y, z); `frente` y `atras` acortan el borde superior (parabrisas y luneta inclinados). */
function caja(w: number, h: number, d: number, color: string, x: number, y: number, z: number, frente = 0, atras = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const p = g.attributes.position;
  if (frente || atras) for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setZ(i, p.getZ(i) > 0 ? p.getZ(i) - frente : p.getZ(i) + atras);
  g.translate(x, y, z);
  return colorear(g, color);
}
function cilindro(r: number, h: number, color: string, x: number, y: number, z: number, ejeX = false): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r, r, h, 8);
  if (ejeX) g.rotateZ(Math.PI / 2);
  g.translate(x, y, z);
  return colorear(g, color);
}
function unir(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const gs = parts.map((p) => { const q = p.index ? p.toNonIndexed() : p; q.deleteAttribute('uv'); return q; });
  return mergeGeometries(gs, false)!;
}

interface PerfilAuto {
  largo: number; ancho: number; alto: number;
  /** Altura de los bajos, de la línea de cintura y z de la cabina (trasera / delantera en su base); inclinación del parabrisas y la luneta. */
  libre: number; cintura: number; zAtras: number; zFrente: number; frente: number; atras: number;
  radio: number; ejeDel: number; ejeTras: number;
}

function auto(id: string): ModeloGeo {
  const P: Record<string, PerfilAuto> = {
    sedan: { largo: 4.5, ancho: 1.78, alto: 1.42, libre: 0.3, cintura: 0.88, zAtras: -1.4, zFrente: 0.7, frente: 0.5, atras: 0.4, radio: 0.31, ejeDel: 1.4, ejeTras: -1.35 },
    hatchback: { largo: 3.9, ancho: 1.7, alto: 1.5, libre: 0.3, cintura: 0.9, zAtras: -1.7, zFrente: 0.55, frente: 0.45, atras: 0.12, radio: 0.29, ejeDel: 1.2, ejeTras: -1.15 },
    vagoneta: { largo: 4.6, ancho: 1.85, alto: 1.72, libre: 0.34, cintura: 1.02, zAtras: -2.15, zFrente: 0.85, frente: 0.4, atras: 0.1, radio: 0.35, ejeDel: 1.45, ejeTras: -1.4 },
    pickup: { largo: 5.2, ancho: 1.9, alto: 1.76, libre: 0.38, cintura: 1.02, zAtras: -0.8, zFrente: 0.9, frente: 0.45, atras: 0.1, radio: 0.38, ejeDel: 1.7, ejeTras: -1.65 },
    taxi: { largo: 4.2, ancho: 1.74, alto: 1.46, libre: 0.3, cintura: 0.9, zAtras: -1.3, zFrente: 0.65, frente: 0.45, atras: 0.35, radio: 0.3, ejeDel: 1.3, ejeTras: -1.25 },
  };
  const f = P[id];
  const L = f.largo / 2, A = f.ancho, zc = (f.zAtras + f.zFrente) / 2, hCab = f.alto - f.cintura;
  const pint: THREE.BufferGeometry[] = [], det: THREE.BufferGeometry[] = [], luz: THREE.BufferGeometry[] = [], vid: THREE.BufferGeometry[] = [], faro: THREE.BufferGeometry[] = [];
  const blanco = '#ffffff';
  // carrocería baja
  pint.push(caja(A, f.cintura - f.libre, f.largo, blanco, 0, (f.cintura + f.libre) / 2, 0));
  // cabina: vidrios inclinados, techo y columna central
  const topeZ0 = f.zAtras + f.atras, topeZ1 = f.zFrente - f.frente;
  if (id === 'pickup') {
    // caja de carga abierta: piso oscuro, tres paredes y portón
    const zb0 = -L, zb1 = f.zAtras, lb = zb1 - zb0, zbc = (zb0 + zb1) / 2;
    det.push(caja(A * 0.9, 0.06, lb, COL.oscuro, 0, f.cintura - 0.02, zbc));
    pint.push(caja(0.08, 0.38, lb, blanco, A / 2 - 0.04, f.cintura + 0.17, zbc), caja(0.08, 0.38, lb, blanco, -A / 2 + 0.04, f.cintura + 0.17, zbc));
    pint.push(caja(A, 0.38, 0.08, blanco, 0, f.cintura + 0.17, zb1 - 0.04), caja(A, 0.38, 0.08, blanco, 0, f.cintura + 0.17, zb0 + 0.04));
  }
  vid.push(caja(A * 0.9, hCab - 0.06, f.zFrente - f.zAtras, COL.vidrio, 0, (f.cintura + f.alto - 0.06) / 2, zc, f.frente, f.atras));
  pint.push(caja(A * 0.94, 0.07, Math.max(0.3, topeZ1 - topeZ0 + 0.08), blanco, 0, f.alto - 0.035, (topeZ0 + topeZ1) / 2));
  pint.push(caja(A * 0.93, hCab - 0.06, 0.07, blanco, 0, (f.cintura + f.alto - 0.06) / 2, (f.zAtras + f.zFrente) / 2 - 0.05));
  // detalles
  det.push(caja(A * 1.0, 0.2, 0.14, COL.oscuro, 0, f.libre + 0.1, L - 0.05), caja(A * 1.0, 0.2, 0.14, COL.oscuro, 0, f.libre + 0.1, -L + 0.05)); // paragolpes
  det.push(caja(A * 0.55, 0.14, 0.05, COL.oscuro, 0, f.cintura - 0.2, L + 0.01)); // parrilla
  for (const s of [-1, 1]) {
    faro.push(caja(0.3, 0.13, 0.06, COL.faro, s * A * 0.33, f.cintura - 0.12, L + 0.01)); // faros
    luz.push(caja(0.3, 0.13, 0.06, COL.luzFreno, s * A * 0.33, f.cintura - 0.12, -L - 0.01)); // luces de freno
    det.push(caja(0.1, 0.09, 0.18, COL.oscuro, s * (A / 2 + 0.07), f.cintura + 0.1, f.zFrente - 0.15)); // espejos
  }
  det.push(caja(0.42, 0.12, 0.02, COL.placa, 0, f.libre + 0.28, -L - 0.02), caja(0.42, 0.12, 0.02, COL.placa, 0, f.libre + 0.28, L + 0.02)); // placas
  det.push(caja(A * 0.9, 0.08, f.largo * 0.85, COL.oscuro, 0, f.libre + 0.03, 0)); // bajos
  if (id === 'vagoneta') for (const s of [-1, 1]) det.push(caja(0.05, 0.05, Math.abs(f.zFrente - f.zAtras) * 0.8, COL.oscuro, s * A * 0.4, f.alto + 0.04, zc - 0.1)); // barras de techo
  if (id === 'taxi') {
    det.push(caja(0.55, 0.16, 0.24, COL.blanco, 0, f.alto + 0.11, zc)); // cartel de taxi
    det.push(caja(0.4, 0.05, 0.26, COL.taxiBanda, 0, f.alto + 0.11, zc));
    for (const s of [-1, 1]) det.push(caja(0.02, 0.07, f.largo * 0.7, COL.taxiBanda, s * (A / 2 + 0.005), f.libre + 0.3, 0)); // franja lateral
  }
  if (id === 'pickup') luz.push(caja(0.26, 0.12, 0.05, COL.luzFreno, A * 0.36, f.cintura + 0.05, -L - 0.01), caja(0.26, 0.12, 0.05, COL.luzFreno, -A * 0.36, f.cintura + 0.05, -L - 0.01));
  const zCond = Math.min(f.zFrente - 0.45, zc + 0.2);
  return {
    pintura: unir(pint), detalles: unir(det), vidrio: unir(vid), luces: unir(luz), faros: unir(faro),
    haloFaros: [[A * 0.33, f.cintura - 0.12, L + 0.5], [-A * 0.33, f.cintura - 0.12, L + 0.5]],
    ruedas: [[A / 2 - 0.08, f.ejeDel], [-A / 2 + 0.08, f.ejeDel], [A / 2 - 0.08, f.ejeTras], [-A / 2 + 0.08, f.ejeTras]],
    radioRueda: f.radio, anchoRueda: 0.24, conductor: [A * 0.22, f.cintura - 0.03, zCond], jinete: null,
  };
}

function moto(id: string): ModeloGeo {
  const blanco = '#ffffff';
  const pint: THREE.BufferGeometry[] = [], det: THREE.BufferGeometry[] = [], luz: THREE.BufferGeometry[] = [], faro: THREE.BufferGeometry[] = [];
  let faroY = 0.88;
  const faroZ = 0.62;
  let radio: number, zDel: number, zTras: number, asiento: { y: number; z: number };
  if (id === 'scooter') {
    radio = 0.22; zDel = 0.6; zTras = -0.55; asiento = { y: 0.74, z: -0.3 };
    pint.push(caja(0.36, 0.34, 0.62, blanco, 0, 0.5, -0.42)); // carenado trasero
    pint.push(caja(0.34, 0.62, 0.12, blanco, 0, 0.66, 0.52, 0, 0.0)); // escudo delantero
    pint.push(caja(0.34, 0.07, 0.6, blanco, 0, 0.27, 0.12)); // plataforma para los pies
    pint.push(caja(0.2, 0.09, 0.42, blanco, 0, 0.5, 0.68)); // guardabarros
    det.push(caja(0.3, 0.1, 0.55, COL.oscuro, 0, 0.7, -0.3)); // asiento
    det.push(caja(0.6, 0.05, 0.05, COL.oscuro, 0, 1.0, 0.52), caja(0.05, 0.3, 0.05, COL.gris, 0, 0.85, 0.52)); // manillar
    faro.push(caja(0.18, 0.14, 0.08, COL.faro, 0, 0.88, 0.62));
    luz.push(caja(0.16, 0.07, 0.04, COL.luzFreno, 0, 0.58, -0.74));
  } else {
    const trabajo = id === 'trabajo';
    radio = 0.3; zDel = 0.7; zTras = -0.7; asiento = { y: 0.82, z: trabajo ? -0.12 : -0.25 };
    pint.push(caja(0.3, 0.24, 0.5, blanco, 0, 0.9, 0.2)); // tanque
    pint.push(caja(0.2, 0.1, 0.35, blanco, 0, 0.45, 0.78)); // guardabarros delantero
    pint.push(caja(0.24, 0.16, 0.4, blanco, 0, 0.74, -0.65)); // colín
    det.push(caja(0.27, 0.34, 0.42, COL.gris, 0, 0.5, 0.05)); // motor
    det.push(caja(0.3, 0.1, 0.62, COL.oscuro, 0, 0.8, trabajo ? -0.12 : -0.3)); // asiento
    det.push(caja(0.64, 0.05, 0.05, COL.oscuro, 0, 1.08, 0.5), caja(0.05, 0.4, 0.05, COL.gris, 0, 0.9, 0.5)); // manillar y horquilla
    faro.push(caja(0.18, 0.18, 0.09, COL.faro, 0, 0.95, 0.62)); faroY = 0.95;
    det.push(caja(0.08, 0.08, 0.6, COL.cromo, 0.2, 0.32, -0.45)); // escape
    luz.push(caja(0.16, 0.07, 0.04, COL.luzFreno, 0, 0.74, -0.86));
    if (trabajo) {
      det.push(caja(0.5, 0.04, 0.5, COL.oscuro, 0, 0.88, -0.96)); // parrilla trasera
      pint.push(caja(0.46, 0.42, 0.46, blanco, 0, 1.12, -0.96)); // caja de reparto
    }
  }
  det.push(caja(0.18, 0.08, 0.02, COL.placa, 0, 0.5, -1.0 + 0.1));
  return {
    pintura: unir(pint), detalles: unir(det), vidrio: null, luces: unir(luz), faros: unir(faro), haloFaros: [[0, faroY, faroZ + 0.4]],
    ruedas: [[0, zDel], [0, zTras]], radioRueda: radio, anchoRueda: id === 'scooter' ? 0.1 : 0.13, conductor: null, jinete: asiento,
  };
}

/** Rueda unitaria (radio 1, ancho 1 en x): neumático oscuro, llanta clara y una barra que deja ver el giro. */
export function ruedaGeo(): THREE.BufferGeometry {
  return unir([
    cilindro(1, 1, '#1c1c1f', 0, 0, 0, true),
    cilindro(0.55, 1.06, '#aeb3ba', 0, 0, 0, true),
    caja(1.08, 0.2, 1.7, '#5a5f66', 0, 0, 0),
  ]);
}

const cache = new Map<string, ModeloGeo>();
export function modeloGeo(id: string): ModeloGeo {
  let m = cache.get(id);
  if (!m) { m = id === 'scooter' || id === 'urbana' || id === 'trabajo' ? moto(id) : auto(id); cache.set(id, m); }
  return m;
}
