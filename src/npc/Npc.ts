import { Producto } from '../config/vendedores';
import { CollisionWorld } from '../physics/CollisionWorld';
import { Seat } from '../plaza/layout';
import { PLAZA } from '../config/plaza';
import { NpcLook, Rng } from './look';
import { Navigation, RADIO_NAV } from './Navigation';
import { Cruce } from '../traffic/Cruces';

/**
 * NPC genérico con máquina de estados. Los comportamientos de alto nivel (paseante, vendedor, gendarme…) se
 * construyen encima con estas órdenes: `irA`, `sentarse`, `levantarse`, `comprar`, `conversar`, `patrullar`,
 * `parado`, y los gestos `gesticular` / `darTaza`. Un asiento solo lo ocupa un NPC (reserva en `Mundo`).
 */
export type EstadoNpc = 'idle' | 'caminar' | 'sentarse' | 'sentado' | 'levantarse' | 'comprar' | 'conversar' | 'patrullar' | 'esperarCruce' | 'cruzar';
export type TipoNpc = 'paseante' | 'lustrabotas' | 'vendedor' | 'gendarme';

export interface JugadorInfo { x: number; z: number; vx: number; vz: number; montado: boolean; velocidad: number }

/** Lo que un NPC necesita del mundo. */
export interface Mundo {
  world: CollisionWorld;
  /** Navegación que le corresponde a este NPC (los vendedores con carrito usan una más ancha). */
  navPara(npc: Npc): Navigation;
  rng: Rng;
  npcs: readonly Npc[];
  jugador: JugadorInfo;
  reservar(seat: Seat, npcId: number): boolean;
  liberar(seat: Seat, npcId: number): void;
  /** Se llama cuando el NPC queda libre y debe decidir qué hacer. */
  pensar(npc: Npc): void;
  /** El NPC llegó a un borde de la plaza y sale: se retira del juego. */
  retirar(npc: Npc): void;
  /** Cruces peatonales: ¿se puede empezar a cruzar?, y reserva/liberación del cruce mientras se cruza. */
  cruceLibre(c: Cruce): boolean;
  cruceReservar(c: Cruce): void;
  cruceLiberar(c: Cruce): void;
}

const C = PLAZA.npc;
const angDiff = (a: number, b: number) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const sentado = (e: EstadoNpc) => e === 'sentado' || e === 'sentarse' || e === 'levantarse';

