import { ID_JUGADOR, INTERACCION as C } from '../config/interaccion';
import { CollisionWorld } from '../physics/CollisionWorld';
import { PLAYER_RADIUS, PlayerController } from '../player/PlayerController';
import { Seat } from '../plaza/layout';
import { Npc } from '../npc/Npc';
import { MISIONES } from '../config/misiones';
import { Encargos } from '../misiones/Encargos';
import { COMERCIOS, Comida } from '../config/comercios';
import { Puesto } from '../landmarks/comercios';
import { DIALOGOS } from '../config/dialogos';
import { VehicleManager } from '../vehicles/VehicleManager';

export type EstadoInteraccion = 'libre' | 'sentandose' | 'sentado' | 'levantandose' | 'comprando';

const MOVER = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

/**
 * Lo que el jugador hace a pie con la tecla E fuera de los vehículos: sentarse en un banco, comprar café a un carrito,
 * comprar salteñas y jugos en los puestos y los encargos (aceptar y entregar).
 * Los vehículos tienen prioridad: si hay uno al alcance, E es para subir. `update` va después del de vehículos.
 */
export class Interacciones {
  estado: EstadoInteraccion = 'libre';
  /** Texto de la acción disponible con E (null = ninguna). */
  aviso: string | null = null;
  seat: Seat | null = null;
  private cercano: Seat | null = null;
  private vendedor: Npc | null = null;
  dinero: number = C.cafe.dineroInicial;
  /** Sorbos que quedan en el vaso (0 = sin café). */
  sorbos = 0;
  /** El jugador habló con esta persona (tema 'venta': ella le vendió algo). */
  alHablar?: (npc: Npc, tema?: 'venta') => void;
  private conversador: Npc | null = null;
  private hablaT = 0;
  /** Avisa cada vez que se traga un bocado: qué comida y de cuántos bocados era. */
  alSorbo?: (comida: Comida | 'café', total: number) => void;
  private sorboT = 0;
  /** Lo que tiene en la mano mientras `sorbos` > 0. */
  comida: Comida | 'café' = 'café';
  private puesto: Puesto | null = null;
  private t = 0;
  /** Lo que E haría ahora con el encargo. */
  private oferta = false;
  private entrega = false;
  private desde = { x: 0, z: 0, yaw: 0 };

  constructor(
    private readonly player: PlayerController,
    private readonly vehiculos: () => VehicleManager,
    private readonly world: CollisionWorld,
    private readonly seats: Seat[],
    /** Vendedores de café disponibles (vacío fuera de horario). */
    private readonly vendedores: () => readonly Npc[],
    private readonly encargos: Encargos | null = null,
    private readonly puestos: readonly Puesto[] = [],
    /** Gente con quien se puede hablar. */
    private readonly personas: () => readonly Npc[] = () => [],
  ) {}

  /** El jugador pulsó E. */
  usar(): void {
    const v = this.vehiculos();
    if (v.state !== 'foot') return;
    if (this.estado === 'sentado') { this.levantarse(); return; }
    if (this.estado !== 'libre' || v.nearby) return;
    if (this.entrega) { this.dinero += this.encargos!.entregar(); this.entrega = false; this.enMano(); } else if (this.oferta) {
      if (this.encargos!.aceptar()) { this.oferta = false; this.vendedor!.atender(this.player.x, this.player.z, 1.5); this.alHablar?.(this.vendedor!, 'venta'); this.player.model.setCup(true, 0); }
    } else if (this.vendedor) { if (this.dinero >= C.cafe.precio) this.comprar(this.vendedor); } else if (this.puesto) this.comprarEnPuesto(this.puesto); else if (this.conversador) this.hablar(this.conversador); else if (this.cercano) this.sentarse(this.cercano);
  }

  private hablar(n: Npc): void {
    if (this.hablaT > 0) return;
    this.hablaT = DIALOGOS.espera;
    n.charlar(this.player.x, this.player.z, 3);
    this.alHablar?.(n);
  }

  /** La persona (activa, que no se va ni cruza la calle) más cercana a menos de `alcance`: con quien se puede hablar. */
  private personaCercana(alcance: number): Npc | null {
    const { x, z } = this.player;
    let mejor: Npc | null = null, md = alcance;
    for (const n of this.personas()) {
      if (!n.activo || n.irse || n.estado === 'cruzar' || n.estado === 'esperarCruce') continue;
      const d = Math.hypot(n.x - x, n.z - z);
      if (d < md) { md = d; mejor = n; }
    }
    return mejor;
  }

