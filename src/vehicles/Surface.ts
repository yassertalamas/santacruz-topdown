import { MapData } from '../map/MapData';

const NON_CARRIAGEWAY = new Set(['footway', 'path', 'pedestrian', 'steps', 'cycleway', 'corridor']);
const CELL = 0.5;

/**
 * Superficie lógica del suelo: calzada (vías para vehículos) frente a acera/plaza/parque.
 * El suelo del juego es plano, así que el «bordillo» es la frontera entre ambos tipos.
 * Raster de 0.5 m construido una vez a partir de las calles de OSM.
 */
export class Surface {
  private readonly w: number;
  private readonly h: number;
  private readonly grid: Uint8Array;
  /** Segmentos de calzada (x0,z0,x1,z1,semiancho) para orientar objetos a lo largo de la calle. */
  private readonly segs: number[][] = [];

  constructor(map: MapData) {
    this.w = Math.ceil(map.width / CELL);
    this.h = Math.ceil(map.height / CELL);
    this.grid = new Uint8Array(this.w * this.h);
    for (const r of map.roads) {
      if (NON_CARRIAGEWAY.has(r.highway)) continue;
      const hw = r.width / 2;
      for (let i = 2; i < r.pts.length; i += 2) this.stamp(r.pts[i - 2], r.pts[i - 1], r.pts[i], r.pts[i + 1], hw);
    }
  }

  private stamp(ax: number, az: number, bx: number, bz: number, hw: number): void {
    this.segs.push([ax, az, bx, bz, hw]);
    const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - hw) / CELL)), x1 = Math.min(this.w - 1, Math.ceil((Math.max(ax, bx) + hw) / CELL));
    const z0 = Math.max(0, Math.floor((Math.min(az, bz) - hw) / CELL)), z1 = Math.min(this.h - 1, Math.ceil((Math.max(az, bz) + hw) / CELL));
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    for (let cz = z0; cz <= z1; cz++) {
      for (let cx = x0; cx <= x1; cx++) {
        const px = (cx + 0.5) * CELL, pz = (cz + 0.5) * CELL;
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
        const ex = ax + t * dx - px, ez = az + t * dz - pz;
        if (ex * ex + ez * ez <= hw * hw) this.grid[cz * this.w + cx] = 1;
      }
    }
  }

  /** ¿(x, z) está sobre calzada? */
  isRoad(x: number, z: number): boolean {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    if (cx < 0 || cz < 0 || cx >= this.w || cz >= this.h) return false;
    return this.grid[cz * this.w + cx] === 1;
  }

  /**
   * Normal del bordillo en (x, z): dirección unitaria hacia el lado de tipo `side` (true = calzada).
   * Devuelve null si no se detecta frontera cerca.
   */
  normalToward(x: number, z: number, side: boolean): [number, number] | null {
    let sx = 0, sz = 0;
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      for (const d of [0.7, 1.4]) {
        const ox = Math.cos(a) * d, oz = Math.sin(a) * d;
        if (this.isRoad(x + ox, z + oz) === side) { sx += ox; sz += oz; }
      }
    }
    const l = Math.hypot(sx, sz);
    return l < 1e-6 ? null : [sx / l, sz / l];
  }

  /** Punto de calzada más cercano a (x, z) dentro de maxDist, con el rumbo de la calle ahí. */
  nearestRoadPoint(x: number, z: number, maxDist: number, accept?: (px: number, pz: number) => boolean): { x: number; z: number; heading: number } | null {
    let best: { x: number; z: number; heading: number } | null = null;
    let bestD = maxDist * maxDist;
    for (const [ax, az, bx, bz, hw] of this.segs) {
      if (hw < 3) continue;
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      const px = ax + t * dx, pz = az + t * dz;
      const d2 = (px - x) ** 2 + (pz - z) ** 2;
      if (d2 >= bestD || (accept && !accept(px, pz))) continue;
      bestD = d2;
      best = { x: px, z: pz, heading: Math.atan2(dx, dz) };
    }
    return best;
  }
}