export class Npc {
  slot = 0;
  /** Tiempo acumulado sin actualizar (LOD de lógica). */
  dtAcum = 0;
  /** false = fuera de la plaza (se reutiliza el objeto al entrar otra persona). */
  activo = true;
  x: number; z: number; y = 0; yaw: number;
  estado: EstadoNpc = 'idle';
  /** Pose (la lee NpcRenderer). */
  fase = 0; amp = 0; sit = 0; cabeza = 0; cabezaX = 0; inclina = 0; sorbo = 0; gestoT = 0;
  gesticula = false; taza = false; lustrando = false; jugando = 0; empujaCarrito = false;
  seat: Seat | null = null;
  ruta: [number, number][] = [];
  private rutaI = 0;
  private alLlegar: (() => void) | null = null;
  timer = 0;
  private desde: [number, number] = [0, 0];
  private mirarA: [number, number] | null = null;
  /** Patrulla: puntos que recorre en bucle y paradas (s) en cada uno. */
  patrulla: [number, number][] | null = null;
  private paradas: number[] | null = null;
  private patI = 0;
  socio: Npc | null = null;
  private sorboT = 4; sorbos = 0;
  private sorboVista = 0;
  private reaccion = 0; private reaccionX = 0; private reaccionZ = 0;
  private atascado = 0; private ultimoX = 0; private ultimoZ = 0;
  private reintentos = 0;
  /** Lo más cerca que estuvo del punto de ruta actual y cuánto lleva sin mejorarlo. */
  private mejorD = Infinity; private sinAvance = 0; private puntoI = -1;
  private cabezaBarrido = 0;
  private alTerminarParada: (() => void) | null = null;
  private esperaT = 3; private juegoT = 4; private jugandoT = 0;
  // ── comportamiento de alto nivel (lo usa NpcManager) ──
  /** Vendedor: parado vendiendo; cliente atendido ahora. */
  vendiendo = false; cliente: Npc | null = null; clienteT = 0;
  /** Lo que vende (solo vendedores). */
  producto: Producto = 'café';
  /** Si no es null, este NPC no piensa ni camina solo: lo anima otro sistema (la feria) cada frame. */
  animador: ((dt: number) => void) | null = null;
  /** 0..1: baila (brazos en alto y balanceo). */
  baila = 0;
  /** Lanzado por un vehículo: vuela, queda un rato en el suelo y se levanta. null = normal. */
  lanzado: { vx: number; vy: number; vz: number; giro: number; fase: 'aire' | 'suelo' | 'levanta'; t: number; boca: number } | null = null;
  /** Giro del cuerpo hacia delante/atrás (rad): 0 de pie, ±1.5 tendido. */
  tumba = 0;
  /** Compañero de paseo (pareja) y si este es quien decide. */
  companero: Npc | null = null; lider = true;
  /** Segundos de vida en la plaza antes de irse por un borde (solo paseantes). */
  vida = Infinity;
  irse = false;
  /** Fija la velocidad (gendarmes en pareja caminan igual). */
  velFija: number | null = null;
  /** Usa la navegación ancha (carrito). */
  ancho = false;
  /** Etiqueta libre para depurar (qué está haciendo, en palabras). */
  nota = '';
  // ── cruce peatonal ──
  cruce: Cruce | null = null;
  private cruceLado: 0 | 1 = 0;
  private cruceDest: [number, number] = [0, 0];
  private cruceFin: (() => void) | null = null;
  private cruceT = 0; private cruceChequeo = 0; private cruceReservado = false;

  constructor(readonly id: number, readonly tipo: TipoNpc, public look: NpcLook, x: number, z: number, yaw = 0) {
    this.x = x; this.z = z; this.yaw = yaw; this.ultimoX = x; this.ultimoZ = z;
  }

  get velocidad(): number { return (this.velFija ?? C.velocidadCaminar * (0.85 + (this.id % 7) * 0.05)) * (this.empujaCarrito ? 0.7 : 1); }
  get ladoCruce(): 0 | 1 { return this.cruceLado; }
  get libre(): boolean { return this.estado === 'idle'; }
  /** Valor 0..1 que lee el renderer (sorbo suavizado). */
  get sorboAlzado(): number { return this.sorboVista; }
  get radio(): number { return this.ancho ? RADIO_NAV * 1.5 : RADIO_NAV * 0.7; }

  /** Vuelve a empezar con otro aspecto en (x, z) (reutiliza el objeto de un NPC que salió). */
  reiniciar(look: NpcLook, x: number, z: number, yaw: number): void {
    this.look = look; this.x = x; this.z = z; this.yaw = yaw; this.y = 0;
    this.estado = 'idle'; this.fase = 0; this.amp = 0; this.sit = 0; this.cabeza = 0; this.cabezaX = 0; this.inclina = 0; this.sorbo = 0;
    this.gesticula = false; this.taza = false; this.lustrando = false; this.jugando = 0;
    this.seat = null; this.ruta = []; this.alLlegar = null; this.patrulla = null; this.paradas = null; this.socio = null; this.companero = null; this.lider = true;
    this.irse = false; this.vida = Infinity; this.nota = ''; this.activo = true; this.atascado = 0; this.ultimoX = x; this.ultimoZ = z;
    this.reaccion = 0; this.alTerminarParada = null; this.cabezaBarrido = 0; this.mirarA = null;
    this.cruce = null; this.cruceFin = null; this.cruceReservado = false;
  }

