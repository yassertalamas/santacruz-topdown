import { PALOMAS as P } from '../config/palomas';
import { Rng } from '../npc/look';

export type EstadoPaloma = 'picotea' | 'camina' | 'vuela';

export interface Paloma {
  x: number; y: number; z: number; yaw: number;
  estado: EstadoPaloma;
  /** Cabeza hacia el suelo (0–1) y fase del aleteo. */
  picoteo: number; aleteo: number;
  t: number; dur: number; altura: number;
  x0: number; z0: number; tx: number; tz: number;
  /** Retardo antes de reaccionar al susto (s), para que la bandada no salga de golpe. */
  retardo: number;
  bandada: number;
  /** Una compañera salió volando: la sigue aunque estés lejos. */
  alarma: boolean;
}

export interface Amenaza { x: number; z: number; velocidad: number }

const entre = (r: [number, number] | readonly [number, number], a: number) => r[0] + (r[1] - r[0]) * a;

/** Lógica de las palomas (sin gráficos): picotean y caminan; si te acercás (más cuanto más rápido venís) vuelan a otro sitio. */
export class Palomas {
  readonly palomas: Paloma[] = [];

  /** @param libre ¿se puede estar de pie en (x, z)? (sin edificios, árboles ni calzada). */
  constructor(centros: readonly { x: number; z: number }[], private readonly libre: (x: number, z: number) => boolean, private readonly rng: Rng) {
    centros.forEach((c, b) => {
      const n = Math.round(entre(P.porBandada, rng()));
      for (let i = 0; i < n; i++) {
        for (let intento = 0; intento < 12; intento++) {
          const a = rng() * Math.PI * 2, r = 0.4 + rng() * 1.8;
          const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
          if (!libre(x, z)) continue;
          this.palomas.push({ x, y: 0, z, yaw: rng() * Math.PI * 2, estado: 'picotea', picoteo: 0, aleteo: 0, t: rng() * 2, dur: entre(P.suelo.picoteo, rng()), altura: 0, x0: x, z0: z, tx: x, tz: z, retardo: 0, bandada: b, alarma: false });
          break;
        }
      }
    });
  }

  update(dt: number, am: Amenaza): void {
    const radio = am.velocidad < 0.5 ? P.susto.quieto : P.susto.base + P.susto.factor * am.velocidad;
    for (const p of this.palomas) {
      if (p.estado === 'vuela') { this.volar(p, dt); continue; }
      const d = Math.hypot(p.x - am.x, p.z - am.z);
      if (p.alarma) {
        p.retardo -= dt;
        if (p.retardo <= 0) { p.alarma = false; this.despegar(p, am); continue; }
      } else if (d < radio) {
        if (p.retardo <= 0 && p.t >= 0) p.retardo = 0.05 + this.rng() * 0.3; // empieza a contar
        else if (p.retardo > 0) { p.retardo -= dt; if (p.retardo <= 0) { this.despegar(p, am); continue; } }
      } else p.retardo = 0;
      this.suelo(p, dt);
    }
  }

  private suelo(p: Paloma, dt: number): void {
    p.t += dt;
    if (p.estado === 'picotea') {
      p.picoteo += ((Math.sin(p.t * 9) > 0.2 ? 1 : 0) - p.picoteo) * Math.min(1, dt * 14);
      if (p.t >= p.dur) {
        p.estado = 'camina'; p.t = 0; p.dur = entre(P.suelo.paseo, this.rng());
        p.yaw += (this.rng() - 0.5) * 2.4; p.picoteo = 0;
      }
    } else {
      const nx = p.x + Math.sin(p.yaw) * P.suelo.velocidad * dt, nz = p.z + Math.cos(p.yaw) * P.suelo.velocidad * dt;
      if (this.libre(nx, nz)) { p.x = nx; p.z = nz; } else p.yaw += Math.PI * (0.6 + this.rng() * 0.8);
      p.picoteo = Math.max(0, p.picoteo - dt * 6) + Math.max(0, Math.sin(p.t * 12)) * 0.15;
      if (p.t >= p.dur) { p.estado = 'picotea'; p.t = 0; p.dur = entre(P.suelo.picoteo, this.rng()); }
    }
  }

  /** Vuela lejos de la amenaza y busca dónde caer. */
  private despegar(p: Paloma, am: Amenaza): void {
    for (const q of this.palomas) { // la bandada entera se asusta, con un pequeño retardo cada una
      if (q !== p && q.bandada === p.bandada && q.estado !== 'vuela' && !q.alarma && Math.hypot(q.x - p.x, q.z - p.z) < 5) { q.alarma = true; q.retardo = 0.05 + this.rng() * 0.35; }
    }
    const lejos = Math.atan2(p.x - am.x, p.z - am.z);
    let tx = p.x, tz = p.z, ok = false;
    for (let i = 0; i < 14 && !ok; i++) {
      const a = lejos + (this.rng() - 0.5) * (i < 8 ? 1.6 : 6.28), d = entre(P.vuelo.distancia, this.rng());
      tx = p.x + Math.sin(a) * d; tz = p.z + Math.cos(a) * d;
      ok = this.libre(tx, tz) && Math.hypot(tx - am.x, tz - am.z) > 5;
    }
    if (!ok) { tx = p.x + Math.sin(lejos) * 4; tz = p.z + Math.cos(lejos) * 4; } // sin sitio libre: un saltito
    Object.assign(p, { estado: 'vuela', t: 0, x0: p.x, z0: p.z, tx, tz, yaw: Math.atan2(tx - p.x, tz - p.z), retardo: 0, altura: entre(P.vuelo.altura, this.rng()), picoteo: 0 });
    p.dur = Math.max(0.8, Math.hypot(tx - p.x, tz - p.z) / P.vuelo.velocidad);
  }

  private volar(p: Paloma, dt: number): void {
    p.t += dt; p.aleteo += dt * 26;
    const s = Math.min(1, p.t / p.dur), k = s * s * (3 - 2 * s);
    p.x = p.x0 + (p.tx - p.x0) * k; p.z = p.z0 + (p.tz - p.z0) * k;
    p.y = Math.sin(Math.PI * Math.min(1, s * 1.05)) * p.altura;
    if (s >= 1) { p.estado = 'picotea'; p.y = 0; p.t = 0; p.dur = entre(P.suelo.picoteo, this.rng()); p.aleteo = 0; }
  }
}
