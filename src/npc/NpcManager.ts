import * as THREE from 'three';
import { CollisionWorld } from '../physics/CollisionWorld';
import { MapData } from '../map/MapData';
import { Surface } from '../vehicles/Surface';
import { PLAZA } from '../config/plaza';
import { Seat, SeatKind } from '../plaza/layout';
import { crearRng, lookAleatorio, Rng } from './look';
import { JugadorInfo, Mundo, Npc, TipoNpc } from './Npc';
import { Navigation } from './Navigation';
import { NpcRenderer } from './NpcRenderer';
import { NpcLook } from './look';

/**
 * Gestiona los NPCs de la plaza: crea, actualiza y dibuja a todos, reparte los asientos (una reserva por asiento)
 * y mantiene la navegación. Los comportamientos concretos se definen en `pensar` (por defecto: paseante).
 */
export class NpcManager implements Mundo {
  readonly npcs: Npc[] = [];
  readonly nav: Navigation;
  readonly render: NpcRenderer;
  readonly rng: Rng = crearRng(777);
  readonly jugador: JugadorInfo = { x: 0, z: 0, vx: 0, vz: 0, montado: false, velocidad: 0 };
  private px = 0; private pz = 0; private primero = true;
  /** Comportamiento por tipo; si no hay, se usa el de paseante. */
  readonly cerebros = new Map<TipoNpc, (n: Npc, m: NpcManager) => void>();

  constructor(map: MapData, readonly world: CollisionWorld, surface: Surface, readonly seats: Seat[], scene: THREE.Scene, capacidad = 64) {
    this.nav = new Navigation(map, world, surface);
    this.render = new NpcRenderer(capacidad);
    scene.add(this.render.mesh);
  }

  /** Crea un NPC en (x, z); devuelve null si no hay hueco. */
  crear(tipo: TipoNpc, look: NpcLook, x: number, z: number, yaw = 0): Npc | null {
    if (this.npcs.length >= this.render.max) return null;
    const n = new Npc(this.npcs.length, tipo, look, x, z, yaw);
    this.npcs.push(n);
    this.render.asignar(n, this.npcs.length - 1);
    this.render.commitColores();
    n.parado(0.3 + this.rng() * 2);
    return n;
  }

  /** NPCs de prueba de la Fase 3: paseantes sobre los caminos de la plaza. */
  crearPrueba(cantidad: number): void {
    for (let i = 0; i < cantidad; i++) {
      const [x, z] = this.nav.puntoCamino(this.rng);
      this.crear('paseante', lookAleatorio(this.rng), x, z, this.rng() * 6.28);
    }
  }

  // ── asientos ──
  reservar(seat: Seat, npcId: number): boolean {
    if (seat.ocupadoPor !== null && seat.ocupadoPor !== npcId) return false;
    seat.ocupadoPor = npcId; return true;
  }
  liberar(seat: Seat, npcId: number): void { if (seat.ocupadoPor === npcId) seat.ocupadoPor = null; }
  asientosLibres(kind: SeatKind): Seat[] { return this.seats.filter((s) => s.kind === kind && s.ocupadoPor === null); }
  /** Asiento libre más cercano a (x, z) dentro de `radio` metros, con algo de azar entre los 3 más próximos. */
  asientoCercano(kind: SeatKind, x: number, z: number, radio: number): Seat | null {
    const c = this.asientosLibres(kind).map((s) => ({ s, d: Math.hypot(s.x - x, s.z - z) })).filter((o) => o.d < radio).sort((a, b) => a.d - b.d);
    return c.length ? c[Math.floor(this.rng() * Math.min(3, c.length))].s : null;
  }

  // ── comportamiento por defecto ──
  pensar(n: Npc): void {
    const cerebro = this.cerebros.get(n.tipo);
    if (cerebro) { cerebro(n, this); return; }
    this.paseante(n);
  }

  paseante(n: Npc): void {
    const P = PLAZA.npc.paseante, r = this.rng();
    if (r < P.sentarse) {
      const seat = this.asientoCercano('banco', n.x, n.z, 70);
      if (seat && n.sentarse(seat, this, P.sentadoMin + this.rng() * (P.sentadoMax - P.sentadoMin))) {
        // si hay alguien sentado al lado, conversan (gesticulan) un rato
        const vecino = this.npcs.find((o) => o !== n && o.seat && o.seat.kind === 'banco' && o.seat.furniture === seat.furniture);
        if (vecino) { n.socio = vecino; n.gesticula = this.rng() < 0.6; }
        else if (this.rng() < 0.3) n.darTaza();
        return;
      }
    }
    if (r < P.sentarse + P.pasear) {
      const [x, z] = this.nav.puntoCamino(this.rng);
      if (n.irA(x, z, this)) { n.nota = 'paseando'; return; }
    }
    n.gesticular(3 + this.rng() * 4);
  }

  update(dt: number, jug: { x: number; z: number; montado: boolean }): void {
    dt = Math.min(dt, 0.1);
    const J = this.jugador;
    if (this.primero) { this.px = jug.x; this.pz = jug.z; this.primero = false; }
    J.vx = (jug.x - this.px) / Math.max(dt, 1e-3); J.vz = (jug.z - this.pz) / Math.max(dt, 1e-3);
    J.x = jug.x; J.z = jug.z; J.montado = jug.montado; J.velocidad = Math.hypot(J.vx, J.vz);
    this.px = jug.x; this.pz = jug.z;
    for (const n of this.npcs) { n.update(dt, this); this.render.escribir(n); }
    this.render.terminar();
  }

  /** Resumen para F1: NPCs por estado y tipo, y asientos libres/ocupados. */
  debugText(): string {
    const porEstado: Record<string, number> = {};
    for (const n of this.npcs) porEstado[n.estado] = (porEstado[n.estado] ?? 0) + 1;
    const ocu = this.seats.filter((s) => s.ocupadoPor !== null).length;
    return `NPCs ${this.npcs.length}: ` + Object.entries(porEstado).map(([k, v]) => `${k} ${v}`).join(' · ') + `\nasientos ${ocu}/${this.seats.length} ocupados`;
  }
}
