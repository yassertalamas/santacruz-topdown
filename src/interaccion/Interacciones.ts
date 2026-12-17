import { ID_JUGADOR, INTERACCION as C } from '../config/interaccion';
import { CollisionWorld } from '../physics/CollisionWorld';
import { PLAYER_RADIUS, PlayerController } from '../player/PlayerController';
import { Seat } from '../plaza/layout';
import { VehicleManager } from '../vehicles/VehicleManager';

export type EstadoInteraccion = 'libre' | 'sentandose' | 'sentado' | 'levantandose';

const MOVER = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

/**
 * Lo que el jugador hace a pie con la tecla E fuera de los vehículos: sentarse en un banco.
 * Los vehículos tienen prioridad: si hay uno al alcance, E es para subir. `update` va después del de vehículos.
 */
export class Interacciones {
  estado: EstadoInteraccion = 'libre';
  /** Texto de la acción disponible con E (null = ninguna). */
  aviso: string | null = null;
  seat: Seat | null = null;
  private cercano: Seat | null = null;
  private t = 0;
  private desde = { x: 0, z: 0, yaw: 0 };

  constructor(
    private readonly player: PlayerController,
    private readonly vehiculos: () => VehicleManager,
    private readonly world: CollisionWorld,
    private readonly seats: Seat[],
  ) {}

  /** El jugador pulsó E. */
  usar(): void {
    const v = this.vehiculos();
    if (v.state !== 'foot') return;
    if (this.estado === 'sentado') { this.levantarse(); return; }
    if (this.estado === 'libre' && !v.nearby && this.cercano) this.sentarse(this.cercano);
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
    if (this.estado === 'libre') {
      this.cercano = v.state === 'foot' && !v.nearby ? this.asientoLibre() : null;
      if (this.cercano) { this.aviso = 'Sentarte'; p.eReserved = true; }
      return;
    }
    p.eReserved = true;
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
    return `interacción: ${this.estado}${this.seat ? ` (asiento #${this.seat.id})` : ''}${this.aviso ? ` · E: ${this.aviso}` : ''}`;
  }
}

function wrap(a: number): number { return Math.atan2(Math.sin(a), Math.cos(a)); }
