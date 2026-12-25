import { DIALOGOS } from '../config/dialogos';
import { lookMotociclista, crearRng } from '../npc/look';
import { Npc } from '../npc/Npc';
import { NpcManager } from '../npc/NpcManager';
import { PlayerController } from '../player/PlayerController';
import { TrafficManager } from '../traffic/TrafficManager';
import { modeloGeo } from '../traffic/modelos';
import { Vehiculo } from '../traffic/Vehiculo';
import { Peatonal } from '../plaza/layout';
import { CollisionWorld } from '../physics/CollisionWorld';
import { Auto, EspecAuto } from './Auto';
import { Surface } from './Surface';
import { VehicleManager } from './VehicleManager';

/** Cuánto antes de subir (m/s) se considera que un vehículo del tráfico está lo bastante lento para tomarlo (≈ 14 km/h). */
export const VELOCIDAD_MAX_TOMA = 4;
/** Distancia (m) desde la carrocería para ofrecer subir. */
export const ALCANCE_TOMA = 2.2;
/** Vehículos tomados que se quedan en la calle: al pasar de aquí, desaparece el más viejo. */
export const MAX_DEJADOS = 6;

const T_ACERCAR = 0.6, T_BAJAR = 1.0, T_SUBIR = 0.25;
const suave = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
const mezcla = (a: number, b: number, k: number) => a + (b - a) * k;

interface Escena {
  auto: Auto;
  conductor: Npc | null;
  /** Lado de la puerta del conductor: +1 izquierda, -1 derecha. */
  lado: number;
  /** Posición del asiento del conductor en el marco del vehículo (x izquierda, z adelante). */
  asiento: [number, number];
  t: number;
  desdeX: number; desdeZ: number;
  dijoSorpresa: boolean; dijoAdios: boolean;
}

/**
 * Tomar un auto o una moto del tráfico. El conductor sale de buena manera (sin violencia): el camba se acerca a la
 * puerta, el conductor se sorprende, baja con las manos arriba y se aleja caminando como un peatón más; entonces
 * el camba sube y el vehículo pasa a ser conducible. Al bajarse, el vehículo se queda donde lo dejó.
 */
export class TomaVehiculo {
  private escena: Escena | null = null;
  private readonly dejados: Auto[] = [];
  /** Conductores que ya salieron y se están alejando hasta un punto desde el que siguen solos. */
  private readonly alejandose: { n: Npc; x0: number; z0: number; x1: number; z1: number; t: number; dur: number }[] = [];
  /** Avisos: un conductor dijo algo (para mostrar el globo) y un vehículo nuevo existe (para el solido/obstáculos). */
  alHablar: ((n: Npc, texto: string) => void) | null = null;
  alCrear: ((a: Auto) => void) | null = null;
  alQuitar: ((a: Auto) => void) | null = null;
  private azar = crearRng(4242);

  constructor(
    private readonly player: PlayerController,
    private readonly vehicles: VehicleManager,
    private readonly traffic: TrafficManager,
    private readonly npcs: NpcManager,
    private readonly world: CollisionWorld,
    private readonly surface: Surface,
    private readonly peatonales: readonly Peatonal[],
    private readonly gente: () => Iterable<{ x: number; z: number }>,
  ) {}

  get activa(): boolean { return this.escena !== null; }

  /** El vehículo del tráfico que se puede tomar desde la posición del jugador, con el texto del botón. */
  candidato(x: number, z: number): { vehiculo: Vehiculo; label: string } | null {
    if (this.escena) return null;
    const v = this.traffic.tomable(x, z, ALCANCE_TOMA, VELOCIDAD_MAX_TOMA);
    return v ? { vehiculo: v, label: v.tipo === 'moto' ? 'Subir a la moto' : 'Subir al auto' } : null;
  }

  /** El jugador pulsó E con un vehículo del tráfico al alcance. */
  iniciar(v: Vehiculo): void {
    if (this.escena) return;
    const espec: EspecAuto = { tipo: v.tipo, modelo: v.modeloId, color: v.color, largo: v.largo, ancho: v.ancho };
    const g = modeloGeo(v.modeloId);
    const asiento: [number, number] = g.conductor ? [g.conductor[0], g.conductor[2]] : [0, g.jinete!.z];
    this.traffic.retirar(v); // deja de ser tráfico: pasa a ser un vehículo del jugador
    const auto = new Auto(this.world, this.surface, this.peatonales, v.x, v.z, v.yaw, espec);
    auto.speed = v.v; auto.reservado = true;
    auto.gente = () => this.gente();
    this.vehicles.añadir(auto);
    this.alCrear?.(auto);
    const lado = asiento[0] >= 0 ? 1 : -1;
    const f = [Math.sin(v.yaw), Math.cos(v.yaw)], l = [Math.cos(v.yaw), -Math.sin(v.yaw)];
    const look = v.tipo === 'moto' ? lookMotociclista(crearRng(v.id * 31 + 7), v.modeloId === 'trabajo') : undefined;
    const conductor = this.npcs.crearConductor(v.x + l[0] * asiento[0] + f[0] * asiento[1], v.z + l[1] * asiento[0] + f[1] * asiento[1], v.yaw, look);
    if (conductor) { conductor.sit = 1; conductor.seat = { y: v.tipo === 'moto' ? g.jinete!.y : 0.42 } as Npc['seat']; }
    this.escena = { auto, conductor, lado, asiento, t: 0, desdeX: this.player.x, desdeZ: this.player.z, dijoSorpresa: false, dijoAdios: false };
    this.player.externalControl = true;
    this.vehicles.enabled = false;
    this.limitarDejados(auto);
  }