  /** Un vehículo lo golpea: sale despedido (cartoon: vuela, cae, queda tendido un momento y se levanta). */
  lanzar(vx: number, vz: number, vy: number, giro: number, m: Mundo): void {
    if (this.lanzado) return;
    if (this.seat) m.liberar(this.seat, this.id);
    this.seat = null; this.sit = 0; this.estado = 'idle'; this.ruta = []; this.alLlegar = null; this.cruce = null; this.cruceFin = null; this.cruceReservado = false;
    this.vendiendo = false; this.cliente = null; this.lustrando = false; this.taza = false; this.jugando = 0; this.inclina = 0; this.cabezaX = 0;
    this.gesticula = false; this.baila = 0; this.amp = 0; this.timer = 1; this.irse = false;
    this.lanzado = { vx, vy: vy, vz, giro, fase: 'aire', t: 0, boca: this.id % 2 ? 1 : -1 };
  }

  /** Mientras está lanzado (lo llama NpcManager en lugar de `update`). */
  volar(dt: number, m: Mundo): void {
    const L = this.lanzado;
    if (!L) return;
    L.t += dt;
    if (L.fase === 'aire') {
      L.vy -= 9.8 * dt;
      const nx = this.x + L.vx * dt, nz = this.z + L.vz * dt;
      if (!m.world.collides(nx, this.z, 0.3)) this.x = nx; else L.vx *= -0.2;
      if (!m.world.collides(this.x, nz, 0.3)) this.z = nz; else L.vz *= -0.2;
      this.y = Math.max(0, this.y + L.vy * dt);
      this.tumba += L.giro * dt;
      this.yaw += L.giro * 0.15 * dt;
      this.fase += dt * 14; this.amp = 1; // piernas y brazos patalean
      if (this.y <= 0 && L.vy < 0) {
        // cae: queda tendido (boca arriba o boca abajo)
        L.fase = 'suelo'; L.t = 0; this.y = 0; this.amp = 0;
        this.tumba = Math.atan2(Math.sin(this.tumba), Math.cos(this.tumba));
        L.vx *= 0.3; L.vz *= 0.3;
      }
    } else if (L.fase === 'suelo') {
      // resbala un poco y se acomoda tendido
      const f = Math.max(0, 1 - dt * 4);
      L.vx *= f; L.vz *= f;
      const nx = this.x + L.vx * dt, nz = this.z + L.vz * dt;
      if (!m.world.collides(nx, nz, 0.3)) { this.x = nx; this.z = nz; }
      this.tumba += (L.boca * 1.5 - this.tumba) * Math.min(1, dt * 10);
      this.y += (0.1 - this.y) * Math.min(1, dt * 10);
      if (L.t > 2.6) { L.fase = 'levanta'; L.t = 0; }
    } else {
      const k = Math.min(1, L.t / 0.9);
      this.tumba = L.boca * 1.5 * (1 - k);
      this.y = 0.1 * (1 - k);
      if (k >= 1) { this.lanzado = null; this.tumba = 0; this.y = 0; this.timer = 0.5; this.estado = 'idle'; }
    }
    this.cabeza *= 1 - Math.min(1, dt * 4);
  }

  // ── órdenes ──
  /** Camina hasta (x, z); al llegar llama a `alLlegar`. Devuelve false si no hay ruta. */
  irA(x: number, z: number, m: Mundo, alLlegar?: () => void): boolean {
    const r = m.navPara(this).ruta(this.x, this.z, x, z);
    if (!r || r.length === 0) return false;
    this.ruta = r; this.rutaI = 0; this.alLlegar = alLlegar ?? null; this.atascado = 0; this.reintentos = 0; this.puntoI = -1;
    this.estado = this.patrulla ? 'patrullar' : 'caminar';
    return true;
  }