  private comprarEnPuesto({ info }: Puesto): void {
    if (this.dinero < info.precio) return;
    this.dinero -= info.precio;
    this.comida = info.tipo; this.sorbos = info.bocados; this.sorboT = 0; this.puesto = null;
    this.enMano();
  }

  private enMano(sip = 0): void { this.player.model.setCup(this.sorbos > 0, sip, this.comida === 'salteña'); }

  private comprar(n: Npc): void {
    const p = this.player;
    this.vendedor = n; this.estado = 'comprando'; this.t = 0;
    // el carrito va delante del vendedor: si el jugador está pegado, se aparta para no quedar dentro
    const dx = p.x - n.x, dz = p.z - n.z, d = Math.hypot(dx, dz) || 1;
    if (d < 1.8) {
      const x = n.x + (dx / d) * 1.8, z = n.z + (dz / d) * 1.8;
      if (!this.world.collides(x, z, PLAYER_RADIUS)) { p.x = x; p.z = z; }
    }
    n.atender(p.x, p.z, C.cafe.atencion);
    this.alHablar?.(n, 'venta');
    p.externalControl = true;
    this.vehiculos().enabled = false;
  }

  private atender(dt: number): void {
    const p = this.player, n = this.vendedor!;
    this.t += dt;
    p.heading = Math.atan2(n.x - p.x, n.z - p.z);
    this.colocar(p.x, p.z, p.heading);
    if (!n.activo || this.t >= C.cafe.atencion) {
      if (n.activo) { this.dinero -= C.cafe.precio; this.comida = 'café'; this.sorbos = C.cafe.sorbos; this.sorboT = 0; }
      this.liberar();
    }
  }

  /** El camba bebe cada pocos segundos hasta terminar el vaso. */
  private beber(dt: number): void {
    if (this.sorbos <= 0 || this.encargos?.estado === 'llevando') return; // con un pedido en la mano no bebe el suyo
    this.sorboT += dt;
    const f = (this.sorboT - C.cafe.entreSorbos) / C.cafe.duracionSorbo;
    if (f >= 1) {
      this.sorbos--; this.sorboT = 0;
      this.alSorbo?.(this.comida, this.comida === 'café' ? C.cafe.sorbos : COMERCIOS.puestos.find((p) => p.tipo === this.comida)!.bocados);
    }
    this.enMano(f > 0 && f < 1 ? Math.sin(f * Math.PI) : 0);
  }

  private sentarse(s: Seat): void {
    if (s.ocupadoPor !== null) return;
    s.ocupadoPor = ID_JUGADOR;
    this.seat = s; this.estado = 'sentandose'; this.t = 0;
    this.desde = { x: this.player.x, z: this.player.z, yaw: this.player.heading };
    this.player.externalControl = true;
    this.vehiculos().enabled = false;
    this.player.model.setSitting(true, s.y);
  }

  private levantarse(): void {
    this.estado = 'levantandose'; this.t = 0;
    this.player.model.setSitting(false);
  }

