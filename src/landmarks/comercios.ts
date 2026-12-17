import * as THREE from 'three';
import { COMERCIOS as C } from '../config/comercios';
import { Building, MapData } from '../map/MapData';
import { Solid } from '../physics/CollisionWorld';
import { rectSolid } from '../plaza/mobiliario';
import { Face, faceBox, faceFromEdge, facePoint, lambert, mergeByMaterial } from './kit';

export interface Puesto {
  /** Punto donde se para el cliente, delante del mostrador. */
  x: number; z: number;
  info: (typeof C.puestos)[number];
}

/** Cara del edificio que mira al sur (hacia la plaza): la arista larga de al menos 6 m con la normal más al sur. */
function caraSur(b: Building): Face {
  const p = b.pts, cx = (b.minX + b.maxX) / 2, cz = (b.minY + b.maxY) / 2;
  let mejor: Face | null = null;
  for (let i = 0; i < p.length - 2; i += 2) {
    const f = faceFromEdge(p[i], p[i + 1], p[i + 2], p[i + 3], 2 * ((p[i] + p[i + 2]) / 2) - cx, 2 * ((p[i + 1] + p[i + 3]) / 2) - cz);
    if (f.len >= 6 && (!mejor || f.nz > mejor.nz)) mejor = f;
  }
  return mejor!;
}

/** Letrero pintado en un canvas (texto plano, sin fotos). */
function letrero(texto: string, fondo: string): THREE.MeshLambertMaterial {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const g = c.getContext('2d')!;
  g.fillStyle = fondo; g.fillRect(0, 0, 512, 96);
  g.fillStyle = '#fff7dc'; g.font = 'bold 56px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(texto, 256, 52, 490);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return lambert('#ffffff', { map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.25 });
}

export function createComercios(map: MapData): { group: THREE.Group; solids: Solid[]; puestos: Puesto[] } {
  const b = map.buildings.find((o) => o.id === C.edificio);
  if (!b) return { group: new THREE.Group(), solids: [], puestos: [] };
  const f = caraSur(b), yaw = Math.atan2(f.nx, f.nz);
  const g = new THREE.Group(), solids: Solid[] = [], puestos: Puesto[] = [], letreros = new THREE.Group();
  const madera = lambert('#8a5a33'), tabla = lambert('#e8d9b8'), hueco = lambert('#3a2a22'), blanco = lambert('#f4f1e8');
  const masa = lambert('#e0a23f'), repulgue = lambert('#b9741f'), vidrio = lambert('#dfeef2');
  const bebidas = ['#f28c28', '#7a2d4a', '#f3e2a9', '#e5484d'].map((c) => lambert(c));
  const piel = lambert('#b57a52'), pelo = lambert('#1b1511'), delantal = lambert('#f4f4f4');

  const ancho = Math.min(3.6, f.len / C.puestos.length - 0.5);
  C.puestos.forEach((info, i) => {
    const u = (i + 0.5) / C.puestos.length, du = 1 / f.len; // du = 1 m a lo largo de la fachada
    const caja = (dx: number, off: number, y: number, w: number, h: number, d: number, m: THREE.Material, en: THREE.Group = g) => en.add(faceBox(f, u + dx * du, off, y, w, h, d, m));
    const bola = (dx: number, off: number, y: number, r: number, m: THREE.Material) => {
      const s = new THREE.Mesh(new THREE.SphereGeometry(r, 7, 5), m), [x, z] = facePoint(f, u + dx * du, off);
      s.position.set(x, y, z); g.add(s);
    };
    // ventanal, quien atiende y mostrador
    caja(0, 0.06, 0, ancho, 2.5, 0.08, hueco);
    caja(0, 0.3, 0.75, 0.46, 0.65, 0.24, delantal); bola(0, 0.3, 1.58, 0.16, piel); caja(0, 0.29, 1.66, 0.28, 0.1, 0.28, pelo);
    caja(0, 0.65, 0, ancho, 0.95, 0.35, madera);
    caja(0, 0.67, 0.95, ancho + 0.12, 0.07, 0.48, tabla);
    // toldo a rayas y letrero
    const n = 8, paso = ancho / n;
    for (let k = 0; k < n; k++) {
      const m = k % 2 ? blanco : lambert(info.toldo);
      caja(-ancho / 2 + (k + 0.5) * paso, 0.55, 2.42, paso, 0.1, 1.0, m);
      caja(-ancho / 2 + (k + 0.5) * paso, 1.04, 2.26, paso, 0.2, 0.04, m);
    }
    const cartel = letrero(info.letrero, info.toldo);
    caja(0, 0.16, 2.6, ancho, 0.62, 0.1, cartel, letreros);

    if (info.tipo === 'salteña') {
      // bandejas con filas de salteñas: medialuna dorada con su repulgue
      for (const dx of [-ancho * 0.28, ancho * 0.28]) {
        caja(dx, 0.68, 1.02, 0.9, 0.04, 0.38, blanco);
        for (let fila = 0; fila < 2; fila++) for (let k = 0; k < 4; k++) {
          const s = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.09, 8, 1, false, -Math.PI / 2, Math.PI), masa);
          const r = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 4, 8, Math.PI), repulgue);
          const [x, z] = facePoint(f, u + (dx - 0.33 + k * 0.22) * du, 0.6 + fila * 0.18);
          const pieza = new THREE.Group();
          s.rotation.x = Math.PI / 2; s.rotation.y = Math.PI / 2;
          pieza.add(s, r); pieza.position.set(x, 1.06, z); pieza.rotation.y = yaw;
          g.add(pieza);
        }
      }
    } else {
      // dispensadores de refresco, vasos y fruta
      bebidas.forEach((m, k) => {
        const dx = -ancho * 0.36 + k * ancho * 0.19;
        caja(dx, 0.62, 1.02, 0.26, 0.36, 0.24, m); caja(dx, 0.62, 1.38, 0.29, 0.05, 0.27, vidrio);
        caja(dx, 0.84, 1.02, 0.08, 0.14, 0.08, m);
      });
      for (let k = 0; k < 5; k++) bola(ancho * 0.26 + (k % 3) * 0.17, 0.62 + Math.floor(k / 3) * 0.17, 1.11, 0.085, bebidas[k % 2 ? 0 : 3]);
    }
    const [x, z] = facePoint(f, u, 0.45), [px, pz] = facePoint(f, u, 1.45);
    solids.push(rectSolid(x, z, yaw, 0, 0, ancho + 0.12, 0.9, 1.1));
    puestos.push({ x: px, z: pz, info });
  });
  const out = new THREE.Group();
  out.add(mergeByMaterial(g), ...letreros.children);
  return { group: out, solids, puestos };
}
