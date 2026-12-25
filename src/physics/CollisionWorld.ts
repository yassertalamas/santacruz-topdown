import { Building } from '../map/MapData';

/** Edificio sólido para colisión: anillo exterior + huecos (patios transitables), en el plano XZ (metros). */
export interface Solid {
  rings: number[][]; // rings[0] = exterior; resto = huecos. Puntos aplanados [x, z, ...].
  minX: number; minZ: number; maxX: number; maxZ: number;
  height: number;
  stamp: number;
}

const CELL = 16; // m

/** Rectángulo orientado que se mueve (vehículos): centro, rumbo (dirección = (sin yaw, cos yaw)) y medias dimensiones. */
export interface Dinamico { x: number; z: number; yaw: number; hw: number; hl: number }

export function solidsFromBuildings(buildings: Building[], heightOf: (b: Building) => number): Solid[] {
  return buildings.map((b) => ({
    rings: [b.pts, ...(b.holes ?? [])],
    minX: b.minX, minZ: b.minY, maxX: b.maxX, maxZ: b.maxY,
    height: heightOf(b),
    stamp: 0,
  }));
}

const solidoVacio = (): Solid => ({ rings: [new Array(8).fill(0)], minX: 0, maxX: 0, minZ: 0, maxZ: 0, height: 2, stamp: 0 });
const toca = (s: Solid, x: number, z: number, r: number) => x + r >= s.minX && x - r <= s.maxX && z + r >= s.minZ && z - r <= s.maxZ;

/** Escribe en `s` las esquinas y la caja envolvente del rectángulo orientado `d`. */
function orientar(s: Solid, d: Dinamico): void {
  const c = Math.cos(d.yaw), sn = Math.sin(d.yaw), ring = s.rings[0];
  let k = 0, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [lx, lz] of [[-d.hw, -d.hl], [d.hw, -d.hl], [d.hw, d.hl], [-d.hw, d.hl]]) {
    const px = d.x + lx * c + lz * sn, pz = d.z - lx * sn + lz * c;
    ring[k++] = px; ring[k++] = pz;
    x0 = Math.min(x0, px); x1 = Math.max(x1, px); z0 = Math.min(z0, pz); z1 = Math.max(z1, pz);
  }
  s.minX = x0; s.maxX = x1; s.minZ = z0; s.maxZ = z1;
}

interface Hit { inside: boolean; d2: number; cx: number; cz: number }

/**
 * Colisión círculo-vs-polígono sobre los polígonos reales. Rejilla espacial con índices acotados
 * al rango válido (los polígonos que salen del mapa no producen alias de celdas).
 * El movimiento se hace en subpasos menores que el radio y con depenetración (desliza por las paredes),
 * así que no se atraviesan muros aunque el delta de un frame sea enorme.
 */
export class CollisionWorld {
  readonly solids: Solid[];
  private readonly cells = new Map<number, Solid[]>();
  private readonly cols: number;
  private readonly rows: number;
  private query = 0;
  /** Sólidos móviles (vehículos), rehechos cada frame con `setDinamicos`: el jugador, la patineta y los NPCs no los atraviesan. */
  private readonly dyn: Solid[] = [];
  private nDyn = 0;
  /** Segundo grupo de sólidos móviles: el auto del jugador (que se excluye de sus propias consultas). */
  private readonly extra: Solid[] = [];
  private nExtra = 0;
  private conExtra = true;
  private conMoviles = true;
  private readonly width: number;
  private readonly height: number;

  constructor(solids: Solid[], width: number, height: number) {
    this.solids = solids;
    this.width = width;
    this.height = height;
    this.cols = Math.ceil(width / CELL) + 1;
    this.rows = Math.ceil(height / CELL) + 1;
    for (const s of solids) {
      const x0 = this.cx(s.minX), x1 = this.cx(s.maxX), z0 = this.cz(s.minZ), z1 = this.cz(s.maxZ);
      for (let cz = z0; cz <= z1; cz++) {
        for (let cx = x0; cx <= x1; cx++) {
          const k = cz * this.cols + cx;
          const l = this.cells.get(k);
          if (l) l.push(s); else this.cells.set(k, [s]);
        }
      }
    }
  }

