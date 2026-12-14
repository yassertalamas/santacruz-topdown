import { Polygon } from './MapData';

const CELL = 64;

/** Rejilla espacial de edificios para consultas rápidas círculo-vs-polígono. */
export class CollisionGrid {
  private readonly cells = new Map<number, Polygon[]>();
  private readonly cols: number;
  /** Polígonos realmente usados para colisión (para el overlay de depuración). */
  readonly polygons: readonly Polygon[];

  constructor(polys: Polygon[], width: number) {
    this.polygons = polys;
    this.cols = Math.ceil(width / CELL) + 1;
    for (const p of polys) {
      const x0 = Math.floor(p.minX / CELL), x1 = Math.floor(p.maxX / CELL);
      const y0 = Math.floor(p.minY / CELL), y1 = Math.floor(p.maxY / CELL);
      for (let cy = y0; cy <= y1; cy++) {
        for (let cx = x0; cx <= x1; cx++) {
          const k = cy * this.cols + cx;
          const list = this.cells.get(k);
          if (list) list.push(p); else this.cells.set(k, [p]);
        }
      }
    }
  }

  /** ¿Un círculo de radio r centrado en (x, y) toca algún edificio? */
  collides(x: number, y: number, r: number): boolean {
    const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL);
    const y0 = Math.floor((y - r) / CELL), y1 = Math.floor((y + r) / CELL);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const list = this.cells.get(cy * this.cols + cx);
        if (!list) continue;
        for (const p of list) {
          if (x + r < p.minX || x - r > p.maxX || y + r < p.minY || y - r > p.maxY) continue;
          if (circleHitsPolygon(x, y, r, p.pts)) return true;
        }
      }
    }
    return false;
  }
}

function circleHitsPolygon(x: number, y: number, r: number, pts: number[]): boolean {
  const r2 = r * r;
  let inside = false;
  const n = pts.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const xi = pts[i], yi = pts[i + 1], xj = pts[j], yj = pts[j + 1];
    // distancia punto-segmento
    const dx = xi - xj, dy = yi - yj;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - xj) * dx + (y - yj) * dy) / len2));
    const ex = xj + t * dx - x, ey = yj + t * dy - y;
    if (ex * ex + ey * ey <= r2) return true;
    // ray casting para "dentro"
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
