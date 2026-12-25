import * as THREE from 'three';
import { FERIA as F } from '../config/feria';
import { MapData } from '../map/MapData';
import { Solid } from '../physics/CollisionWorld';
import { rectSolid } from '../plaza/mobiliario';
import { lambert, mergeByMaterial } from './kit';

/** Punto de la feria en el mundo, con hacia dónde mira (yaw del mundo). */
export interface PuntoFeria { x: number; z: number; yaw: number }
/** Un kiosco que se puede destruir: su malla propia, su mostrador sólido y su huella (marco local de la manzana). */
export interface Kiosco {
  grupo: THREE.Group;
  solido: Solid;
  /** Centro en el mundo. */
  x: number; z: number;
  /** Huella en el marco local de la Manzana Uno: centro (a, b), medias dimensiones, y el marco (origen, giro). */
  a: number; b: number; mediaAncho: number; mediaFondo: number;
  ox: number; oz: number; th: number;
  /** Colores para los pedazos cuando se rompe. */
  colores: string[];
  roto: boolean;
  /** Segundos desde que se rompió (para rearmarlo). */
  rotoT: number;
}
export interface FeriaInfo {
  group: THREE.Group;
  kioscos: Kiosco[];
  solids: Solid[];
  /** Quien atiende cada kiosco (detrás del mostrador, mirando al pasillo). */
  vendedores: PuntoFeria[];
  /** Sitios donde la gente se para a mirar un kiosco (delante del mostrador, mirándolo). */
  mirar: PuntoFeria[];
  /** Pista de baile. */
  baile: { x: number; z: number; radio: number };
}

const mats = new Map<string, THREE.MeshLambertMaterial>();
const mat = (c: string) => mats.get(c) ?? (mats.set(c, lambert(c, { flatShading: true })), mats.get(c)!);

function caja(g: THREE.Object3D, w: number, h: number, d: number, c: string, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c));
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m;
}
function cil(g: THREE.Object3D, rs: number, ri: number, h: number, c: string, x: number, y: number, z: number, seg = 8, rx = 0, rz = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rs, ri, h, seg), mat(c));
  m.position.set(x, y, z); m.rotation.set(rx, 0, rz); g.add(m); return m;
}
function esfera(g: THREE.Object3D, r: number, c: string, x: number, y: number, z: number, det = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, det), mat(c));
  m.position.set(x, y, z); g.add(m); return m;
}

const TELAS: [string, string][] = [['#c8322b', '#f3e7c8'], ['#2e8b57', '#f6f6f0'], ['#2f6fb0', '#f3e7c8'], ['#e08a1e', '#f6f6f0'], ['#8a3f8f', '#f3e7c8']];
const MADERA = '#8a5a33', TABLA = '#e8d9b8', POSTE = '#5a4632';

/** Cuadro enmarcado: marco, cielo, suelo y sol, todo de colores planos. */
function cuadro(g: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, k: number, rx = 0): void {
  const P = [['#7fb8e0', '#4f9a4e', '#f4d35e'], ['#f0a35e', '#7a3f2b', '#fff2c4'], ['#2f4a7a', '#3a7a5a', '#f2e6b0'], ['#e8c2a0', '#c0603a', '#ffffff'], ['#9ad0c8', '#2f6b4a', '#f7b267']][k % 5];
  const c = new THREE.Group(); c.position.set(x, y, z); c.rotation.x = rx; g.add(c);
  caja(c, w + 0.08, h + 0.08, 0.04, k % 2 ? '#c9a24a' : '#4a3426', 0, 0, 0);
  caja(c, w, h * 0.58, 0.03, P[0], 0, h * 0.21, 0.01);
  caja(c, w, h * 0.42, 0.03, P[1], 0, -h * 0.29, 0.01);
  cil(c, h * 0.1, h * 0.1, 0.03, P[2], -w * 0.22, h * 0.22, 0.02, 8, Math.PI / 2);
  caja(c, w * 0.5, h * 0.12, 0.032, P[1], w * 0.15, h * 0.01, 0.012);
}

