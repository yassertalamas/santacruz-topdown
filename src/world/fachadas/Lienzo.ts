import * as THREE from 'three';
import { UV, Uv } from './atlas';

export type P3 = readonly [number, number, number];

const colores = new Map<string, THREE.Color>();
const color = (c: string) => colores.get(c) ?? colores.set(c, new THREE.Color(c)).get(c)!;

/** Acumula triángulos de color plano (con UV al atlas) para fusionar miles de piezas en una sola malla. */
export class Lienzo {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];
  private readonly uvs: number[] = [];

  get vacio(): boolean { return this.pos.length === 0; }

  private vertice(p: P3, n: P3, c: THREE.Color, u: number, v: number): void {
    this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); this.col.push(c.r, c.g, c.b); this.uvs.push(u, v);
  }

  /** Triángulo en sentido antihorario visto desde fuera. */
  tri(a: P3, b: P3, c: P3, tono: string, uv: Uv = UV.liso, ta: readonly [number, number] = [0, 0], tb: readonly [number, number] = [1, 0], tc: readonly [number, number] = [1, 1]): void {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    nx /= l; ny /= l; nz /= l;
    const k = color(tono), n: P3 = [nx, ny, nz];
    for (const [p, t] of [[a, ta], [b, tb], [c, tc]] as const) this.vertice(p, n, k, uv[0] + t[0] * (uv[2] - uv[0]), uv[1] + t[1] * (uv[3] - uv[1]));
  }

  /** Cuadrilátero: abajo-izq, abajo-der, arriba-der, arriba-izq. */
  quad(a: P3, b: P3, c: P3, d: P3, tono: string, uv: Uv = UV.liso): void {
    this.tri(a, b, c, tono, uv, [0, 0], [1, 0], [1, 1]);
    this.tri(a, c, d, tono, uv, [0, 0], [1, 1], [0, 1]);
  }

  geometria(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    g.computeBoundingSphere();
    return g;
  }
}

/** Un tramo de pared visto desde fuera: u a la derecha del observador, o hacia afuera, y hacia arriba. */
export class Pared {
  readonly tx: number;
  readonly tz: number;
  constructor(readonly ax: number, readonly az: number, readonly nx: number, readonly nz: number, readonly len: number) {
    this.tx = nz; this.tz = -nx;
  }

  p(u: number, o: number, y: number): P3 {
    return [this.ax + this.tx * u + this.nx * o, y, this.az + this.tz * u + this.nz * o];
  }

  /** Rectángulo paralelo a la pared, a `o` metros de ella. */
  plano(l: Lienzo, u0: number, u1: number, y0: number, y1: number, o: number, tono: string, uv?: Uv): void {
    l.quad(this.p(u0, o, y0), this.p(u1, o, y0), this.p(u1, o, y1), this.p(u0, o, y1), tono, uv);
  }

  /** Caja saliente (frente, tapa, fondo visible desde abajo y dos costados). */
  caja(l: Lienzo, u0: number, u1: number, y0: number, y1: number, o0: number, o1: number, tono: string): void {
    this.plano(l, u0, u1, y0, y1, o1, tono);
    l.quad(this.p(u0, o1, y1), this.p(u1, o1, y1), this.p(u1, o0, y1), this.p(u0, o0, y1), tono);
    l.quad(this.p(u0, o0, y0), this.p(u1, o0, y0), this.p(u1, o1, y0), this.p(u0, o1, y0), tono);
    l.quad(this.p(u0, o0, y0), this.p(u0, o1, y0), this.p(u0, o1, y1), this.p(u0, o0, y1), tono);
    l.quad(this.p(u1, o1, y0), this.p(u1, o0, y0), this.p(u1, o0, y1), this.p(u1, o1, y1), tono);
  }
}
