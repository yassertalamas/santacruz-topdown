import * as THREE from 'three';
import { MapData } from '../map/MapData';
import { TRAFICO } from '../config/trafico';
import { RedTrafico } from './Carril';
import { CallesPeatonales } from './calles';

/** Parámetros de las aceras junto a las dos calles con tráfico de la plaza (todo en metros). */
export const ACERA = {
  /** Distancia del eje de la calle al bordillo (la calzada mide 8 m) y ancho de la franja. */
  borde: 4.0,
  ancho: 3.0,
  /** Altura del bordillo sobre el suelo y altura de la calzada (RoadsMesh). */
  alto: 0.15,
  calzadaY: 0.07,
  /** Largo (m) de la rampa en cada extremo de un tramo. */
  rampa: 1.4,
  /** Cuánto se extiende más allá del borde norte/sur de la plaza (m). */
  margenPlaza: 3,
  /** Separación (m) entre muestras a lo largo de la calle. */
  paso: 1,
  colores: { bordillo: '#e6e1d3', baldosa: '#bdb299', junta: '#a69c84', cara: '#9a917c' },
};

function dentro(x: number, z: number, p: number[]): boolean {
  let ins = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) ins = !ins;
  return ins;
}
function distPolilinea(x: number, z: number, pts: [number, number][]): number {
  let m = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    m = Math.min(m, Math.hypot(ax + t * dx - x, az + t * dz - z));
  }
  return m;
}

function malla(pos: number[], color: string, offset = 0): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, polygonOffset: offset !== 0, polygonOffsetFactor: offset, polygonOffsetUnits: offset }));
  m.receiveShadow = true;
  return m;
}

type V = [number, number, number];
const quad = (out: number[], a: V, b: V, c: V, d: V) => { for (const p of [a, b, c, a, c, d]) out.push(...p); };

/**
 * Aceras elevadas (bordillo + baldosa) a ambos lados de Calle Libertad y Calle 24 de Septiembre, a lo largo de la plaza.
 * Es solo visual: la lógica (Surface) ya trata todo lo que no es calzada como acera. Se omite donde hay un edificio, donde
 * llega una calle peatonal o un cruce; en cada corte la acera baja con una rampa.
 */
export function crearAceras(map: MapData, red: RedTrafico, calles: CallesPeatonales): THREE.Group {
  const A = ACERA, X = TRAFICO.cruce;
  const top: number[] = [], bordillo: number[] = [], cara: number[] = [], juntas: number[] = [];
  const z0 = map.plaza.minY - A.margenPlaza, z1 = map.plaza.maxY + A.margenPlaza;

  const hayEdificio = (x: number, z: number) => map.buildings.some((b) => x >= b.minX - 0.5 && x <= b.maxX + 0.5 && z >= b.minY - 0.5 && z <= b.maxY + 0.5 && dentro(x, z, b.pts));

  red.porCalle.forEach((carriles, ci) => {
    const eje = Array.from({ length: carriles[0].n }, (_, i) => {
      const ps = carriles.map((c) => c.muestra(i));
      const x = ps.reduce((a, p) => a + p.x, 0) / ps.length, z = ps.reduce((a, p) => a + p.z, 0) / ps.length;
      return { x, z, tx: Math.sin(ps[0].yaw), tz: Math.cos(ps[0].yaw) };
    });
    for (const lado of [-1, 1]) {
      const ok: boolean[] = eje.map((p) => {
        if (p.z < z0 || p.z > z1) return false;
        const ex = p.tz * lado, ez = -p.tx * lado;
        for (const off of [A.borde + 0.2, A.borde + A.ancho / 2, A.borde + A.ancho]) {
          const x = p.x + ex * off, z = p.z + ez * off;
          if (hayEdificio(x, z)) return false;
          if (calles.peatonales.some((q) => distPolilinea(x, z, q.pts) < q.ancho / 2 + 0.8)) return false;
        }
        return !calles.cruces.some((c) => c.calle === ci && Math.hypot(c.x - p.x, c.z - p.z) < X.semiLargo + 1.0);
      });
      const pt = (i: number, off: number, y: number): V => {
        const p = eje[i];
        return [p.x + p.tz * lado * off, y, p.z - p.tx * lado * off];
      };
      const b0 = A.borde, b1 = A.borde + A.ancho, h = A.alto;
      for (let i = 0; i + 1 < eje.length; i++) {
        if (!ok[i] || !ok[i + 1]) continue;
        quad(top, pt(i, b0, h), pt(i + 1, b0, h), pt(i + 1, b1, h), pt(i, b1, h));
        quad(bordillo, pt(i, b0, A.calzadaY), pt(i + 1, b0, A.calzadaY), pt(i + 1, b0, h), pt(i, b0, h));
        quad(cara, pt(i, b1, 0), pt(i + 1, b1, 0), pt(i + 1, b1, h), pt(i, b1, h));
      }
      // juntas de baldosa cada 2 m a lo ancho
      for (let i = 1; i + 1 < eje.length; i += 2) {
        if (!ok[i] || !ok[i + 1]) continue;
        const p = eje[i], w = 0.05;
        const a = (off: number, d: number): V => [p.x + p.tz * lado * off + p.tx * d, h + 0.004, p.z - p.tx * lado * off + p.tz * d];
        quad(juntas, a(b0, -w), a(b0, w), a(b1, w), a(b1, -w));
      }
      // rampas en los extremos de cada tramo
      const n = Math.max(1, Math.round(A.rampa / A.paso));
      const rampa = (i: number, dir: 1 | -1) => {
        // i = último índice con acera; la rampa sigue en sentido dir hasta bajar al suelo
        const at = (k: number, off: number, y: number): V => {
          const j = Math.max(0, Math.min(eje.length - 1, i + dir * k));
          return pt(j, off, y);
        };
        for (let k = 0; k < n; k++) {
          const y0 = h * (1 - k / n), y1 = h * (1 - (k + 1) / n);
          quad(top, at(k, b0, y0), at(k + 1, b0, y1), at(k + 1, b1, y1), at(k, b1, y0));
          // costados triangulares para que no se vea el hueco
          for (const off of [b0, b1]) quad(cara, at(k, off, 0), at(k + 1, off, 0), at(k + 1, off, y1), at(k, off, y0));
        }
      };
      for (let i = 0; i < eje.length; i++) {
        if (!ok[i]) continue;
        if (i === 0 || !ok[i - 1]) rampa(i, -1);
        if (i === eje.length - 1 || !ok[i + 1]) rampa(i, 1);
      }
    }
  });

  const group = new THREE.Group();
  group.add(malla(top, A.colores.baldosa, -1), malla(bordillo, A.colores.bordillo, -1), malla(cara, A.colores.cara, -1), malla(juntas, A.colores.junta, -2));
  return group;
}
