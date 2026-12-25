import { FERIA as F } from '../config/feria';
import { FeriaInfo, PuntoFeria } from '../landmarks/feria';
import { lookAleatorio, Rng } from '../npc/look';
import { Npc } from '../npc/Npc';
import { NpcManager } from '../npc/NpcManager';

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const girar = (actual: number, meta: number, dt: number, vel = 6) => actual + wrap(meta - actual) * Math.min(1, dt * vel);

/**
 * Gente de la feria del patio de la Manzana Uno. No usa la navegación de la plaza: cada persona la anima este sistema.
 *  - vendedores: detrás de cada mostrador, gesticulan de vez en cuando;
 *  - curiosos: van de un kiosco a otro (o a mirar el baile), se paran un rato mirando la mercadería y siguen;
 *  - bailarines: una ronda alrededor de la pista pintada, con brazos en alto y pasos en su sitio.
 * Se apartan si el jugador pasa pegado, para no atravesarlo.
 */
export class Feria {
  readonly gente: Npc[] = [];

  constructor(private readonly npcs: NpcManager, private readonly info: FeriaInfo, private readonly rng: Rng) {
    this.vendedores(); this.bailarines(); this.curiosos();
  }

  /** Cuánta gente hay (para depurar). */
  get total(): number { return this.gente.filter((n) => n.activo).length; }

  private apartar(n: Npc, dt: number): void {
    const J = this.npcs.jugador, dx = n.x - J.x, dz = n.z - J.z, d = Math.hypot(dx, dz);
    if (d < 1.05 && d > 1e-3) { const e = (1.05 - d) * Math.min(1, dt * 6); n.x += (dx / d) * e; n.z += (dz / d) * e; }
  }

  private crear(x: number, z: number, yaw: number, animador: (n: Npc, dt: number) => void, opciones: { anciano?: boolean } = {}): Npc | null {
    let npc: Npc | null = null;
    npc = this.npcs.crearAnimada(lookAleatorio(this.rng, opciones), x, z, yaw, (dt) => { if (npc) animador(npc, dt); });
    if (npc) this.gente.push(npc);
    return npc;
  }

  private vendedores(): void {
    for (const v of this.info.vendedores) {
      let gesto = 3 + this.rng() * 8;
      this.crear(v.x, v.z, v.yaw, (n, dt) => {
        n.amp *= 1 - Math.min(1, dt * 6); n.gestoT += dt;
        gesto -= dt;
        if (gesto <= 0) { n.gesticula = !n.gesticula; gesto = n.gesticula ? 1.5 + this.rng() * 2 : 4 + this.rng() * 8; }
        n.yaw = girar(n.yaw, v.yaw + Math.sin(n.gestoT * 0.4 + n.id) * 0.25, dt, 3);
        n.cabeza = Math.sin(n.gestoT * 0.7 + n.id) * 0.35;
      });
    }
  }

  private bailarines(): void {
    const { x: cx, z: cz } = this.info.baile, N = F.baile.bailarines;
    for (let i = 0; i < N; i++) {
      const fase0 = (i / N) * Math.PI * 2, radio = 1.5 + (i % 2) * 0.7;
      let ang = fase0;
      this.crear(cx + Math.cos(fase0) * radio, cz + Math.sin(fase0) * radio, 0, (n, dt) => {
        ang += dt * 0.22 * (i % 2 ? -1 : 1); // la ronda gira despacio (en dos anillos, en sentidos opuestos)
        n.gestoT += dt; n.fase += dt * 8; n.amp += (0.55 - n.amp) * Math.min(1, dt * 4);
        n.x = cx + Math.cos(ang) * radio; n.z = cz + Math.sin(ang) * radio;
        n.y = 0.05 * Math.abs(Math.sin(n.gestoT * 5)); // saltitos al ritmo
        n.yaw = Math.atan2(cx - n.x, cz - n.z) + Math.sin(n.gestoT * 2.5 + i) * 0.7; // se bambolea mirando al centro
        n.baila = 1; n.gesticula = false; n.cabeza = Math.sin(n.gestoT * 2.5 + i) * 0.3;
      }, { anciano: false });
    }
  }

  private curiosos(): void {
    const sitios: PuntoFeria[] = this.info.mirar;
    if (sitios.length === 0) return;
    const ocupados = new Set<number>();
    const { x: bx, z: bz, radio } = this.info.baile;
    for (let c = 0; c < F.curiosos; c++) {
      let destino: PuntoFeria = sitios[0], idx = -1, espera = 0, andando = false;
      const elegir = (): void => {
        if (idx >= 0) ocupados.delete(idx);
        if (this.rng() < 0.2) { // mirar el baile desde afuera de la ronda
          const a = this.rng() * Math.PI * 2, r = radio + 2.2;
          const x = bx + Math.cos(a) * r, z = bz + Math.sin(a) * r;
          destino = { x, z, yaw: Math.atan2(bx - x, bz - z) }; idx = -1;
        } else {
          for (let k = 0; k < 12; k++) { const i = Math.floor(this.rng() * sitios.length); if (!ocupados.has(i)) { idx = i; destino = sitios[i]; ocupados.add(i); break; } }
        }
        andando = true;
      };
      const ini = sitios[(c * 3) % sitios.length];
      const n = this.crear(ini.x, ini.z, ini.yaw, (p, dt) => {
        p.gestoT += dt;
        if (andando) {
          const dx = destino.x - p.x, dz = destino.z - p.z, d = Math.hypot(dx, dz);
          if (d < 0.1) { andando = false; espera = 5 + this.rng() * 8; p.gesticula = false; }
          else {
            const paso = Math.min(d, 1.15 * dt);
            p.x += (dx / d) * paso; p.z += (dz / d) * paso;
            p.yaw = girar(p.yaw, Math.atan2(dx, dz), dt, 8);
            p.fase += dt * 8; p.amp += (1 - p.amp) * Math.min(1, dt * 8); p.cabeza *= 1 - Math.min(1, dt * 4);
          }
        } else {
          p.amp *= 1 - Math.min(1, dt * 6);
          p.yaw = girar(p.yaw, destino.yaw, dt, 5);
          p.cabeza = Math.sin(p.gestoT * 0.9 + p.id) * 0.5; // mira la mercadería de un lado a otro
          if (this.rng() < dt * 0.15) p.gesticula = !p.gesticula; // a veces señala algo
          espera -= dt;
          if (espera <= 0) elegir();
        }
        this.apartar(p, dt);
      });
      if (n) { idx = (c * 3) % sitios.length; ocupados.add(idx); destino = ini; espera = 2 + this.rng() * 6; }
    }
  }
}
