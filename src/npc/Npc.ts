import { CollisionWorld } from '../physics/CollisionWorld';
import { Seat } from '../plaza/layout';
import { PLAZA } from '../config/plaza';
import { NpcLook, Rng } from './look';
import { Navigation, RADIO_NAV } from './Navigation';

/**
 * NPC genérico con máquina de estados. Los comportamientos de alto nivel (paseante, vendedor, gendarme…) se
 * construyen encima con estas órdenes: `irA`, `sentarse`, `levantarse`, `comprar`, `conversar`, `patrullar`,
 * `parado`, y los gestos `gesticular` / `beber`. Un asiento solo lo ocupa un NPC (reserva en `Mundo`).
 */
export type EstadoNpc = 'idle' | 'caminar' | 'sentarse' | 'sentado' | 'levantarse' | 'comprar' | 'conversar' | 'patrullar';
export type TipoNpc = 'paseante' | 'lustrabotas' | 'vendedor' | 'gendarme';

export interface JugadorInfo { x: number; z: number; vx: number; vz: number; montado: boolean; velocidad: number }

/** Lo que un NPC necesita del mundo. */
export interface Mundo {
  world: CollisionWorld;
  nav: Navigation;
  rng: Rng;
  npcs: readonly Npc[];
  jugador: JugadorInfo;
  reservar(seat: Seat, npcId: number): boolean;
  liberar(seat: Seat, npcId: number): void;
  /** Se llama cuando el NPC queda libre y debe decidir qué hacer. */
  pensar(npc: Npc): void;
}

const C = PLAZA.npc;
const angDiff = (a: number, b: number) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

export class Npc {
  slot = 0;
  x: number; z: number; y = 0; yaw: number;
  estado: EstadoNpc = 'idle';
  /** Pose (la lee NpcRenderer). */
  fase = 0; amp = 0; sit = 0; cabeza = 0; sorbo = 0; gestoT = 0; gesticula = false; taza = false;
  seat: Seat | null = null;
  ruta: [number, number][] = [];
  private rutaI = 0;
  private alLlegar: (() => void) | null = null;
  timer = 0;
  private desde: [number, number] = [0, 0];
  private mirarA: [number, number] | null = null;
  /** Patrulla: puntos que recorre en bucle. */
  patrulla: [number, number][] | null = null;
  private patI = 0;
  socio: Npc | null = null;
  private sorboT = 4; sorbos = 0;
  private reaccion = 0; private reaccionX = 0; private reaccionZ = 0;
  private atascado = 0; private ultimoX = 0; private ultimoZ = 0;
  /** Etiqueta libre para depurar (qué está haciendo, en palabras). */
  nota = '';

  constructor(readonly id: number, readonly tipo: TipoNpc, readonly look: NpcLook, x: number, z: number, yaw = 0) {
    this.x = x; this.z = z; this.yaw = yaw; this.ultimoX = x; this.ultimoZ = z;
  }

  get velocidad(): number { return C.velocidadCaminar * (0.85 + (this.id % 7) * 0.05); }
  get libre(): boolean { return this.estado === 'idle'; }

  // ── órdenes ──
  /** Camina hasta (x, z); al llegar llama a `alLlegar`. Devuelve false si no hay ruta. */
  irA(x: number, z: number, m: Mundo, alLlegar?: () => void): boolean {
    const r = m.nav.ruta(this.x, this.z, x, z);
    if (!r || r.length === 0) return false;
    this.ruta = r; this.rutaI = 0; this.alLlegar = alLlegar ?? null; this.atascado = 0;
    this.estado = this.patrulla ? 'patrullar' : 'caminar';
    return true;
  }

  parado(segundos: number): void { this.estado = 'idle'; this.timer = segundos; this.gesticula = false; }

  gesticular(segundos: number): void { this.parado(segundos); this.gesticula = true; this.nota = 'gesticulando'; }

