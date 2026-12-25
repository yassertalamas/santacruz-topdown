import { Building, MapData, Road } from '../../map/MapData';

/** Vías que cuentan como calle (las peatonales internas y ciclovías no llevan galería ni local). */
const CALLE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'primary_link', 'secondary_link', 'tertiary_link']);
const C = 32;

export function dentroAnillo(x: number, z: number, p: number[]): boolean {
  let ins = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) ins = !ins;
  return ins;
}

interface Tramo { ax: number; az: number; bx: number; bz: number; hw: number }

/** Consultas rápidas sobre lo que rodea una pared: otros edificios y calles. */
export class Entorno {
  private readonly edificios = new Map<number, Building[]>();
  private readonly calles = new Map<number, Tramo[]>();

  constructor(private readonly map: MapData) {
    for (const b of map.buildings) this.meter(this.edificios, b, b.minX, b.minY, b.maxX, b.maxY);
    for (const r of map.roads) if (CALLE.has(r.highway)) this.tramos(r);
  }

  private tramos(r: Road): void {
    for (let i = 2; i < r.pts.length; i += 2) {
      const t = { ax: r.pts[i - 2], az: r.pts[i - 1], bx: r.pts[i], bz: r.pts[i + 1], hw: r.width / 2 };
      this.meter(this.calles, t, Math.min(t.ax, t.bx), Math.min(t.az, t.bz), Math.max(t.ax, t.bx), Math.max(t.az, t.bz));
    }
  }

  private meter<T>(m: Map<number, T[]>, v: T, x0: number, z0: number, x1: number, z1: number): void {
    for (let x = Math.floor(x0 / C); x <= Math.floor(x1 / C); x++) for (let z = Math.floor(z0 / C); z <= Math.floor(z1 / C); z++) {
      const k = x * 100000 + z, l = m.get(k);
      if (l) l.push(v); else m.set(k, [v]);
    }
  }

  /** ¿(x, z) cae dentro de algún edificio? (los huecos/patios no cuentan) */
  ocupado(x: number, z: number): boolean { return this.vecino(x, z) !== undefined; }

  vecino(x: number, z: number): Building | undefined {
    for (const b of this.edificios.get(Math.floor(x / C) * 100000 + Math.floor(z / C)) ?? []) {
      if (x < b.minX || x > b.maxX || z < b.minY || z > b.maxY || !dentroAnillo(x, z, b.pts)) continue;
      if (!b.holes?.some((h) => dentroAnillo(x, z, h))) return b;
    }
    return undefined;
  }

  /** Metros libres desde (x, z) hasta el borde de calzada más cercano (negativo = sobre la calzada). `n` filtra lo que está detrás. */
  hastaCalle(x: number, z: number, nx?: number, nz?: number, radio = 24): number {
    let mejor = Infinity;
    for (let cx = Math.floor((x - radio) / C); cx <= Math.floor((x + radio) / C); cx++) for (let cz = Math.floor((z - radio) / C); cz <= Math.floor((z + radio) / C); cz++) {
      for (const t of this.calles.get(cx * 100000 + cz) ?? []) {
        const dx = t.bx - t.ax, dz = t.bz - t.az, l2 = dx * dx + dz * dz || 1;
        const k = Math.max(0, Math.min(1, ((x - t.ax) * dx + (z - t.az) * dz) / l2));
        const px = t.ax + k * dx - x, pz = t.az + k * dz - z, d = Math.hypot(px, pz);
        if (nx !== undefined && d > t.hw && (px * nx + pz * nz!) / d < 0.6) continue;
        mejor = Math.min(mejor, d - t.hw);
      }
    }
    return mejor;
  }

  enPlaza(x: number, z: number): boolean { return dentroAnillo(x, z, this.map.plaza.pts); }
}
