import { Escombros } from '../ambiente/Escombros';
import { Kiosco } from '../landmarks/feria';
import { Npc, Mundo } from '../npc/Npc';
import { CollisionWorld } from '../physics/CollisionWorld';
import { Auto, circulosAuto } from './Auto';

/** Lo que pasa cuando el auto o la moto del jugador chocan con algo blando (todo en tono de dibujo animado, sin heridas). */
export const IMPACTO = {
  /** Velocidad mínima (m/s) para romper un kiosco o para mandar a alguien por el aire. */
  vKiosco: 1.5,
  vGente: 1.5,
  /** Distancia extra (m) más allá de los círculos del vehículo a la que alguien sale despedido («por al lado»). */
  margenGente: 0.55,
  /** Lanzamiento: horizontal = base + k·velocidad (tope), vertical = base + k·velocidad. */
  lanzar: { base: 2.5, k: 0.55, max: 13, vyBase: 3, vyK: 0.18, giro: 7 },
  pedazosKiosco: 34,
  /** Cuántos segundos tarda en rearmarse un kiosco roto (0 = no se rearma). */
  rearmarEn: 60,
} as const;

const FRASES = ['¡Aaay!', '¡Epa, epa!', '¡Ay, mi madre!', '¡Fijate por dónde vas!', '¡Cuidado, pues!'];

/**
 * Detecta los choques de los vehículos del jugador con los kioscos de la feria (se rompen en pedazos) y con la gente
 * (sale despedida, cae al suelo y se levanta). Se llama una vez por frame, después de actualizar los vehículos.
 */
export class Impactos {
  constructor(
    private readonly world: CollisionWorld,
    private readonly escombros: Escombros,
    private readonly autos: () => readonly Auto[],
    private readonly gente: () => readonly Npc[],
    private readonly kioscos: () => readonly Kiosco[],
    private readonly mundo: Mundo,
    private readonly decir: (n: Npc, texto: string) => void = () => {},
  ) {}

  update(dt = 1 / 60): void {
    this.rearmar(dt);
    for (const a of this.autos()) {
      if (!a.ridden) continue;
      const v = Math.max(Math.abs(a.speed), a.vImpacto);
      if (v < Math.min(IMPACTO.vKiosco, IMPACTO.vGente)) continue;
      const dir = a.speed < 0 ? -1 : 1, fx = Math.sin(a.heading) * dir, fz = Math.cos(a.heading) * dir;
      const circ = circulosAuto(a.x, a.z, a.heading, a.espec);
      if (v >= IMPACTO.vKiosco) for (const k of this.kioscos()) if (!k.roto && this.tocaKiosco(k, circ, a.radio)) this.romper(k, fx, fz, v);
      if (v >= IMPACTO.vGente) this.lanzarGente(circ, a.radio, fx, fz, v);
    }
  }

  /** Pasado `rearmarEn` s el kiosco vuelve entero, salvo que haya un vehículo encima (entonces espera). */
  private rearmar(dt: number): void {
    if (IMPACTO.rearmarEn <= 0) return;
    for (const k of this.kioscos()) {
      if (!k.roto) continue;
      k.rotoT += dt;
      if (k.rotoT < IMPACTO.rearmarEn) continue;
      if (this.autos().some((a) => this.tocaKiosco(k, circulosAuto(a.x, a.z, a.heading, a.espec), a.radio + 0.3))) continue;
      k.roto = false; k.rotoT = 0; k.grupo.visible = true;
      this.world.agregar(k.solido);
    }
  }

  private tocaKiosco(k: Kiosco, circ: [number, number][], r: number): boolean {
    const c = Math.cos(k.th), s = Math.sin(k.th);
    for (const [x, z] of circ) {
      const la = (x - k.ox) * c - (z - k.oz) * s, lb = (x - k.ox) * s + (z - k.oz) * c;
      if (Math.abs(la - k.a) < k.mediaAncho + r + 0.15 && Math.abs(lb - k.b) < k.mediaFondo + r + 0.15) return true;
    }
    return false;
  }

  /** Rompe el kiosco: desaparece su malla y su mostrador, salen pedazos y quien lo atendía sale despedido. */
  romper(k: Kiosco, fx: number, fz: number, v: number): void {
    k.roto = true; k.rotoT = 0;
    k.grupo.visible = false;
    this.world.quitar(k.solido);
    this.escombros.romper(k.x, k.z, k.colores, IMPACTO.pedazosKiosco, fx, fz, Math.min(8, 2 + v * 0.5));
    for (const n of this.gente()) {
      if (!n.activo || n.lanzado || Math.hypot(n.x - k.x, n.z - k.z) > k.mediaAncho + 0.6) continue;
      this.lanzar(n, fx, fz, v);
    }
  }

  private lanzarGente(circ: [number, number][], r: number, fx: number, fz: number, v: number): void {
    const R = r + IMPACTO.margenGente;
    for (const n of this.gente()) {
      if (!n.activo || n.lanzado) continue;
      for (const [x, z] of circ) {
        if (Math.hypot(n.x - x, n.z - z) < R) { this.lanzar(n, fx, fz, v, x, z); break; }
      }
    }
  }

  private lanzar(n: Npc, fx: number, fz: number, v: number, cx = n.x - fx, cz = n.z - fz): void {
    const L = IMPACTO.lanzar;
    // hacia delante y un poco hacia el costado, alejándose del vehículo
    let ax = n.x - cx, az = n.z - cz;
    const l = Math.hypot(ax, az) || 1; ax /= l; az /= l;
    let dx = fx * 0.65 + ax * 0.75, dz = fz * 0.65 + az * 0.75;
    const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
    const vel = Math.min(L.max, L.base + L.k * v);
    const lado = Math.sign(fx * az - fz * ax) || 1;
    n.lanzar(dx * vel, dz * vel, L.vyBase + L.vyK * v, L.giro * lado * (0.8 + Math.random() * 0.5), this.mundo);
    n.yaw = Math.atan2(dx, dz);
    this.decir(n, FRASES[Math.floor(Math.random() * FRASES.length)]);
  }
}