  /** Reserva el asiento, camina hasta su acceso y se sienta. Devuelve false si está ocupado o no hay ruta. */
  sentarse(seat: Seat, m: Mundo, segundos: number): boolean {
    if (!m.reservar(seat, this.id)) return false;
    this.seat = seat; this.nota = `yendo a sentarse (${seat.kind})`;
    const ok = this.irA(seat.acceso[0], seat.acceso[1], m, () => {
      this.estado = 'sentarse'; this.sit = 0; this.desde = [this.x, this.z]; this.timer = segundos;
    });
    if (!ok) { m.liberar(seat, this.id); this.seat = null; this.nota = ''; }
    return ok;
  }

  levantarse(): void {
    if (this.estado !== 'sentado' && this.estado !== 'sentarse') return;
    this.estado = 'levantarse'; this.gesticula = false; this.nota = 'levantándose';
  }

  /** Se queda mirando a (tx, tz) un rato (p. ej. ante un vendedor) y recibe un vasito de café. */
  comprar(tx: number, tz: number, segundos: number): void {
    this.estado = 'comprar'; this.timer = segundos; this.mirarA = [tx, tz]; this.nota = 'comprando';
  }

  conversar(con: Npc | null, segundos: number): void {
    this.estado = this.estado === 'sentado' ? 'sentado' : 'conversar';
    this.socio = con; this.gesticula = true;
    if (this.estado === 'conversar') this.timer = segundos;
    this.nota = 'conversando';
  }

  patrullar(puntos: [number, number][], m: Mundo): void {
    this.patrulla = puntos; this.patI = 0; this.nota = 'patrullando';
    this.irA(puntos[0][0], puntos[0][1], m, () => this.siguientePatrulla(m));
  }
  private siguientePatrulla(m: Mundo): void {
    // parada breve mirando alrededor y siguiente punto
    this.estado = 'idle'; this.timer = C.patrulla.paradaMin + m.rng() * (C.patrulla.paradaMax - C.patrulla.paradaMin); this.gesticula = false;
    this.cabezaBarrido = this.timer;
    this.alTerminarParada = () => { if (!this.patrulla) return; this.patI = (this.patI + 1) % this.patrulla.length; const p = this.patrulla[this.patI]; this.irA(p[0], p[1], m, () => this.siguientePatrulla(m)); };
  }
  private cabezaBarrido = 0;
  private alTerminarParada: (() => void) | null = null;

  /** Recibe un vasito: lo bebe a sorbos durante un rato. */
  darTaza(): void { this.taza = true; this.sorbos = 3 + Math.floor(Math.random() * 2); this.sorboT = 3; }

  // ── bucle ──
  update(dt: number, m: Mundo): void {
    // ── pose común ──
    this.gestoT += dt;
    if (this.taza && (this.estado === 'sentado' || this.estado === 'idle' || this.estado === 'conversar')) {
      if (this.sorbo === 0) {
        this.sorboT -= dt;
        if (this.sorboT <= 0) this.sorbo = 0.001;
      } else {
        this.sorbo += dt / 0.8; // sube y baja en ~1.6 s
        if (this.sorbo >= 2) { this.sorbo = 0; this.sorbos--; this.sorboT = 5 + m.rng() * 5; if (this.sorbos <= 0) this.taza = false; }
      }
    }
    this.sorboVista = this.sorbo > 0 ? Math.sin(Math.min(1, this.sorbo / 2) * Math.PI) : 0;
    this.estadoLoop(dt, m);
  }
  /** Valor 0..1 que lee el renderer (sorbo suavizado). */
  private sorboVista = 0;
  get sorboAlzado(): number { return this.sorboVista; }