function planta(g: THREE.Object3D, x: number, y: number, z: number, s: number, flor: string | null): void {
  cil(g, 0.1 * s, 0.075 * s, 0.16 * s, '#b8643a', x, y + 0.08 * s, z, 7);
  esfera(g, 0.14 * s, '#3f8a48', x, y + 0.26 * s, z);
  esfera(g, 0.09 * s, '#52a85b', x + 0.07 * s, y + 0.34 * s, z + 0.03 * s);
  if (flor) for (const [dx, dz] of [[0.08, 0.05], [-0.07, 0.07], [0.0, -0.09]]) esfera(g, 0.035 * s, flor, x + dx * s, y + 0.36 * s, z + dz * s);
}

function sombreroSao(g: THREE.Object3D, x: number, y: number, z: number): void {
  cil(g, 0.25, 0.25, 0.02, '#d9b76a', x, y, z, 10, Math.PI / 2);
  cil(g, 0.11, 0.12, 0.13, '#d9b76a', x, y, z + 0.07, 8, Math.PI / 2);
  cil(g, 0.125, 0.125, 0.03, '#7a4a2b', x, y, z + 0.04, 8, Math.PI / 2);
}

function tejido(g: THREE.Object3D, x: number, y: number, z: number, k: number): void {
  const bandas = [['#c8322b', '#f6f6f0', '#1d1d20'], ['#2e8b57', '#f6f6f0', '#2e8b57'], ['#e08a1e', '#8a3f8f', '#f6f6f0']][k % 3];
  bandas.forEach((c, i) => caja(g, 0.3, 0.26, 0.02, c, x, y - i * 0.26, z));
  caja(g, 0.34, 0.03, 0.03, POSTE, x, y + 0.15, z);
}