  /** Marco del vehículo: punto a `izq` metros a la izquierda y `adel` metros adelante de su centro. */
  private punto(a: Auto, izq: number, adel: number): [number, number] {
    const s = Math.sin(a.heading), c = Math.cos(a.heading);
    return [a.x + c * izq + s * adel, a.z - s * izq + c * adel];
  }

  update(dt: number): void {
    // conductores que se alejan: caminan en línea recta unos metros y luego siguen solos como peatones
    for (let i = this.alejandose.length - 1; i >= 0; i--) {
      const a = this.alejandose[i];
      a.t += dt;
      const k = Math.min(1, a.t / a.dur);
      a.n.x = mezcla(a.x0, a.x1, k); a.n.z = mezcla(a.z0, a.z1, k);
      a.n.yaw = Math.atan2(a.x1 - a.x0, a.z1 - a.z0);
      a.n.fase += dt * 9; a.n.amp = k < 1 ? 1 : 0; a.n.gesticula = false;
      if (k >= 1) { this.npcs.soltarConductor(a.n); this.alejandose.splice(i, 1); }
    }
    const e = this.escena;
    if (!e) return;
    const a = e.auto, p = this.player;
    e.t += dt;
    const lado = e.lado, ancho = a.espec.ancho;
    const puertaIzq = lado * (ancho / 2 + 0.55);
    const meta = this.punto(a, e.asiento[0] + puertaIzq - lado * 0.0, e.asiento[1] + 0.85); // dónde espera el camba: junto a la puerta, un poco adelante
    const k1 = suave(e.t / T_ACERCAR);

    // el camba camina hasta la puerta del conductor y lo mira
    p.x = mezcla(e.desdeX, meta[0], k1); p.z = mezcla(e.desdeZ, meta[1], k1);
    const cond = e.conductor, cp = this.punto(a, e.asiento[0], e.asiento[1]);
    p.heading = Math.atan2(cp[0] - p.x, cp[1] - p.z);
    p.model.root.position.set(p.x, 0, p.z); p.model.root.rotation.set(0, p.heading, 0);
    p.speed = 0; p.model.update(dt, k1 < 1 ? 1 : 0, false);

    if (cond) {
      cond.activo = true;
      if (e.t < T_ACERCAR + T_BAJAR) {
        // sorpresa: manos arriba y una frase; luego baja del vehículo
        const kb = suave((e.t - T_ACERCAR * 0.7) / T_BAJAR);
        if (!e.dijoSorpresa && e.t > T_ACERCAR * 0.4) { e.dijoSorpresa = true; this.alHablar?.(cond, DIALOGOS.conductorSorpresa[Math.floor(this.azar() * DIALOGOS.conductorSorpresa.length)]); }
        if (!e.dijoAdios && kb > 0.5) { e.dijoAdios = true; this.alHablar?.(cond, DIALOGOS.conductorSeVa[Math.floor(this.azar() * DIALOGOS.conductorSeVa.length)]); }
        const fuera = this.punto(a, e.asiento[0] + puertaIzq, e.asiento[1] - 0.45);
        const ini = this.punto(a, e.asiento[0], e.asiento[1]);
        cond.x = mezcla(ini[0], fuera[0], kb); cond.z = mezcla(ini[1], fuera[1], kb);
        cond.yaw = a.heading + lado * Math.PI / 2 * kb;
        cond.sit = 1 - kb; cond.gesticula = true; cond.amp = 0;
        cond.y = 0;
      }
    }

    if (e.t >= T_ACERCAR + T_BAJAR) this.terminar(e);
  }

  private terminar(e: Escena): void {
    const a = e.auto;
    if (e.conductor) {
      const c = e.conductor;
      c.sit = 0; c.seat = null;
      // se aleja: unos metros hacia atrás y afuera, hasta el punto transitable más cercano
      const lejos = this.punto(a, e.asiento[0] + e.lado * (a.espec.ancho / 2 + 2.6), e.asiento[1] - 2.2);
      const destino = this.npcs.puntoPeaton(lejos[0], lejos[1]);
      const [x1, z1] = destino && Math.hypot(destino[0] - c.x, destino[1] - c.z) < 14 ? destino : lejos;
      const d = Math.hypot(x1 - c.x, z1 - c.z);
      this.alejandose.push({ n: c, x0: c.x, z0: c.z, x1, z1, t: 0, dur: Math.max(0.5, d / 1.6) });
    }
    this.escena = null;
    a.reservado = false;
    this.vehicles.enabled = true;
    this.vehicles.subir(a); // el camba se desliza al asiento y desde aquí conduce
    void T_SUBIR;
  }

  /** Cuando el jugador baja, el vehículo queda donde estaba. Sólo se recuerdan los últimos `MAX_DEJADOS`. */
  private limitarDejados(nuevo: Auto): void {
    this.dejados.push(nuevo);
    while (this.dejados.length > MAX_DEJADOS) {
      const viejo = this.dejados.shift()!;
      if (viejo === this.vehicles.active) { this.dejados.push(viejo); break; }
      this.vehicles.quitar(viejo);
      this.alQuitar?.(viejo);
    }
  }
}