  private estadoLoop(dt: number, m: Mundo): void {
    const quieto = this.estado === 'idle' || this.estado === 'comprar' || this.estado === 'conversar';
    switch (this.estado) {
      case 'idle':
        this.cabeza = this.cabezaBarrido > 0 ? Math.sin(this.gestoT * 1.3) * 0.9 : this.cabeza * (1 - Math.min(1, dt * 4));
        if (this.cabezaBarrido > 0) this.cabezaBarrido -= dt;
        this.timer -= dt;
        if (this.timer <= 0) {
          const f = this.alTerminarParada; this.alTerminarParada = null; this.gesticula = false; this.cabezaBarrido = 0;
          if (f) f(); else m.pensar(this);
        }
        break;
      case 'caminar': case 'patrullar': this.seguirRuta(dt, m); break;
      case 'sentarse': {
        this.sit = Math.min(1, this.sit + dt / 0.9);
        const k = this.sit * this.sit * (3 - 2 * this.sit), s = this.seat!;
        this.x = this.desde[0] + (s.x - this.desde[0]) * k; this.z = this.desde[1] + (s.z - this.desde[1]) * k;
        this.girar(s.yaw, dt, 7); this.amp *= 1 - Math.min(1, dt * 8);
        if (this.sit >= 1) this.estado = 'sentado';
        break;
      }
      case 'sentado':
        this.sit = 1; this.amp = 0; this.cabeza *= 1 - Math.min(1, dt * 3);
        this.timer -= dt;
        if (this.socio) { const a = Math.atan2(this.socio.x - this.x, this.socio.z - this.z); this.cabeza = Math.max(-0.9, Math.min(0.9, angDiff(this.yaw, a))); }
        if (this.timer <= 0) this.levantarse();
        break;
      case 'levantarse': {
        this.sit = Math.max(0, this.sit - dt / 0.8);
        const k = this.sit * this.sit * (3 - 2 * this.sit), s = this.seat!;
        this.x = s.acceso[0] + (s.x - s.acceso[0]) * k; this.z = s.acceso[1] + (s.z - s.acceso[1]) * k;
        if (this.sit <= 0) { m.liberar(s, this.id); this.seat = null; this.socio = null; this.parado(1 + m.rng() * 2); this.nota = ''; }
        break;
      }
      case 'comprar':
        if (this.mirarA) this.girar(Math.atan2(this.mirarA[0] - this.x, this.mirarA[1] - this.z), dt, 6);
        this.timer -= dt;
        if (this.timer <= 0) { this.mirarA = null; this.darTaza(); this.parado(1.5); this.nota = 'con café'; }
        break;
      case 'conversar':
        if (this.socio) this.girar(Math.atan2(this.socio.x - this.x, this.socio.z - this.z), dt, 4);
        this.timer -= dt;
        if (this.timer <= 0) { this.socio = null; this.gesticula = false; this.parado(1 + m.rng()); this.nota = ''; }
        break;
    }
    if (quieto) { this.amp *= 1 - Math.min(1, dt * 6); this.apartarse(dt, m); }
  }

  private girar(objetivo: number, dt: number, vel: number): void {
    const d = angDiff(this.yaw, objetivo), paso = vel * dt;
    this.yaw += Math.abs(d) < paso ? d : Math.sign(d) * paso;
  }