/** Un kiosco de feria: toldo a rayas con flecos, mostrador de madera y la mercadería según su tipo. Mira hacia +z local. */
function kiosco(tipo: string, k: number): THREE.Group {
  const g = new THREE.Group();
  const W = F.kiosco.ancho, D = F.kiosco.fondo, [c1, c2] = TELAS[k % TELAS.length];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cil(g, 0.05, 0.05, 2.35, POSTE, sx * (W / 2 - 0.05), 1.175, sz * (D / 2 - 0.05), 6);
  // toldo a rayas (inclinado hacia el pasillo) y fleco
  const toldo = new THREE.Group(); toldo.position.set(0, 2.4, 0); toldo.rotation.x = 0.1; g.add(toldo);
  const n = 8, paso = (W + 0.3) / n;
  for (let i = 0; i < n; i++) {
    const x = -W / 2 - 0.15 + paso * (i + 0.5), c = i % 2 ? c2 : c1;
    caja(toldo, paso, 0.04, D + 0.4, c, x, 0, 0);
    caja(toldo, paso, 0.2, 0.03, c, x, -0.1, (D + 0.4) / 2);
  }
  caja(g, W - 0.1, 1.95, 0.05, '#efe6cf', 0, 1.2, -D / 2 + 0.05); // fondo de tela
  // mostrador
  caja(g, W - 0.1, 0.85, 0.62, MADERA, 0, 0.425, D / 2 - 0.55);
  caja(g, W + 0.05, 0.05, 0.72, TABLA, 0, 0.875, D / 2 - 0.55);
  // mercadería
  const zc = D / 2 - 0.55;
  if (tipo === 'cuadros') {
    const filas: [number, number, number, number][] = [[-1.05, 1.62, 0.55, 0.42], [-0.35, 1.58, 0.45, 0.6], [0.4, 1.65, 0.6, 0.4], [1.1, 1.58, 0.42, 0.55], [-0.85, 0.98, 0.45, 0.38], [-0.2, 1.0, 0.6, 0.4], [0.55, 0.98, 0.42, 0.42], [1.15, 1.0, 0.4, 0.34]];
    filas.forEach(([x, y, w, h], i) => cuadro(g, x, y, -D / 2 + 0.1, w, h, i + k));
    cuadro(g, -0.8, 1.2, zc - 0.05, 0.7, 0.55, k + 2, -0.2); cuadro(g, 0.1, 1.18, zc - 0.05, 0.6, 0.5, k + 4, -0.2); cuadro(g, 0.95, 1.2, zc - 0.05, 0.62, 0.5, k + 1, -0.2); // apoyados en el mostrador
  } else if (tipo === 'plantas') {
    for (const y of [0.55, 1.25, 1.85]) caja(g, W - 0.3, 0.05, 0.4, MADERA, 0, y, -D / 2 + 0.3);
    for (let i = 0; i < 6; i++) { planta(g, -1.2 + i * 0.48, 0.58, -D / 2 + 0.3, 0.9, i % 3 === 0 ? '#e8508a' : null); planta(g, -1.1 + i * 0.48, 1.28, -D / 2 + 0.3, 0.8, i % 2 ? '#f4d35e' : null); }
    for (let i = 0; i < 5; i++) planta(g, -1.0 + i * 0.5, 1.88, -D / 2 + 0.3, 0.7, null);
    for (let i = 0; i < 6; i++) planta(g, -1.25 + i * 0.5, 0.875, zc, 1.0, i % 2 ? '#e8508a' : '#f4d35e'); // en el mostrador
    for (const sx of [-1, 1]) { cil(g, 0.2, 0.15, 0.32, '#b8643a', sx * (W / 2 + 0.3), 0.16, 0.3, 8); cil(g, 0.025, 0.04, 0.9, '#6b4a35', sx * (W / 2 + 0.3), 0.75, 0.3, 5); for (let j = 0; j < 4; j++) esfera(g, 0.32, j % 2 ? '#3f8a48' : '#52a85b', sx * (W / 2 + 0.3) + (j - 1.5) * 0.12, 1.25 + (j % 2) * 0.25, 0.3, 0); }
  } else {
    for (let i = 0; i < 4; i++) sombreroSao(g, -1.1 + i * 0.7, 1.7, -D / 2 + 0.1);
    for (let i = 0; i < 4; i++) tejido(g, -1.2 + i * 0.8, 1.2, -D / 2 + 0.1, i + k);
    for (let i = 0; i < 3; i++) { cil(g, 0.17, 0.2, 0.2, '#a8753f', -1.0 + i * 0.28, 0.99, zc, 9); cil(g, 0.18, 0.18, 0.04, '#7a4a2b', -1.0 + i * 0.28, 1.12, zc, 9); } // canastos de motacú
    for (let i = 0; i < 3; i++) { cil(g, 0.08, 0.1, 0.26, i % 2 ? '#c9703a' : '#2e6f8e', 0.2 + i * 0.3, 1.0, zc, 8); cil(g, 0.04, 0.06, 0.08, i % 2 ? '#c9703a' : '#2e6f8e', 0.2 + i * 0.3, 1.17, zc, 8); } // cerámica
    caja(g, 0.5, 0.025, 0.2, '#2e8b57', 1.2, 0.935, zc - 0.1); caja(g, 0.5, 0.025, 0.2, '#f6f6f0', 1.2, 0.96, zc - 0.1); caja(g, 0.5, 0.025, 0.2, '#2e8b57', 1.2, 0.985, zc - 0.1); // banderita cruceña (verde-blanco-verde)
  }
  return g;
}