  /**
   * Cruza la calle por el cruce `c` desde el lado `lado` (0 = plaza, 1 = opuesto): va al borde de la calzada, mira el tráfico,
   * espera a que no venga nadie y cruza; sigue `extra` metros por la acera del otro lado (a lo largo de la calle) y llama a `fin`.
   * Con `yaEnBorde` empieza directamente a esperar (para quien aparece ya en el borde).
   */
  cruzarCalle(c: Cruce, lado: 0 | 1, m: Mundo, extra: number, fin: (() => void) | null, yaEnBorde = false): boolean {
    const otro = c.espera[lado === 0 ? 1 : 0], sg = this.id % 2 === 0 ? 1 : -1;
    this.cruce = c; this.cruceLado = lado; this.cruceFin = fin;
    this.cruceDest = [otro[0] + c.tx * sg * extra, otro[1] + c.tz * sg * extra];
    const empezar = () => { this.estado = 'esperarCruce'; this.cruceT = 0; this.cruceChequeo = 0; this.nota = 'esperando para cruzar'; };
    if (yaEnBorde) { empezar(); return true; }
    const e = c.espera[lado];
    const ok = this.irA(e[0], e[1], m, empezar);
    if (!ok) { this.cruce = null; this.cruceFin = null; }
    else this.nota = 'yendo a cruzar la calle';
    return ok;
  }

  /** Espera `segundos` quieto y luego hace `f` (en vez de volver a pensar). */
  despues(segundos: number, f: () => void): void { this.parado(segundos); this.alTerminarParada = f; }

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

  /** Aparece ya sentado en el asiento (para los NPCs que empiezan en su sitio). */
  sentarInstantaneo(seat: Seat, m: Mundo, segundos: number): boolean {
    if (!m.reservar(seat, this.id)) return false;
    this.seat = seat; this.x = seat.x; this.z = seat.z; this.yaw = seat.yaw; this.sit = 1; this.estado = 'sentado'; this.timer = segundos;
    this.nota = `sentado (${seat.kind})`;
    return true;
  }

  levantarse(): void {
    if (this.estado !== 'sentado' && this.estado !== 'sentarse') return;
    this.estado = 'levantarse'; this.gesticula = false; this.lustrando = false; this.nota = 'levantándose';
  }

  /** Se queda mirando a (tx, tz) un rato (p. ej. ante un vendedor) y recibe un vasito de café. */
  comprar(tx: number, tz: number, segundos: number): void {
    this.estado = 'comprar'; this.timer = segundos; this.mirarA = [tx, tz]; this.nota = 'comprando';
  }

  /** Vendedor: se detiene, mira al jugador en (tx, tz) y le sirve el café. */
  atender(tx: number, tz: number, segundos: number): void {
    this.ruta = []; this.alLlegar = null; this.vendiendo = false;
    this.mirar(tx, tz, segundos);
    this.gesticula = true; this.nota = 'atendiendo al jugador';
  }

  /** Se detiene un momento a mirar al jugador en (tx, tz) mientras habla con él (no toca a quien está sentado). */
  charlar(tx: number, tz: number, segundos: number): void {
    if (this.estado !== 'caminar' && this.estado !== 'idle') return;
    this.ruta = []; this.alLlegar = null;
    this.mirar(tx, tz, segundos);
    this.gesticula = true; this.nota = 'hablando con el jugador';
  }

  /** Parado mirando a (tx, tz) (espectador). */
  mirar(tx: number, tz: number, segundos: number): void { this.parado(segundos); this.mirarA = [tx, tz]; this.nota = 'mirando'; }

  conversar(con: Npc | null, segundos: number): void {
    if (this.estado !== 'sentado') { this.estado = 'conversar'; this.timer = segundos; }
    this.socio = con; this.gesticula = true;
    this.nota = 'conversando';
  }