  /** Esquiva al jugador y a otros NPCs (empuja suavemente); devuelve el desplazamiento aplicado. */
  private apartarse(dt: number, m: Mundo): [number, number] {
    let ax = 0, az = 0;
    const j = m.jugador;
    const dx = this.x - j.x, dz = this.z - j.z, d = Math.hypot(dx, dz) || 1e-6;
    const rapido = j.montado && j.velocidad > C.patineta.velocidadMin;
    const radio = rapido ? C.patineta.radio : C.jugador.radio;
    if (d < radio) {
      if (rapido) {
        // paso atrás rápido y breve, alejándose de la trayectoria del jugador
        if (this.reaccion <= 0) { this.reaccion = C.patineta.duracion; const nx = -j.vz, nz = j.vx, l = Math.hypot(nx, nz) || 1, lado = Math.sign(dx * nx + dz * nz) || 1; this.reaccionX = (nx / l) * lado * 0.7 + (dx / d) * 0.5; this.reaccionZ = (nz / l) * lado * 0.7 + (dz / d) * 0.5; }
      } else {
        const f = (1 - d / radio) * C.jugador.empuje;
        ax += (dx / d) * f; az += (dz / d) * f;
      }
    }
    if (this.reaccion > 0) { this.reaccion -= dt; ax += this.reaccionX * C.patineta.empuje; az += this.reaccionZ * C.patineta.empuje; }
    // separación entre NPCs
    for (const o of m.npcs) {
      if (o === this || o.estado === 'sentado' || o.estado === 'sentarse' || o.estado === 'levantarse') continue;
      const ex = this.x - o.x, ez = this.z - o.z, e2 = ex * ex + ez * ez;
      if (e2 < C.separacion * C.separacion && e2 > 1e-6) { const e = Math.sqrt(e2), f = (1 - e / C.separacion) * 1.2; ax += (ex / e) * f; az += (ez / e) * f; }
    }
    if (ax === 0 && az === 0) return [0, 0];
    if (this.estado === 'sentado' || this.estado === 'sentarse' || this.estado === 'levantarse') return [0, 0];
    const p = m.world.move(this.x, this.z, ax * dt, az * dt, RADIO_NAV * 0.7);
    const rx = p.x - this.x, rz = p.z - this.z;
    this.x = p.x; this.z = p.z;
    return [rx, rz];
  }

  private seguirRuta(dt: number, m: Mundo): void {
    const wp = this.ruta[this.rutaI];
    if (!wp) { this.finRuta(); return; }
    let dx = wp[0] - this.x, dz = wp[1] - this.z;
    let d = Math.hypot(dx, dz);
    if (d < 0.4) { this.rutaI++; if (this.rutaI >= this.ruta.length) { this.finRuta(); return; } dx = this.ruta[this.rutaI][0] - this.x; dz = this.ruta[this.rutaI][1] - this.z; d = Math.hypot(dx, dz); }
    // frena si hay alguien delante muy cerca (se esquivan entre ellos)
    let v = this.velocidad;
    const hx = dx / (d || 1), hz = dz / (d || 1);
    for (const o of m.npcs) {
      if (o === this) continue;
      const ex = o.x - this.x, ez = o.z - this.z, e = Math.hypot(ex, ez);
      if (e < 1.1 && ex * hx + ez * hz > 0.4 * e) v *= 0.45;
    }
    if (this.reaccion > 0) v *= 0.2; // se detiene al apartarse de la patineta
    const p = m.world.move(this.x, this.z, hx * v * dt, hz * v * dt, RADIO_NAV * 0.7);
    this.x = p.x; this.z = p.z;
    this.apartarse(dt, m);
    this.girar(Math.atan2(hx, hz), dt, 8);
    this.cabeza *= 1 - Math.min(1, dt * 4);
    const real = Math.hypot(this.x - this.ultimoX, this.z - this.ultimoZ) / Math.max(dt, 1e-3);
    this.amp += (Math.min(1, real / 1.2) - this.amp) * Math.min(1, dt * 8);
    this.fase += real * dt * 5.2;
    this.ultimoX = this.x; this.ultimoZ = this.z;
    // atasco: si apenas avanza varios segundos, reintenta la ruta o se da por vencido
    this.atascado = real < 0.12 ? this.atascado + dt : 0;
    if (this.atascado > C.atascoSegundos) {
      this.atascado = 0;
      const fin = this.ruta[this.ruta.length - 1], cb = this.alLlegar;
      const r = m.nav.ruta(this.x, this.z, fin[0], fin[1]);
      if (r && r.length) { this.ruta = r; this.rutaI = 0; } else { this.ruta = []; this.alLlegar = null; this.cancelarAsiento(m); this.parado(1); void cb; }
    }
  }

  private cancelarAsiento(m: Mundo): void { if (this.seat && this.estado !== 'sentado') { m.liberar(this.seat, this.id); this.seat = null; } }

  private finRuta(): void {
    const f = this.alLlegar; this.alLlegar = null; this.ruta = [];
    this.estado = 'idle'; this.timer = 0.2;
    if (f) f();
  }
}