/** Hilera de banderines verdes y blancos entre dos puntos (a, b, altura) del marco local. */
function banderines(g: THREE.Object3D, a0: number, b0: number, a1: number, b1: number, y: number): void {
  const L = Math.hypot(a1 - a0, b1 - b0), n = Math.max(2, Math.round(L / 0.45)), yaw = Math.atan2(a1 - a0, b1 - b0);
  caja(g, 0.015, 0.015, L, '#6b5a45', (a0 + a1) / 2, y, (b0 + b1) / 2, 0, yaw, 0);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, caida = Math.sin(t * Math.PI) * 0.18; // la cuerda cuelga un poco en el medio
    const m = caja(g, 0.2, 0.2, 0.012, i % 2 ? '#f6f6f0' : '#2e8b57', a0 + (a1 - a0) * t, y - 0.12 - caida, b0 + (b1 - b0) * t);
    m.rotation.set(0, yaw + Math.PI / 2, Math.PI / 4);
  }
}

function letrero(texto: string, fondo: string): THREE.MeshLambertMaterial {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const x = c.getContext('2d')!;
  x.fillStyle = fondo; x.fillRect(0, 0, 512, 96);
  x.fillStyle = '#fff7dc'; x.font = 'bold 54px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(texto, 256, 52, 490);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return lambert('#ffffff', { map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.25 });
}