  patrullar(puntos: [number, number][], m: Mundo, paradas?: number[]): void {
    this.patrulla = puntos; this.paradas = paradas ?? null; this.patI = 0; this.patN = 0; this.nota = 'patrullando';
    this.irA(puntos[0][0], puntos[0][1], m, () => this.siguientePatrulla(m));
  }
  /** ¿Debe esperar a su compañero de patrulla antes de seguir? (no se adelanta ni lo deja atrás). */
  private debeEsperar(): boolean {
    const c = this.companero!;
    return c.patN < this.patN || (c.patN === this.patN && Math.hypot(c.x - this.x, c.z - this.z) > 3.5);
  }
  /** Factor de velocidad al caminar en pareja de patrulla: frena si va por delante, acelera si va por detrás. */
  private ritmoPareja(): number {
    const c = this.companero;
    if (!c?.activo || !c.patrulla || !this.patrulla || c.patN !== this.patN) return 1;
    const t = this.patrulla[this.patI], mio = Math.hypot(t[0] - this.x, t[1] - this.z), suyo = Math.hypot(t[0] - c.x, t[1] - c.z);
    return suyo > mio + 1.5 ? 0.25 : mio > suyo + 1.5 ? 1.35 : 1;
  }
  /** Retoma la patrulla en el punto actual (tras un fallo de ruta) sin reiniciar el recorrido. */
  reanudarPatrulla(m: Mundo): void {
    if (!this.patrulla) return;
    const p = this.patrulla[this.patI];
    if (!this.irA(p[0], p[1], m, () => this.siguientePatrulla(m))) this.parado(1.5);
  }
  private esperaSync = 0;
  /** Cuántos puntos de la patrulla lleva recorridos (sin módulo): la pareja no se adelanta a su compañero. */
  patN = 0;
  private siguientePatrulla(m: Mundo): void {
    // parada breve mirando alrededor y siguiente punto
    this.estado = 'idle'; this.gesticula = false;
    this.timer = this.paradas ? this.paradas[this.patI] : C.patrulla.paradaMin + m.rng() * (C.patrulla.paradaMax - C.patrulla.paradaMin);
    this.cabezaBarrido = this.timer;
    this.esperaSync = 0;
    this.alTerminarParada = () => { if (!this.patrulla) return; this.patN++; this.patI = (this.patI + 1) % this.patrulla.length; const p = this.patrulla[this.patI]; this.irA(p[0], p[1], m, () => this.siguientePatrulla(m)); };
  }

  /** Recibe un vasito: lo bebe a sorbos durante un rato. */
  darTaza(): void { this.taza = true; this.sorbos = 3 + Math.floor(Math.random() * 2); this.sorboT = 3; }

  // ── bucle ──
  update(dt: number, m: Mundo): void {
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
    this.vida -= dt;
    this.estadoLoop(dt, m);
    // posturas que dependen del asiento y de la tarea
    const k = Math.min(1, dt * 5), s = this.seat;
    const inclinaObj = this.lustrando ? 0.55 : 0;
    this.inclina += (inclinaObj - this.inclina) * k;
    let cx = 0;
    if (this.estado === 'sentado' && s) cx = this.lustrando ? 0.55 : s.kind === 'ajedrez' ? 0.5 : s.kind === 'lustrar' ? 0.2 : 0;
    this.cabezaX += (cx - this.cabezaX) * k;
  }