  update(dt: number): void {
    const v = this.vehiculos(), p = this.player;
    this.aviso = null;
    this.hablaT -= dt;
    this.beber(dt);
    if (this.estado === 'libre') {
      const libre = v.state === 'foot' && !v.nearby;
      const e = this.encargos, llevando = e?.estado === 'llevando';
      this.entrega = libre && llevando && Math.hypot(e.cliente!.x - p.x, e.cliente!.z - p.z) < MISIONES.alcanceEntrega;
      const vend = libre && !this.entrega ? this.vendedorCercano() : null;
      this.oferta = !!vend && e?.estado === 'oferta' && e.vendedor === vend;
      this.vendedor = vend && (this.oferta || (this.sorbos === 0 && !llevando)) ? vend : null;
      this.puesto = libre && !this.entrega && !this.vendedor && !llevando && this.sorbos === 0
        ? this.puestos.find((q) => Math.hypot(q.x - p.x, q.z - p.z) < COMERCIOS.alcance) ?? null : null;
      this.conversador = libre && !this.entrega && !this.vendedor && !this.puesto ? this.personaCercana(this.asientoLibre() ? DIALOGOS.alcanceCerca : DIALOGOS.alcance) : null; // junto a un banco libre, sólo si la persona está pegada a vos
      this.cercano = libre && !this.entrega && !this.vendedor && !this.puesto && !this.conversador ? this.asientoLibre() : null;
      if (this.entrega) this.aviso = 'Entregar el café';
      else if (this.oferta) this.aviso = 'Aceptar encargo';
      else if (this.vendedor) this.aviso = this.dinero >= C.cafe.precio ? `Comprar café (Bs ${C.cafe.precio})` : `No te alcanza para el café (Bs ${C.cafe.precio})`;
      else if (this.puesto) { const i = this.puesto.info; this.aviso = this.dinero >= i.precio ? `${i.comprar} (Bs ${i.precio})` : `No te alcanza (Bs ${i.precio})`; }
      else if (this.conversador) this.aviso = 'Hablar';
      else if (this.cercano) this.aviso = 'Sentarte';
      if (this.aviso) p.eReserved = true;
      return;
    }
    p.eReserved = true;
    if (this.estado === 'comprando') { this.atender(dt); p.speed = 0; p.model.update(dt, 0, false); return; }
    const s = this.seat!;
    this.t = Math.min(1, this.t + dt / C.banco.transicion);
    const k = this.t * this.t * (3 - 2 * this.t);
    if (this.estado === 'sentandose') {
      this.colocar(this.desde.x + (s.x - this.desde.x) * k, this.desde.z + (s.z - this.desde.z) * k, this.desde.yaw + wrap(s.yaw - this.desde.yaw) * k);
      if (this.t >= 1) this.estado = 'sentado';
    } else if (this.estado === 'sentado') {
      this.colocar(s.x, s.z, s.yaw);
      this.aviso = 'Levantarte';
      if (MOVER.some((c) => p.keys.has(c))) this.levantarse();
    } else {
      const [ax, az] = this.salida(s);
      this.colocar(s.x + (ax - s.x) * k, s.z + (az - s.z) * k, s.yaw);
      if (this.t >= 1) this.liberar();
    }
    p.speed = 0;
    p.model.update(dt, 0, false);
  }

  private liberar(): void {
    if (this.seat?.ocupadoPor === ID_JUGADOR) this.seat.ocupadoPor = null;
    this.seat = null; this.estado = 'libre';
    this.player.externalControl = false;
    this.vehiculos().enabled = true;
  }

  private colocar(x: number, z: number, yaw: number): void {
    const p = this.player;
    p.x = x; p.z = z; p.heading = yaw;
    p.model.root.position.set(x, 0, z);
    p.model.root.rotation.set(0, yaw, 0);
  }

  private salida(s: Seat): [number, number] {
    const r = this.world.resolve(s.acceso[0], s.acceso[1], PLAYER_RADIUS);
    return r ? [r.x, r.z] : s.acceso;
  }

  private vendedorCercano(): Npc | null {
    const { x, z } = this.player;
    let mejor: Npc | null = null, md: number = C.cafe.alcance;
    for (const n of this.vendedores()) {
      if (!n.activo || n.irse || n.cliente || n.estado === 'cruzar' || n.estado === 'esperarCruce') continue;
      const d = Math.hypot(n.x - x, n.z - z);
      if (d < md) { md = d; mejor = n; }
    }
    return mejor;
  }

  private asientoLibre(): Seat | null {
    const { x, z } = this.player;
    let mejor: Seat | null = null, md: number = C.banco.alcance;
    for (const s of this.seats) {
      if (s.kind !== 'banco' || s.ocupadoPor !== null) continue;
      const d = Math.min(Math.hypot(s.x - x, s.z - z), Math.hypot(s.acceso[0] - x, s.acceso[1] - z));
      if (d < md) { md = d; mejor = s; }
    }
    return mejor;
  }

  debugText(): string {
    return `Bs ${this.dinero} · ${this.comida}: ${this.sorbos} · interacción: ${this.estado}${this.seat ? ` (asiento #${this.seat.id})` : ''}${this.aviso ? ` · E: ${this.aviso}` : ''}`;
  }
}

function wrap(a: number): number { return Math.atan2(Math.sin(a), Math.cos(a)); }