export function createFeria(map: MapData): FeriaInfo | null {
  const b = map.buildings.find((o) => o.id === F.edificio);
  if (!b) return null;
  const p = b.pts, th = Math.atan2(-(p[5] - p[3]), p[4] - p[2]), ox = p[0], oz = p[1];
  const c = Math.cos(th), s = Math.sin(th);
  /** Marco local → mundo (con rotation.y = th). */
  const mundo = (a: number, bb: number): [number, number] => [ox + a * c + bb * s, oz - a * s + bb * c];
  /** Dirección local (da, db) → yaw del mundo. */
  const yawDe = (da: number, db: number) => Math.atan2(da * c + db * s, -da * s + db * c);

  const root = new THREE.Group(), g = new THREE.Group();
  g.position.set(ox, 0, oz); g.rotation.y = th; root.add(g);
  const solids: Solid[] = [], vendedores: PuntoFeria[] = [], mirar: PuntoFeria[] = [], kioscos: Kiosco[] = [];
  const aparte = new THREE.Group(); // cada kiosco se funde por separado (para poder romperlo)

  let k = 0;
  for (const fila of F.filas) {
    fila.a.forEach((a, i) => {
      const ki = kiosco(fila.tipos[i], k++);
      ki.position.set(a, 0, fila.b); ki.rotation.y = fila.mira > 0 ? 0 : Math.PI;
      const sostén = new THREE.Group(); sostén.position.set(ox, 0, oz); sostén.rotation.y = th; sostén.add(ki);
      // el mostrador es lo único sólido: entre kioscos quedan pasos libres
      const zc = F.kiosco.fondo / 2 - 0.55, bz = fila.b + fila.mira * zc;
      const solido = rectSolid(ox, oz, th, a, bz, F.kiosco.ancho - 0.1, 0.62, 1);
      solids.push(solido);
      const [kx, kz] = mundo(a, fila.b), [c1, c2] = TELAS[(k - 1) % TELAS.length];
      kioscos.push({ grupo: mergeByMaterial(sostén), solido, x: kx, z: kz, a, b: fila.b, mediaAncho: F.kiosco.ancho / 2, mediaFondo: F.kiosco.fondo / 2, ox, oz, th, colores: [c1, c2, c1, c2, MADERA, MADERA, TABLA, POSTE, '#efe6cf', '#c9a24a', '#3f8a48', '#2f6fb0'], roto: false, rotoT: 0 });
      aparte.add(kioscos[kioscos.length - 1].grupo);
      const [vx, vz] = mundo(a, fila.b - fila.mira * 0.1);
      vendedores.push({ x: vx, z: vz, yaw: yawDe(0, fila.mira) });
      for (const dx of [-0.9, 0.9]) { const [mx, mz] = mundo(a + dx, fila.b + fila.mira * (F.kiosco.fondo / 2 + 0.75)); mirar.push({ x: mx, z: mz, yaw: yawDe(0, -fila.mira) }); }
    });
  }

  // banderines cruzando el pasillo entre las dos filas, y alrededor de la pista de baile
  const aMin = F.filas[0].a[0], aMax = F.filas[0].a[F.filas[0].a.length - 1], bN = F.filas[0].b, bS = F.filas[1].b;
  for (const a of [aMin - 1.9, (aMin + aMax) / 2, aMax + 1.9]) banderines(g, a, bN + 1.4, a, bS - 1.4, 3.1);
  for (const a of [aMin - 1.9, aMax + 1.9]) for (const bb of [bN + 1.4, bS - 1.4]) cil(g, 0.05, 0.06, 3.2, POSTE, a, 1.6, bb, 6);
  const cp = F.baile;
  cil(g, 0.06, 0.08, 3.4, POSTE, cp.a, 1.7, cp.b, 6);
  const postes = 6;
  for (let i = 0; i < postes; i++) {
    const ang = (i / postes) * Math.PI * 2, a1 = cp.a + Math.cos(ang) * (cp.radio + 1.8), b1 = cp.b + Math.sin(ang) * (cp.radio + 1.8);
    cil(g, 0.045, 0.055, 3.2, POSTE, a1, 1.6, b1, 6);
    banderines(g, cp.a, cp.b, a1, b1, 3.1); // desde el palo central hasta cada poste
  }
  // pista pintada (anillos de colores) y parlantes
  cil(g, cp.radio, cp.radio, 0.04, '#d9c39a', cp.a, 0.02, cp.b, 24);
  cil(g, cp.radio * 0.78, cp.radio * 0.78, 0.05, '#c8322b', cp.a, 0.025, cp.b, 24);
  cil(g, cp.radio * 0.56, cp.radio * 0.56, 0.06, '#f6f6f0', cp.a, 0.03, cp.b, 24);
  cil(g, cp.radio * 0.34, cp.radio * 0.34, 0.07, '#2e8b57', cp.a, 0.035, cp.b, 24);
  for (const sx of [-1, 1]) { const a1 = cp.a + sx * (cp.radio + 0.9), b1 = cp.b - 1.2; caja(g, 0.5, 1.1, 0.45, '#1d1d20', a1, 0.55, b1, 0, sx * 0.5, 0); cil(g, 0.16, 0.16, 0.06, '#3a3d42', a1 - sx * 0.12, 0.8, b1 + 0.2, 10, Math.PI / 2); cil(g, 0.09, 0.09, 0.06, '#3a3d42', a1 - sx * 0.12, 0.35, b1 + 0.2, 10, Math.PI / 2); }

  // cartel de entrada sobre el pasillo (por el lado de Calle Independencia)
  const aCartel = aMin - 2.8, bC = (bN + bS) / 2;
  for (const sz of [-1, 1]) cil(g, 0.07, 0.08, 3.6, POSTE, aCartel, 1.8, bC + sz * 3.4, 6);
  // el cartel lleva un texto pintado y varios materiales: va aparte del resto, que se funde por material
  const cartel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.8, 6.8), [letrero('FERIA · MANZANA UNO', '#2e8b57'), letrero('FERIA · MANZANA UNO', '#2e8b57'), mat('#2e8b57'), mat('#2e8b57'), mat('#2e8b57'), mat('#2e8b57')]);
  cartel.position.set(ox + aCartel * c + bC * s, 3.5, oz - aCartel * s + bC * c); cartel.rotation.y = th;

  const [bx, bz] = mundo(cp.a, cp.b);
  const group = mergeByMaterial(root);
  group.add(cartel, aparte);
  return { group, kioscos, solids, vendedores, mirar, baile: { x: bx, z: bz, radio: cp.radio } };
}
