import { MapData, Road } from './MapData';

/** Encuentra la calle con nombre más cercana a un punto (distancia a segmentos). */
export class StreetFinder {
  private readonly named: (Road & { minX: number; minY: number; maxX: number; maxY: number })[];

  constructor(map: MapData) {
    this.named = map.roads
      .filter((r) => r.name)
      .map((r) => {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (let i = 0; i < r.pts.length; i += 2) {
          minX = Math.min(minX, r.pts[i]); maxX = Math.max(maxX, r.pts[i]);
          minY = Math.min(minY, r.pts[i + 1]); maxY = Math.max(maxY, r.pts[i + 1]);
        }
        return { ...r, minX, minY, maxX, maxY };
      });
  }

  nearest(x: number, y: number, maxDist = 160): string | null {
    let best: string | null = null;
    let bestD = maxDist * maxDist;
    for (const r of this.named) {
      if (x < r.minX - maxDist || x > r.maxX + maxDist || y < r.minY - maxDist || y > r.maxY + maxDist) continue;
      const p = r.pts;
      for (let i = 2; i < p.length; i += 2) {
        const ax = p[i - 2], ay = p[i - 1], dx = p[i] - ax, dy = p[i + 1] - ay;
        const l2 = dx * dx + dy * dy;
        const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
        const ex = ax + t * dx - x, ey = ay + t * dy - y;
        const d = ex * ex + ey * ey;
        if (d < bestD) { bestD = d; best = r.name!; }
      }
    }
    return best;
  }
}