  private estadoLoop(dt: number, m: Mundo): void {
    const quieto = this.estado === 'idle' || this.estado === 'comprar' || this.estado === 'conversar' || this.estado === 'esperarCruce';
    switch (this.estado) {
      case 'idle':
        if (this.mirarA) this.girar(Math.atan2(this.mirarA[0] - this.x, this.mirarA[1] - this.z), dt, 5);
        this.cabeza = this.cabezaBarrido > 0 ? Math.sin(this.gestoT * 1.3) * 0.9 : this.cabeza * (1 - Math.min(1, dt * 4));
        if (this.cabezaBarrido > 0) this.cabezaBarrido -= dt;
        this.timer -= dt;
        // la pareja de gendarmes se espera: no sigue hasta que su compañero esté cerca (máx. 20 s)
        if (this.timer <= 0 && this.alTerminarParada && this.companero?.activo && this.companero.patrulla && this.esperaSync < 20 && this.debeEsperar()) { this.timer = 0.5; this.esperaSync += 0.5; }
        if (this.timer <= 0) {
          const f = this.alTerminarParada; this.alTerminarParada = null; this.gesticula = false; this.cabezaBarrido = 0; this.mirarA = null;
          if (f) f(); else m.pensar(this);
        }
        break;
      case 'caminar': case 'patrullar': this.seguirRuta(dt, m); break;
      case 'esperarCruce': this.esperarCruce(dt, m); break;
      case 'cruzar': this.cruzando(dt, m); break;
      case 'sentarse': {
        this.sit = Math.min(1, this.sit + dt / 0.9);
        const k = this.sit * this.sit * (3 - 2 * this.sit), s = this.seat!;
        this.x = this.desde[0] + (s.x - this.desde[0]) * k; this.z = this.desde[1] + (s.z - this.desde[1]) * k;
        this.girar(s.yaw, dt, 7); this.amp *= 1 - Math.min(1, dt * 8);
        if (this.sit >= 1) this.estado = 'sentado';
        break;
      }
      case 'sentado': {
        this.sit = 1; this.amp = 0;
        this.timer -= dt;
        const s = this.seat!;
        if (this.socio && !(this.socio.activo && (this.socio.estado === 'sentado' || this.socio.estado === 'sentarse'))) { this.socio = null; this.gesticula = false; }
        if (this.socio) {
          this.gesticula = Math.sin(this.gestoT * 0.5 + this.id) > 0.2; // se turnan para hablar
          const a = Math.atan2(this.socio.x - this.x, this.socio.z - this.z);
          this.cabeza = Math.max(-0.9, Math.min(0.9, angDiff(this.yaw, a)));
        } else {
          // espera: de vez en cuando mira alrededor
          this.esperaT -= dt;
          if (this.esperaT <= 0 && this.cabezaBarrido <= 0 && !this.lustrando && s.kind !== 'ajedrez') { this.cabezaBarrido = 3; this.esperaT = 6 + m.rng() * 8; }
          if (this.cabezaBarrido > 0) { this.cabezaBarrido -= dt; this.cabeza = Math.sin(this.gestoT * 1.4) * 0.8; } else this.cabeza *= 1 - Math.min(1, dt * 3);
        }
        if (s.kind === 'ajedrez') { // juega: de vez en cuando alarga la mano al tablero
          this.juegoT -= dt;
          if (this.juegoT <= 0) { this.jugandoT = 2.2; this.juegoT = 6 + m.rng() * 9; }
          if (this.jugandoT > 0) { this.jugandoT -= dt; this.jugando = Math.sin(Math.min(1, (2.2 - this.jugandoT) / 2.2) * Math.PI); } else this.jugando = 0;
        }
        if (this.timer <= 0 && !this.lustrando) this.levantarse();
        break;
      }
      case 'levantarse': {
        this.sit = Math.max(0, this.sit - dt / 0.8);
        const k = this.sit * this.sit * (3 - 2 * this.sit), s = this.seat!;
        this.x = s.acceso[0] + (s.x - s.acceso[0]) * k; this.z = s.acceso[1] + (s.z - s.acceso[1]) * k;
        this.jugando = 0;
        if (this.sit <= 0) { m.liberar(s, this.id); this.seat = null; const r = m.world.resolve(this.x, this.z, this.radio); if (r) { this.x = r.x; this.z = r.z; } this.socio = null; this.parado(1 + m.rng() * 2); this.nota = ''; }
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

  /** En el borde de la calzada: de cara a la calle, mira a un lado y a otro, y cruza cuando está libre. */
  private esperarCruce(dt: number, m: Mundo): void {
    const c = this.cruce!, dir = this.cruceLado === 0 ? 1 : -1;
    // si algo lo empujó hacia la calzada, vuelve a su sitio de espera (repartidos a lo largo del borde para no amontonarse)
    const e = c.espera[this.cruceLado], off = ((this.id % 3) - 1) * 0.8, wx = e[0] + c.tx * off, wz = e[1] + c.tz * off;
    const dx = wx - this.x, dz = wz - this.z, d = Math.hypot(dx, dz);
    if (d > 0.5) {
      const p = m.world.move(this.x, this.z, (dx / d) * 1.2 * dt, (dz / d) * 1.2 * dt, this.radio);
      this.x = p.x; this.z = p.z;
    }
    this.girar(Math.atan2(c.ex * dir, c.ez * dir), dt, 6);
    this.cabeza = Math.sin(this.gestoT * 1.7) * 0.9;
    this.cruceT += dt; this.cruceChequeo -= dt;
    if (this.cruceT > C.cruces.paciencia) { this.cruce = null; this.cruceFin = null; this.irse = false; this.cabeza = 0; this.parado(0.5); this.nota = 'desiste de cruzar'; return; }
    if (this.cruceT > 1.2 && this.cruceChequeo <= 0) {
      this.cruceChequeo = 0.25;
      if (m.cruceLibre(c)) { m.cruceReservar(c); this.cruceReservado = true; this.estado = 'cruzar'; this.cruceT = 0; this.nota = 'cruzando la calle'; }
    }
  }

  /** Cruza en línea recta hasta el destino; libera el cruce al pisar el otro lado. */
  private cruzando(dt: number, m: Mundo): void {
    const c = this.cruce!, dir = this.cruceLado === 0 ? 1 : -1;
    const dx = this.cruceDest[0] - this.x, dz = this.cruceDest[1] - this.z, d = Math.hypot(dx, dz);
    this.cruceT += dt;
    const lateral = ((this.x - c.x) * c.ex + (this.z - c.z) * c.ez) * dir;
    if (this.cruceReservado && lateral > c.semiCalzada + 0.3) { m.cruceLiberar(c); this.cruceReservado = false; }
    if (d < 0.5 || this.cruceT > 25) { this.terminarCruce(m); return; }
    const v = this.velocidad * 1.15, hx = dx / d, hz = dz / d;
    const p = this.paso(m, hx * v * dt, hz * v * dt, this.atascado > 1);
    this.x = p.x; this.z = p.z;
    this.girar(Math.atan2(hx, hz), dt, 9);
    this.cabeza *= 1 - Math.min(1, dt * 4);
    const real = Math.hypot(this.x - this.ultimoX, this.z - this.ultimoZ) / Math.max(dt, 1e-3);
    this.amp += (Math.min(1, real / 1.2) - this.amp) * Math.min(1, dt * 8);
    this.fase += real * dt * 5.2;
    this.ultimoX = this.x; this.ultimoZ = this.z;
    this.atascado = real < 0.12 ? this.atascado + dt : this.atascado > 1 ? this.atascado : 0;
    if (this.atascado > 6 && lateral > c.semiCalzada + 0.3) this.terminarCruce(m); // el resto del camino está bloqueado: se queda donde está
  }

  private terminarCruce(m: Mundo): void {
    if (this.cruceReservado && this.cruce) { m.cruceLiberar(this.cruce); this.cruceReservado = false; }
    const f = this.cruceFin; this.cruceFin = null; this.cruce = null; this.atascado = 0;
    this.estado = 'idle'; this.timer = 0.3; this.nota = '';
    if (f) f();
  }

  private girar(objetivo: number, dt: number, vel: number): void {
    const d = angDiff(this.yaw, objetivo), paso = vel * dt;
    this.yaw += Math.abs(d) < paso ? d : Math.sign(d) * paso;
  }

  /** Esquiva al jugador y a otros NPCs (empuja suavemente). */
  private apartarse(dt: number, m: Mundo, soloJugador = false): void {
    if (sentado(this.estado)) return;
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
    // separación entre NPCs (los sentados no se apartan; el que vende no se mueve por el cliente)
    if (!soloJugador) for (const o of m.npcs) {
      if (o === this || !o.activo || sentado(o.estado)) continue;
      const ex = this.x - o.x, ez = this.z - o.z, e2 = ex * ex + ez * ez;
      if (e2 < C.separacion * C.separacion && e2 > 1e-6) { const e = Math.sqrt(e2), f = (1 - e / C.separacion) * 1.2; ax += (ex / e) * f; az += (ez / e) * f; }
    }
    if (ax === 0 && az === 0) return;
    const p = m.world.move(this.x, this.z, ax * dt, az * dt, this.radio);
    this.x = p.x; this.z = p.z;
  }

  private seguirRuta(dt: number, m: Mundo): void {
    const wp = this.ruta[this.rutaI];
    if (!wp) { this.finRuta(); return; }
    let dx = wp[0] - this.x, dz = wp[1] - this.z;
    let d = Math.hypot(dx, dz);
    if (d < 0.4) { this.rutaI++; if (this.rutaI >= this.ruta.length) { this.finRuta(); return; } dx = this.ruta[this.rutaI][0] - this.x; dz = this.ruta[this.rutaI][1] - this.z; d = Math.hypot(dx, dz); }
    // sin avanzar hacia el punto aunque se mueva (varios peleando por el mismo sitio, o dando vueltas contra algo)
    if (this.puntoI !== this.rutaI) { this.puntoI = this.rutaI; this.mejorD = d; this.sinAvance = 0; }
    else if (d < this.mejorD - 0.2) { this.mejorD = d; this.sinAvance = 0; }
    else if ((this.sinAvance += dt) > C.sinAvanceSegundos) {
      this.sinAvance = 0;
      if (this.rutaI === this.ruta.length - 1 && d < 2) { this.finRuta(); return; } // está al lado: con eso llegó
      this.atascado = C.atascoSegundos + 1;
    }
    // frena si hay alguien delante muy cerca (se esquivan entre ellos)
    let v = this.velocidad * this.ritmoPareja();
    const hx = dx / (d || 1), hz = dz / (d || 1);
    const encerrado = this.reintentos > 0; // ya se trabó: pasa entre la gente y los vehículos parados
    if (!encerrado) for (const o of m.npcs) {
      if (o === this || !o.activo || o === this.companero) continue;
      const ex = o.x - this.x, ez = o.z - this.z, e = Math.hypot(ex, ez);
      if (e < 1.1 && ex * hx + ez * hz > 0.4 * e) v *= 0.45;
    }
    if (this.reaccion > 0) v *= 0.2; // se detiene al apartarse de la patineta
    const p = this.paso(m, hx * v * dt, hz * v * dt, encerrado);
    this.x = p.x; this.z = p.z;
    this.apartarse(dt, m, encerrado);
    this.girar(Math.atan2(hx, hz), dt, 8);
    this.cabeza *= 1 - Math.min(1, dt * 4);
    const real = Math.hypot(this.x - this.ultimoX, this.z - this.ultimoZ) / Math.max(dt, 1e-3);
    this.amp += (Math.min(1, real / 1.2) - this.amp) * Math.min(1, dt * 8);
    this.fase += real * dt * 5.2;
    this.ultimoX = this.x; this.ultimoZ = this.z;
    // atasco: si apenas avanza varios segundos, reintenta la ruta o se da por vencido
    this.atascado = real < 0.12 || this.atascado > C.atascoSegundos ? this.atascado + dt : 0;
    if (this.atascado > C.atascoSegundos) {
      this.atascado = 0;
      const fin = this.ruta[this.ruta.length - 1];
      const r = m.navPara(this).ruta(this.x, this.z, fin[0], fin[1]);
      // la navegación no ve los vehículos: tras varios intentos sin avanzar se rinde y decide otra cosa
      if (r && r.length && ++this.reintentos <= C.reintentosRuta) { this.ruta = r; this.rutaI = 0; this.puntoI = -1; }
      else { this.ruta = []; this.alLlegar = null; this.cancelarAsiento(m); this.cruce = null; this.cruceFin = null; this.irse = false; this.parado(1); }
    }
  }

  /** Un paso; quien ya se atascó una vez pasa entre los vehículos parados para no quedar encerrado en la calzada. */
  private paso(m: Mundo, dx: number, dz: number, encerrado: boolean): { x: number; z: number } {
    const mover = () => m.world.move(this.x, this.z, dx, dz, this.radio);
    return encerrado ? m.world.sinVehiculos(mover) : mover();
  }

  private cancelarAsiento(m: Mundo): void { if (this.seat && this.estado !== 'sentado') { m.liberar(this.seat, this.id); this.seat = null; } }

  private finRuta(): void {
    const f = this.alLlegar; this.alLlegar = null; this.ruta = [];
    this.estado = 'idle'; this.timer = 0.2;
    if (f) f();
  }

  /** Va a (x, z) y, al llegar, sale de la plaza. */
  salirPor(x: number, z: number, m: Mundo): boolean {
    this.irse = true;
    const ok = this.irA(x, z, m, () => m.retirar(this));
    if (!ok) this.irse = false;
    return ok;
  }
}