  /** Vuelve a poner un sólido estático que se había quitado con `quitar` (el kiosco que se rearma). */
  agregar(s: Solid): void {
    if (this.solids.includes(s)) return;
    this.solids.push(s);
    const x0 = this.cx(s.minX), x1 = this.cx(s.maxX), z0 = this.cz(s.minZ), z1 = this.cz(s.maxZ);
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
      const k = cz * this.cols + cx, l = this.cells.get(k);
      if (l) l.push(s); else this.cells.set(k, [s]);
    }
  }

  /** Quita un sólido estático del mundo (algo que se destruye: un kiosco). */
  quitar(s: Solid): void {
    const i = this.solids.indexOf(s);
    if (i >= 0) this.solids.splice(i, 1);
    const x0 = this.cx(s.minX), x1 = this.cx(s.maxX), z0 = this.cz(s.minZ), z1 = this.cz(s.maxZ);
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
      const l = this.cells.get(cz * this.cols + cx);
      if (!l) continue;
      const j = l.indexOf(s);
      if (j >= 0) l.splice(j, 1);
    }
  }

  private cx(x: number): number { return Math.min(this.cols - 1, Math.max(0, Math.floor(x / CELL))); }
  private cz(z: number): number { return Math.min(this.rows - 1, Math.max(0, Math.floor(z / CELL))); }

  /** Sustituye los sólidos móviles por los `n` primeros rectángulos de `rects`. */
  setDinamicos(rects: readonly Dinamico[], n: number): void {
    for (let i = 0; i < n; i++) orientar(this.dyn[i] ?? (this.dyn[i] = solidoVacio()), rects[i]);
    this.nDyn = n;
  }

  setExtra(rects: readonly Dinamico[]): void {
    for (let i = 0; i < rects.length; i++) orientar(this.extra[i] ?? (this.extra[i] = solidoVacio()), rects[i]);
    this.nExtra = rects.length;
  }

  /** Ejecuta `f` sin tener en cuenta los sólidos `extra`. */
  sinExtra(f: () => void): void {
    this.conExtra = false;
    try { f(); } finally { this.conExtra = true; }
  }

  /** Ejecuta `f` sin ningún vehículo: para quien quedó encerrado entre ellos y tiene que salir (las paredes siguen valiendo). */
  sinVehiculos<T>(f: () => T): T {
    this.conMoviles = false;
    try { return f(); } finally { this.conMoviles = true; }
  }

  /** Sólidos cuyas celdas intersectan el cuadrado [x±r, z±r] (sin duplicados); con `moviles` incluye los vehículos. */
  private nearby(x: number, z: number, r: number, moviles = true): Solid[] {
    const out: Solid[] = [];
    const stamp = ++this.query;
    const x0 = this.cx(x - r), x1 = this.cx(x + r), z0 = this.cz(z - r), z1 = this.cz(z + r);
    for (let cz = z0; cz <= z1; cz++) {
      for (let cx = x0; cx <= x1; cx++) {
        const l = this.cells.get(cz * this.cols + cx);
        if (!l) continue;
        for (const s of l) {
          if (s.stamp === stamp) continue;
          s.stamp = stamp;
          if (x + r < s.minX || x - r > s.maxX || z + r < s.minZ || z - r > s.maxZ) continue;
          out.push(s);
        }
      }
    }
    if (moviles && this.conMoviles) {
      for (let i = 0; i < this.nDyn; i++) if (toca(this.dyn[i], x, z, r)) out.push(this.dyn[i]);
      if (this.conExtra) for (let i = 0; i < this.nExtra; i++) if (toca(this.extra[i], x, z, r)) out.push(this.extra[i]);
    }
    return out;
  }

  private nearest(s: Solid, x: number, z: number): Hit {
    let inside = false, best = Infinity, bx = 0, bz = 0;
    for (const ring of s.rings) {
      const n = ring.length;
      for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
        const xi = ring[i], zi = ring[i + 1], xj = ring[j], zj = ring[j + 1];
        const dx = xi - xj, dz = zi - zj;
        const l2 = dx * dx + dz * dz;
        const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - xj) * dx + (z - zj) * dz) / l2));
        const px = xj + t * dx, pz = zj + t * dz;
        const d2 = (px - x) ** 2 + (pz - z) ** 2;
        if (d2 < best) { best = d2; bx = px; bz = pz; }
        if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside; // par/impar: huecos descuentan
      }
    }
    return { inside, d2: best, cx: bx, cz: bz };
  }

  /** ¿Un círculo de radio r en (x, z) toca algún edificio? */
  collides(x: number, z: number, r: number): boolean {
    for (const s of this.nearby(x, z, r)) {
      const h = this.nearest(s, x, z);
      if (h.inside || h.d2 <= r * r) return true;
    }
    return false;
  }

  /** Empuja el círculo fuera de los edificios que solapa. Devuelve null si no logra dejarlo libre. */
  resolve(x: number, z: number, r: number): { x: number; z: number } | null {
    for (let pass = 0; pass < 6; pass++) {
      let moved = false;
      for (const s of this.nearby(x, z, r)) {
        const h = this.nearest(s, x, z);
        if (!h.inside && h.d2 > r * r) continue;
        const d = Math.sqrt(h.d2);
        // fuera: alejarse del punto más cercano; dentro: salir hacia la frontera más cercana.
        const nx = d > 1e-9 ? (h.inside ? h.cx - x : x - h.cx) / d : 1;
        const nz = d > 1e-9 ? (h.inside ? h.cz - z : z - h.cz) / d : 0;
        x = h.cx + nx * (r + 1e-3);
        z = h.cz + nz * (r + 1e-3);
        moved = true;
      }
      if (!moved) return { x, z };
    }
    return this.collides(x, z, r) ? null : { x, z };
  }

  /** Mueve el círculo (dx, dz) en subpasos de r/2, deslizando por las paredes. */
  move(x: number, z: number, dx: number, dz: number, r: number): { x: number; z: number } {
    const len = Math.hypot(dx, dz);
    const n = Math.max(1, Math.ceil(len / (r * 0.5)));
    const sx = dx / n, sz = dz / n;
    for (let i = 0; i < n; i++) {
      let nx = x + sx, nz = z + sz;
      if (this.collides(nx, nz, r)) {
        const fix = this.resolve(nx, nz, r);
        if (!fix) continue; // no se pudo: se queda donde estaba
        nx = fix.x; nz = fix.z;
      }
      // Límite del mapa: se recorta y solo se acepta si no queda dentro de un edificio.
      const cx = Math.min(this.width - r, Math.max(r, nx)), cz = Math.min(this.height - r, Math.max(r, nz));
      if ((cx !== nx || cz !== nz) && this.collides(cx, cz, r)) continue;
      x = cx; z = cz;
    }
    return { x, z };
  }

  /** ¿El punto (x, z) está dentro de un edificio más alto que y? (para la cámara) */
  insideBuildingAbove(x: number, z: number, y: number): boolean {
    for (const s of this.nearby(x, z, 0, false)) {
      if (s.height > y && this.nearest(s, x, z).inside) return true;
    }
    return false;
  }
}
