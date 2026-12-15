import { CollisionWorld } from '../physics/CollisionWorld';
import { Surface } from '../vehicles/Surface';
import { MapData } from '../map/MapData';
import { getPeatonales, getPlazaLayout } from '../plaza/layout';

/**
 * Navegación peatonal: rejilla de 0.8 m sobre la plaza y su entorno, con A* y alisado de ruta.
 * Costes: camino de la plaza 1 · acera 1.3 · césped de la plaza 2.2 · calzada 7 (se puede cruzar, pero se evita) ·
 * edificios, árboles y mobiliario = bloqueado (se usa la misma colisión que el jugador, así que no los atraviesan).
 */
const CELL = 0.8;
export const RADIO_NAV = 0.42;

export class Navigation {
  private readonly x0: number; private readonly z0: number;
  private readonly w: number; private readonly h: number;
  private readonly cost: Float32Array;
  /** Celdas de camino de la plaza (para elegir destinos de paseo). */
  readonly celdasCamino: number[] = [];

  constructor(map: MapData, world: CollisionWorld, surface: Surface, radio = RADIO_NAV) {
    const pl = map.plaza, mg = 30;
    this.x0 = Math.max(0, pl.minX - mg); this.z0 = Math.max(0, pl.minY - mg);
    this.w = Math.ceil((Math.min(map.width, pl.maxX + mg) - this.x0) / CELL);
    this.h = Math.ceil((Math.min(map.height, pl.maxY + mg) - this.z0) / CELL);
    this.cost = new Float32Array(this.w * this.h);
    const L = getPlazaLayout();
    const distCamino = (x: number, z: number) => {
      let best = 1e9;
      for (const s of L.segs) {
        const dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz;
        const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / l2));
        const d = Math.hypot(s[0] + t * dx - x, s[1] + t * dz - z);
        if (d < best) best = d;
      }
      return best;
    };
    // las calles peatonales cuentan como parte de la plaza (piso libre, coste 1)
    const peat = getPeatonales();
    const enPeatonal = (x: number, z: number) => peat.some((p) => {
      for (let q = 1; q < p.pts.length; q++) {
        const [ax, az] = p.pts[q - 1], [bx, bz] = p.pts[q], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
        if (Math.hypot(ax + t * dx - x, az + t * dz - z) < p.ancho / 2 - 0.5) return true;
      }
      return false;
    });
    for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) {
      const [x, z] = this.centro(i, j);
      let c: number;
      if (world.collides(x, z, radio)) c = 0;
      else if (surface.isRoad(x, z)) c = 7;
      else if (L.inPlaza(x, z)) { c = distCamino(x, z) < 1.8 ? 1 : 2.2; if (c === 1) this.celdasCamino.push(j * this.w + i); }
      else if (enPeatonal(x, z)) { c = 1; this.celdasCamino.push(j * this.w + i); }
      else c = 1.3;
      this.cost[j * this.w + i] = c;
    }
  }

  private centro(i: number, j: number): [number, number] { return [this.x0 + (i + 0.5) * CELL, this.z0 + (j + 0.5) * CELL]; }
  private idx(x: number, z: number): number {
    const i = Math.floor((x - this.x0) / CELL), j = Math.floor((z - this.z0) / CELL);
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i;
  }
  costeEn(x: number, z: number): number { const k = this.idx(x, z); return k < 0 ? 0 : this.cost[k]; }

  /** Punto transitable más cercano a (x, z), o null. */
  puntoTransitable(x: number, z: number): [number, number] | null {
    const k = this.cercana(x, z);
    return k < 0 ? null : this.centro(k % this.w, Math.floor(k / this.w));
  }

  /** Punto de paseo al azar sobre un camino de la plaza. */
  puntoCamino(rng: () => number): [number, number] {
    const k = this.celdasCamino[Math.floor(rng() * this.celdasCamino.length)];
    return this.centro(k % this.w, Math.floor(k / this.w));
  }

  /** Celda transitable más cercana a (x, z) (anillos crecientes). */
  private cercana(x: number, z: number): number {
    const k = this.idx(x, z);
    if (k >= 0 && this.cost[k] > 0) return k;
    const ci = Math.floor((x - this.x0) / CELL), cj = Math.floor((z - this.z0) / CELL);
    for (let r = 1; r < 12; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      const i = ci + di, j = cj + dj;
      if (i < 0 || j < 0 || i >= this.w || j >= this.h) continue;
      if (this.cost[j * this.w + i] > 0) return j * this.w + i;
    }
    return -1;
  }

  /** ¿Se puede ir en línea recta de a a b sin tocar bloqueos ni calzada? (muestreo cada 0.4 m). */
  private libre(ax: number, az: number, bx: number, bz: number): boolean {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.4);
    for (let k = 1; k < n; k++) {
      const t = k / n, c = this.costeEn(ax + (bx - ax) * t, az + (bz - az) * t);
      if (c <= 0 || c >= 5) return false;
    }
    return true;
  }

  /** Ruta de waypoints [x, z] desde (ax, az) hasta (bx, bz), o null si no hay. El último punto es el destino ajustado. */
  ruta(ax: number, az: number, bx: number, bz: number): [number, number][] | null {
    const s = this.cercana(ax, az), g = this.cercana(bx, bz);
    if (s < 0 || g < 0) return null;
    const N = this.w * this.h, gs = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1);
    const heap: [number, number][] = [];
    const push = (f: number, k: number) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = (): number => {
      const top = heap[0][1], last = heap.pop()!;
      if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } }
      return top;
    };
    const gi = g % this.w, gj = Math.floor(g / this.w);
    const hf = (k: number) => { const dx = Math.abs((k % this.w) - gi), dz = Math.abs(Math.floor(k / this.w) - gj); return (Math.max(dx, dz) + 0.41 * Math.min(dx, dz)); };
    gs[s] = 0; push(hf(s), s);
    const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    let guard = 0;
    while (heap.length && guard++ < 60000) {
      const k = pop();
      if (k === g) break;
      const ki = k % this.w, kj = Math.floor(k / this.w);
      for (const [di, dj] of NB) {
        const i = ki + di, j = kj + dj;
        if (i < 0 || j < 0 || i >= this.w || j >= this.h) continue;
        const c = this.cost[j * this.w + i];
        if (c <= 0) continue;
        if (di !== 0 && dj !== 0 && (this.cost[kj * this.w + i] <= 0 || this.cost[j * this.w + ki] <= 0)) continue; // sin cortar esquinas
        const n = j * this.w + i, ng = gs[k] + c * (di !== 0 && dj !== 0 ? 1.414 : 1);
        if (ng < gs[n]) { gs[n] = ng; from[n] = k; push(ng + hf(n), n); }
      }
    }
    if (from[g] < 0 && g !== s) return null;
    const cells: number[] = [];
    for (let k = g; k >= 0; k = from[k]) { cells.push(k); if (k === s) break; }
    cells.reverse();
    const pts: [number, number][] = [[ax, az], ...cells.map((k) => this.centro(k % this.w, Math.floor(k / this.w)))];
    // alisado: «tensar la cuerda» entre puntos con línea de visión limpia
    const out: [number, number][] = [];
    let a = 0;
    while (a < pts.length - 1) {
      let b = pts.length - 1;
      while (b > a + 1 && !this.libre(pts[a][0], pts[a][1], pts[b][0], pts[b][1])) b--;
      out.push(pts[b]); a = b;
    }
    const last = out[out.length - 1];
    if (Math.hypot(last[0] - bx, last[1] - bz) < 1.5 && this.costeEn(bx, bz) > 0) out[out.length - 1] = [bx, bz]; // destino exacto si es transitable
    return out;
  }
}
