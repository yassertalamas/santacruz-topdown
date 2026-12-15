import * as THREE from 'three';
import { MapData } from '../map/MapData';
import { CalleTrafico, TRAFICO } from '../config/trafico';

/** Muestra de un carril en una posición s: punto y rumbo (yaw: dirección = (sin yaw, cos yaw) en (x, z)). */
export interface Punto { x: number; z: number; yaw: number }

/** Un carril: ruta suave (spline) muestreada cada `paso` metros, recorrida en un solo sentido de s=0 a s=largo. */
export class Carril {
  readonly n: number;
  readonly largo: number;
  private readonly xs: Float32Array;
  private readonly zs: Float32Array;
  private readonly ys: Float32Array;
  private readonly paso: number;

  constructor(readonly calle: number, readonly indice: number, readonly nombre: string, pts: THREE.Vector2[], paso: number) {
    this.paso = paso;
    this.n = pts.length;
    this.xs = new Float32Array(this.n); this.zs = new Float32Array(this.n); this.ys = new Float32Array(this.n);
    pts.forEach((p, i) => { this.xs[i] = p.x; this.zs[i] = p.y; });
    for (let i = 0; i < this.n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(this.n - 1, i + 1);
      this.ys[i] = Math.atan2(this.xs[b] - this.xs[a], this.zs[b] - this.zs[a]);
    }
    this.largo = (this.n - 1) * paso;
  }

  /** Punto del carril a distancia s (se acota a [0, largo]). */
  en(s: number, out: Punto): Punto {
    const f = Math.max(0, Math.min(this.n - 1.0001, s / this.paso));
    const i = Math.floor(f), t = f - i;
    out.x = this.xs[i] + (this.xs[i + 1] - this.xs[i]) * t;
    out.z = this.zs[i] + (this.zs[i + 1] - this.zs[i]) * t;
    let d = this.ys[i + 1] - this.ys[i];
    d = Math.atan2(Math.sin(d), Math.cos(d));
    out.yaw = this.ys[i] + d * t;
    return out;
  }

  /** Muestra i-ésima (para dibujar la ruta en depuración). */
  muestra(i: number): Punto { return { x: this.xs[i], z: this.zs[i], yaw: this.ys[i] }; }
}

export interface RedTrafico { carriles: Carril[]; porCalle: Carril[][]; calles: CalleTrafico[] }

/** Encadena las vías OSM de una calle (en el sentido dibujado) y devuelve sus puntos [x, z]. Falla si no empalman. */
function cadena(map: MapData, calle: CalleTrafico): THREE.Vector2[] {
  const out: THREE.Vector2[] = [];
  for (const id of calle.vias) {
    const r = map.roads.find((q) => q.id === id);
    if (!r) throw new Error(`Tráfico: no existe la vía OSM ${id} (${calle.nombre})`);
    if (!r.oneway) throw new Error(`Tráfico: la vía ${id} (${calle.nombre}) no es de un solo sentido`);
    for (let i = 0; i < r.pts.length; i += 2) {
      const p = new THREE.Vector2(r.pts[i], r.pts[i + 1]);
      if (out.length && i === 0) {
        if (out[out.length - 1].distanceTo(p) > 1.5) throw new Error(`Tráfico: la vía ${id} no empalma con la anterior (${calle.nombre})`);
        continue; // punto compartido
      }
      out.push(p);
    }
  }
  return out;
}

/**
 * Genera los carriles de las calles con tráfico a partir de la geometría de OSM: recorta el tramo cercano a `centro`,
 * lo suaviza con una spline Catmull-Rom y lo desplaza lateralmente para cada carril.
 */
export function crearRed(map: MapData, centro: [number, number]): RedTrafico {
  const C = TRAFICO.carril;
  const carriles: Carril[] = [];
  const porCalle: Carril[][] = [];
  TRAFICO.calles.forEach((calle, ci) => {
    const pts = cadena(map, calle);
    // longitud acumulada y punto más cercano al centro
    const acum = [0];
    for (let i = 1; i < pts.length; i++) acum.push(acum[i - 1] + pts[i].distanceTo(pts[i - 1]));
    let sc = 0, best = Infinity;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], dx = b.x - a.x, dz = b.y - a.y, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((centro[0] - a.x) * dx + (centro[1] - a.y) * dz) / l2));
      const d = Math.hypot(a.x + dx * t - centro[0], a.y + dz * t - centro[1]);
      if (d < best) { best = d; sc = acum[i - 1] + t * Math.sqrt(l2); }
    }
    const s0 = Math.max(0, sc - C.antes), s1 = Math.min(acum[acum.length - 1], sc + C.despues);
    const curva = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p.x, 0, p.y)), false, 'centripetal');
    const total = acum[acum.length - 1];
    // muestreo de toda la spline, luego recorte [s0, s1] por longitud
    const N = Math.ceil(total / C.paso);
    const todas = curva.getSpacedPoints(N);
    const paso = total / N;
    const i0 = Math.floor(s0 / paso), i1 = Math.ceil(s1 / paso);
    const tramo = todas.slice(i0, i1 + 1);
    const lista: Carril[] = [];
    for (let k = 0; k < C.cantidad; k++) {
      const off = (k - (C.cantidad - 1) / 2) * C.ancho;
      const desplazados = tramo.map((p, i) => {
        const a = tramo[Math.max(0, i - 1)], b = tramo[Math.min(tramo.length - 1, i + 1)];
        const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
        return new THREE.Vector2(p.x - (dz / l) * off, p.z + (dx / l) * off);
      });
      const c = new Carril(ci, k, calle.nombre, desplazados, paso);
      lista.push(c); carriles.push(c);
    }
    porCalle.push(lista);
  });
  return { carriles, porCalle, calles: TRAFICO.calles };
}
