import { Producto } from '../config/vendedores';
import * as THREE from 'three';
import { CollisionWorld } from '../physics/CollisionWorld';
import { MapData } from '../map/MapData';
import { Surface } from '../vehicles/Surface';
import { PLAZA } from '../config/plaza';
import { Seat, SeatKind } from '../plaza/layout';
import { crearRng, lookAleatorio, lookGendarme, lookLustrabotas, lookVendedor, NpcLook, Rng } from './look';
import { JugadorInfo, Mundo, Npc, TipoNpc } from './Npc';
import { Navigation, RADIO_NAV } from './Navigation';
import { NpcRenderer } from './NpcRenderer';
import { Carritos } from './Carritos';
import { DebugNpc } from './DebugNpc';
import { Cruce } from '../traffic/Cruces';
import { TRAFICO } from '../config/trafico';

type Punto = [number, number];

/**
 * Gestiona los NPCs de la plaza: crea, actualiza y dibuja a todos, reparte los asientos (una reserva por asiento),
 * mantiene la navegación y define quién hace qué: lustrabotas, vendedores de café con carrito, gente (sentada, ajedrez,
 * paseando, comprando café, entrando y saliendo por los bordes) y gendarmes patrullando en pareja.
 */
export class NpcManager implements Mundo {
  readonly npcs: Npc[] = [];
  /** Ocupación de la plaza: 1 de día; de noche baja (`AMBIENTE.vida.gente.noche`). */
  nivelGente = 1;
  /** ¿Están cerrados los puestos (cafeteros y lustrabotas)? */
  cerrado = false;
  private horarioT = 0;
  readonly nav: Navigation;
  /** Navegación con más holgura, para los vendedores que empujan un carrito. */
  readonly navAncha: Navigation;
  readonly render: NpcRenderer;
  readonly carritos: Carritos;
  readonly rng: Rng = crearRng(777);
  readonly jugador: JugadorInfo = { x: 0, z: 0, vx: 0, vz: 0, montado: false, velocidad: 0 };
  /** Bordes de la plaza por donde entra y sale la gente. */
  readonly salidas: Punto[] = [];
  /** Rutas de patrulla de cada pareja de gendarmes (para depurar). */
  readonly rutasGendarmes: Punto[][] = [];
  private px = 0; private pz = 0; private primero = true;
  private pendientes = 0; private reposT = 0;
  private frame = 0;
  /** Milisegundos que tarda la lógica y la pose de los NPCs por frame (media móvil), para F1. */
  msFrame = 0;
  readonly debug: DebugNpc;
  /** Cruces peatonales de las calles con tráfico y el tráfico que los controla (los pone el juego). */
  cruces: Cruce[] = [];
  trafico: { cruceLibre(c: Cruce): boolean; calzada(x: number, z: number): { x: number; z: number; nx: number; nz: number } | null } | null = null;
  private despejeT = 0;
  /** NPCs actualizados este frame (el resto espera por el LOD). */
  actualizados = 0;

  constructor(private readonly map: MapData, readonly world: CollisionWorld, surface: Surface, readonly seats: Seat[], scene: THREE.Scene, capacidad = 96) {
    this.nav = new Navigation(map, world, surface);
    this.navAncha = new Navigation(map, world, surface, RADIO_NAV * 2.1);
    this.render = new NpcRenderer(capacidad);
    this.carritos = new Carritos(8);
    scene.add(this.render.mesh, this.carritos.grupo);
    this.calcularSalidas();
    this.debug = new DebugNpc(this);
  }

  cruceLibre(c: Cruce): boolean { return this.trafico ? this.trafico.cruceLibre(c) : true; }
  cruceReservar(c: Cruce): void { c.reservas++; }
  cruceLiberar(c: Cruce): void { c.reservas = Math.max(0, c.reservas - 1); }

  navPara(n: Npc): Navigation { return n.ancho ? this.navAncha : this.nav; }

  private crear(tipo: TipoNpc, look: NpcLook, x: number, z: number, yaw = 0): Npc | null {
    if (this.npcs.length >= this.render.max) return null;
    const n = new Npc(this.npcs.length, tipo, look, x, z, yaw);
    this.npcs.push(n);
    this.render.asignar(n, this.npcs.length - 1);
    n.parado(0.3 + this.rng() * 2);
    return n;
  }

  // ── reparto inicial ──
  poblar(): void {
    const P = PLAZA.npc, usados: Punto[] = [];
    const sitio = (nav: Navigation): Punto => {
      for (let i = 0; i < 40; i++) {
        const p = nav.puntoCamino(this.rng);
        if (usados.every((u) => Math.hypot(u[0] - p[0], u[1] - p[1]) > 5)) { usados.push(p); return p; }
      }
      return nav.puntoCamino(this.rng);
    };
    // lustrabotas: sentado en el banquito del primer asiento de lustrar
    for (let i = 0; i < P.lustrabotas; i++) {
      const seat = this.seats.filter((s) => s.kind === 'lustrador')[i];
      if (!seat) break;
      const n = this.crear('lustrabotas', lookLustrabotas(this.rng), seat.x, seat.z, seat.yaw);
      if (n) n.sentarInstantaneo(seat, this, Infinity);
    }
    // vendedores con carrito: café, somó y raspadillos
    const vendedores: [Producto, number][] = [['café', P.vendedores], ['somó', P.somoseros], ['raspadillo', P.raspadilleros]];
    for (const [producto, cantidad] of vendedores) {
      for (let i = 0; i < cantidad; i++) {
        const [x, z] = sitio(this.navAncha);
        const n = this.crear('vendedor', lookVendedor(this.rng, producto), x, z, this.rng() * 6.28);
        if (n) { n.producto = producto; n.ancho = true; n.empujaCarrito = true; n.parado(1 + this.rng() * 4); }
      }
    }
    // gendarmes en pareja, cada una con su ruta
    this.crearGendarmes();
    // gente: primero los jugadores de ajedrez, luego parejas y solos
    let gente = 0;
    const mesas = [...new Set(this.seats.filter((s) => s.kind === 'ajedrez').map((s) => s.furniture))];
    for (const f of mesas.slice(0, P.ajedrezIniciales)) {
      for (const seat of this.seats.filter((s) => s.kind === 'ajedrez' && s.furniture === f)) {
        const n = this.crear('paseante', lookAleatorio(this.rng, { mujer: false, anciano: this.rng() < 0.5 }), seat.x, seat.z, seat.yaw);
        if (n && n.sentarInstantaneo(seat, this, 60 + this.rng() * 160)) { n.vida = this.vidaAleatoria(); gente++; }
      }
    }
    const resto = P.gente - gente;
    for (let i = 0; i < resto; i++) {
      const [x, z] = sitio(this.nav);
      const n = this.crear('paseante', lookAleatorio(this.rng), x, z, this.rng() * 6.28);
      if (!n) break;
      n.vida = this.rng() * this.vidaAleatoria();
      // las primeras 2·parejas personas libres se emparejan de dos en dos
      if (i < P.parejasDeGente * 2 && i % 2 === 1) this.emparejar(this.npcs[this.npcs.length - 2], n);
    }
    this.debug.crearRutas();
  }

  private vidaAleatoria(): number { const v = PLAZA.npc.vida; return v.min + this.rng() * (v.max - v.min); }
  private emparejar(a: Npc, b: Npc): void { a.companero = b; b.companero = a; a.lider = true; b.lider = false; if (!this.world.collides(a.x + 0.8, a.z, 0.3)) { b.x = a.x + 0.8; b.z = a.z; } }

  private crearGendarmes(): void {
    const P = PLAZA.npc, [mx, mz] = PLAZA.monumento, pl = this.map.plaza;
    const snap = (x: number, z: number): Punto => this.nav.puntoTransitable(x, z) ?? [x, z];
    const rutas: Punto[][] = [
      // 1: vuelta alrededor del pavimento central
      Array.from({ length: 8 }, (_, k) => snap(mx + Math.cos((k / 8) * Math.PI * 2) * 25, mz + Math.sin((k / 8) * Math.PI * 2) * 25)),
      // 2: perímetro de la plaza (esquinas y puntos medios, algo adentro)
      [[pl.minX + 6, pl.minY + 6], [(pl.minX + pl.maxX) / 2, pl.minY + 5], [pl.maxX - 6, pl.minY + 6], [pl.maxX - 5, (pl.minY + pl.maxY) / 2],
        [pl.maxX - 6, pl.maxY - 6], [(pl.minX + pl.maxX) / 2, pl.maxY - 8], [pl.minX + 6, pl.maxY - 6], [pl.minX + 5, (pl.minY + pl.maxY) / 2]].map(([x, z]) => snap(x, z)),
    ];
    for (let r = 0; r < P.gendarmesParejas; r++) {
      const ruta = rutas[r % rutas.length];
      this.rutasGendarmes.push(ruta);
      const inicio = (r * 3) % ruta.length;
      const orden = ruta.map((_, k) => ruta[(k + inicio) % ruta.length]);
      const paradas = orden.map(() => 2.5 + this.rng() * 3);
      const lat = P.gendarmeLateral;
      const lado = orden.map((p, k) => { const q = orden[(k + 1) % orden.length], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1; return snap(p[0] - (dz / l) * lat, p[1] + (dx / l) * lat); });
      const a = this.crear('gendarme', lookGendarme(this.rng), orden[0][0], orden[0][1], 0);
      const b = this.crear('gendarme', lookGendarme(this.rng), lado[0][0], lado[0][1], 0);
      if (!a || !b) continue;
      a.velFija = b.velFija = 1.0; a.companero = b; b.companero = a; b.lider = false;
      a.patrullar(orden, this, paradas); b.patrullar(lado, this, paradas);
    }
  }

  private calcularSalidas(): void {
    const pts = this.map.plaza.pts;
    const cand: Punto[] = [];
    for (let i = 0; i < pts.length; i += 2) {
      const j = (i + 2) % pts.length, ax = pts[i], az = pts[i + 1], bx = pts[j], bz = pts[j + 1], n = Math.max(1, Math.floor(Math.hypot(bx - ax, bz - az) / 14));
      for (let k = 0; k < n; k++) cand.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
    }
    for (const [x, z] of cand) {
      const p = this.nav.puntoTransitable(x, z);
      if (!p || this.nav.costeEn(p[0], p[1]) >= 5 || this.salidas.some((s) => Math.hypot(s[0] - p[0], s[1] - p[1]) < 14)) continue;
      this.salidas.push(p);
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

  // ── comportamientos ──
  pensar(n: Npc): void {
    // fuera de horario, cafeteros y lustrabotas se retiran (salvo que estén atendiendo a alguien)
    if (this.cerrado && (n.tipo === 'vendedor' || n.tipo === 'lustrabotas') && !n.irse && !n.cliente && this.irseDeLaPlaza(n)) return;
    switch (n.tipo) {
      case 'lustrabotas': n.parado(5); break;
      case 'vendedor': this.pensarVendedor(n); break;
      case 'gendarme': if (n.patrulla) n.reanudarPatrulla(this); else n.parado(3); break;
      default: if (!n.lider && n.companero?.activo) this.seguirLider(n); else this.pensarPaseante(n);
    }
  }

  /** Crea una persona que no piensa sola: la anima `animador` cada frame (la gente de la feria). */
  crearAnimada(look: NpcLook, x: number, z: number, yaw: number, animador: (dt: number) => void): Npc | null {
    const n = this.crear('paseante', look, x, z, yaw);
    if (!n) return null;
    n.vida = Infinity; n.animador = animador; n.nota = 'gente de la feria';
    return n;
  }

  /** Crea al conductor de un vehículo que el jugador va a tomar: sentado dentro, quieto hasta que `soltarConductor` lo deja ir. */
  crearConductor(x: number, z: number, yaw: number, look: NpcLook = lookAleatorio(this.rng, { anciano: false })): Npc | null {
    const n = this.crear('paseante', look, x, z, yaw);
    if (!n) return null;
    n.vida = Infinity; n.parado(600); n.nota = 'conductor (animación)';
    return n;
  }

  /** El conductor ya está en la calle: pasa a ser un peatón más y se aleja de la plaza. */
  soltarConductor(n: Npc): void {
    n.seat = null; n.sit = 0; n.gesticula = false;
    n.vida = 0; n.parado(0.2); n.nota = 'se aleja del vehículo';
  }

  /** Punto transitable (para peatones) más cercano a (x, z), si lo hay. */
  puntoPeaton(x: number, z: number): [number, number] | null { return this.nav.puntoTransitable(x, z); }

  private pensarVendedor(v: Npc): void {
    const V = PLAZA.npc.venta;
    if (v.cliente) { v.parado(2); return; }
    v.vendiendo = false;
    for (let i = 0; i < 6; i++) {
      const [x, z] = this.navAncha.puntoCamino(this.rng);
      if (Math.hypot(x - v.x, z - v.z) < V.saltoMin) continue;
      if (v.irA(x, z, this, () => { v.vendiendo = true; v.nota = 'vendiendo'; v.parado(V.paradaMin + this.rng() * (V.paradaMax - V.paradaMin)); })) { v.nota = 'recorriendo con el carrito'; return; }
    }
    v.parado(3);
  }

  private pensarPaseante(n: Npc): void {
    const P = PLAZA.npc.paseante;
    if (n.vida <= 0 && !n.irse && this.irseDeLaPlaza(n)) return;
    const acciones: [number, () => boolean][] = [
      [P.pasear, () => this.pasear(n)],
      [P.sentarse * (n.taza ? 2.5 : 1), () => this.sentarEnBanco(n)],
      [n.taza ? 0 : P.cafe, () => this.comprarCafe(n)],
      [P.ajedrez, () => this.jugarAjedrez(n)],
      [P.espectar, () => this.espectar(n)],
      [P.lustrar, () => this.lustrarse(n)],
      [P.gesticular, () => { n.gesticular(3 + this.rng() * 4); return true; }],
      [P.cruzar, () => this.cruzarCalle(n, false)],
    ];
    // se elige una actividad según los pesos; si no se puede, se prueban las demás (de más a menos probable)
    let r = this.rng() * acciones.reduce((t, a) => t + a[0], 0);
    const elegida = acciones.find((a) => (r -= a[0]) <= 0) ?? acciones[0];
    for (const [, f] of [elegida, ...acciones.filter((a) => a !== elegida).sort((a, b) => b[0] - a[0])]) if (f()) return;
    n.gesticular(3);
  }

  private pasear(n: Npc): boolean {
    const [x, z] = this.nav.puntoCamino(this.rng);
    if (n.irA(x, z, this)) { n.nota = 'paseando'; return true; }
    return false;
  }

  private sentarEnBanco(n: Npc): boolean {
    const P = PLAZA.npc.paseante, seat = this.asientoCercano('banco', n.x, n.z, 70);
    if (!seat || !n.sentarse(seat, this, P.sentadoMin + this.rng() * (P.sentadoMax - P.sentadoMin))) return false;
    // si hay alguien más en el banco, conversan; si no, a veces bebe café
    const vecino = this.npcs.find((o) => o !== n && o.activo && o.seat && o.seat.kind === 'banco' && o.seat.furniture === seat.furniture);
    if (vecino) { n.socio = vecino; vecino.socio = n; }
    return true;
  }

  private comprarCafe(n: Npc): boolean {
    const v = this.npcs.filter((o) => o.tipo === 'vendedor' && o.vendiendo && !o.cliente).sort((a, b) => Math.hypot(a.x - n.x, a.z - n.z) - Math.hypot(b.x - n.x, b.z - n.z))[0];
    if (!v) return false;
    v.cliente = n; v.clienteT = 0;
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
    const ok = n.irA(v.x + fx * 2.0, v.z + fz * 2.0, this, () => n.comprar(v.x + fx * 0.95, v.z + fz * 0.95, 3.5));
    if (!ok) { v.cliente = null; return false; }
    n.nota = 'yendo a comprar café';
    return true;
  }

  private jugarAjedrez(n: Npc): boolean {
    const seat = this.asientoCercano('ajedrez', n.x, n.z, 90);
    return !!seat && n.sentarse(seat, this, 60 + this.rng() * 90);
  }

  /** Se queda de pie junto a una mesa donde se juega, mirando el tablero. */
  private espectar(n: Npc): boolean {
    const mesas = [...new Set(this.seats.filter((s) => s.kind === 'ajedrez').map((s) => s.furniture))];
    for (const f of mesas.sort(() => this.rng() - 0.5)) {
      const ss = this.seats.filter((s) => s.kind === 'ajedrez' && s.furniture === f);
      if (ss.length !== 2 || ss.some((s) => s.ocupadoPor === null || this.npcs[s.ocupadoPor]?.estado !== 'sentado')) continue;
      const cx = (ss[0].x + ss[1].x) / 2, cz = (ss[0].z + ss[1].z) / 2, dx = ss[1].x - ss[0].x, dz = ss[1].z - ss[0].z, l = Math.hypot(dx, dz) || 1;
      const lado = this.rng() < 0.5 ? -1 : 1, px = cx + (-dz / l) * 1.7 * lado, pz = cz + (dx / l) * 1.7 * lado;
      if (n.irA(px, pz, this, () => n.mirar(cx, cz, 10 + this.rng() * 15))) { n.nota = 'viendo ajedrez'; return true; }
    }
    return false;
  }

  private lustrarse(n: Npc): boolean {
    const lb = this.npcs.find((o) => o.tipo === 'lustrabotas' && o.seat?.kind === 'lustrador' && o.estado === 'sentado');
    if (!lb || !lb.seat) return false;
    const sillon = this.seats.find((s) => s.kind === 'lustrar' && s.furniture === lb.seat!.furniture && s.ocupadoPor === null);
    return !!sillon && n.sentarse(sillon, this, 25 + this.rng() * 15);
  }

  /** El compañero (segundo de la pareja) hace lo mismo que su líder, a su lado. */
  private seguirLider(n: Npc): void {
    const L = n.companero!;
    if (L.irse && !n.irse) {
      const s = this.salidaCercana(L.x, L.z);
      if (s && n.salirPor(s[0], s[1], this)) return;
    }
    if ((L.estado === 'sentado' || L.estado === 'sentarse') && L.seat && !n.seat) {
      const otro = this.seats.find((s) => s.kind === L.seat!.kind && s.furniture === L.seat!.furniture && s.ocupadoPor === null);
      if (otro && n.sentarse(otro, this, Math.max(10, L.timer) + this.rng() * 5)) { n.socio = L; L.socio = n; return; }
    }
    if (L.cruce) { // su compañero espera o cruza una calle: lo espera en la plaza, lejos de la calzada
      const c = L.cruce, o = ((n.id % 3) - 1) * 1.2, px = c.espera[0][0] - c.ex * 3.5 + c.tx * o, pz = c.espera[0][1] - c.ez * 3.5 + c.tz * o;
      if (Math.hypot(px - n.x, pz - n.z) > 1.5 && n.irA(px, pz, this)) { n.nota = 'esperando a su compañero'; return; }
      n.parado(2 + this.rng() * 2); return;
    }
    if (L.estado === 'caminar' && L.ruta.length) {
      const f = L.ruta[L.ruta.length - 1], k = this.rng() < 0.5 ? -0.9 : 0.9;
      if (n.irA(f[0] + k, f[1] + k * 0.5, this)) { n.nota = 'acompañando'; return; }
    }
    if (Math.hypot(L.x - n.x, L.z - n.z) > 3 && n.irA(L.x + 0.9, L.z, this)) return;
    if (L.estado === 'idle' || L.estado === 'conversar') { n.conversar(L, 3 + this.rng() * 3); return; }
    n.parado(1 + this.rng());
  }

  private salidaCercana(x: number, z: number): Punto | null {
    return [...this.salidas].sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z))[Math.floor(this.rng() * Math.min(3, this.salidas.length))] ?? null;
  }

  /** Cruce más cercano (con algo de azar) al punto dado, por el lado de la plaza. */
  private cruceCercano(x: number, z: number): Cruce | null {
    const c = [...this.cruces].sort((a, b) => Math.hypot(a.espera[0][0] - x, a.espera[0][1] - z) - Math.hypot(b.espera[0][0] - x, b.espera[0][1] - z));
    return c[Math.floor(this.rng() * Math.min(2, c.length))] ?? null;
  }

  /** Cruza la calle por un cruce peatonal: o sale de la plaza por el otro lado, o va y vuelve. */
  private cruzarCalle(n: Npc, salir: boolean): boolean {
    const c = this.cruceCercano(n.x, n.z);
    if (!c || this.npcs.filter((o) => o.activo && o.cruce === c && o.estado === 'esperarCruce').length >= 3) return false; // no más de 3 esperando por cruce
    const extra = PLAZA.npc.cruces.extra;
    if (salir) {
      if (!n.cruzarCalle(c, 0, this, extra, () => this.retirar(n))) return false;
      n.irse = true; return true;
    }
    return n.cruzarCalle(c, 0, this, 0.8, () => n.despues(2 + this.rng() * 4, () => { if (!n.cruzarCalle(c, 1, this, 0, null, true)) this.pensar(n); }));
  }

  private irseDeLaPlaza(n: Npc): boolean {
    if (this.cruces.length && this.rng() < PLAZA.npc.cruces.salir && this.cruzarCalle(n, true)) return true;
    const s = this.salidaCercana(n.x, n.z);
    if (!s) return false;
    if (n.salirPor(s[0], s[1], this)) { n.nota = 'saliendo de la plaza'; return true; }
    return false;
  }

  /** Un NPC llegó al borde y sale: deja de existir en la plaza (su objeto se reutiliza para quien entre). */
  retirar(n: Npc): void {
    if (n.seat) this.liberar(n.seat, n.id);
    n.seat = null; n.activo = false; n.irse = false;
    if (n.companero) { n.companero.companero = null; n.companero.lider = true; n.companero = null; }
    this.render.quitar(n);
    if (n.tipo === 'paseante') this.pendientes++; // los puestos vuelven solos a su hora
  }

  private reponer(): void {
    const V = PLAZA.npc.reposicion;
    if (this.contarPaseantes() >= this.objetivoGente()) { this.reposT = V.min + this.rng() * (V.max - V.min); return; }
    const libres = this.npcs.filter((n) => !n.activo && n.tipo === 'paseante');
    if (!libres.length || !this.salidas.length) return;
    const lejos = this.salidas.filter((s) => Math.hypot(s[0] - this.jugador.x, s[1] - this.jugador.z) > 28);
    if (!lejos.length) return;
    const nuevos: Npc[] = [];
    const cuantos = this.pendientes >= 2 && this.rng() < 0.4 ? 2 : 1;
    if (this.cruces.length && this.rng() < PLAZA.npc.cruces.entrar) {
      // entra cruzando la calle por un cruce peatonal, desde el lado opuesto a la plaza
      const c = this.cruces[Math.floor(this.rng() * this.cruces.length)], b = c.espera[1];
      if (Math.hypot(b[0] - this.jugador.x, b[1] - this.jugador.z) > 25 && !this.world.collides(b[0], b[1], 0.4)) {
        const n = libres[0];
        n.reiniciar(lookAleatorio(this.rng), b[0], b[1], 0);
        this.render.asignar(n, n.slot); this.render.commitColores();
        n.vida = this.vidaAleatoria(); this.pendientes--;
        n.cruzarCalle(c, 1, this, 0.8, null, true);
        this.reposT = V.min + this.rng() * (V.max - V.min);
        return;
      }
    }
    for (let i = 0; i < cuantos && i < libres.length; i++) {
      const e = lejos[Math.floor(this.rng() * lejos.length)], n = libres[i];
      n.reiniciar(lookAleatorio(this.rng), e[0], e[1], this.rng() * 6.28);
      if (i === 1 && !this.world.collides(e[0] + 0.7, e[1], 0.3)) n.x = e[0] + 0.7;
      this.render.asignar(n, n.slot); this.render.commitColores();
      n.vida = this.vidaAleatoria(); n.parado(0.1 + this.rng());
      nuevos.push(n); this.pendientes--;
    }
    if (nuevos.length === 2) this.emparejar(nuevos[0], nuevos[1]);
    this.reposT = V.min + this.rng() * (V.max - V.min);
  }

  private objetivoGente(): number { return Math.round(PLAZA.npc.gente * this.nivelGente); }
  private contarPaseantes(): number { let c = 0; for (const n of this.npcs) if (n.tipo === 'paseante' && n.activo && !n.irse) c++; return c; }

  /** Ajusta la plaza a la hora: si sobra gente se va; los puestos cierran y abren. */
  private ajustarHorario(): void {
    const activos = this.npcs.filter((n) => n.tipo === 'paseante' && n.activo && !n.irse && !n.animador);
    let exceso = activos.length - this.objetivoGente();
    // los que se van se eligen al azar; se marcan para salir en su próxima decisión
    for (let i = activos.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [activos[i], activos[j]] = [activos[j], activos[i]]; }
    for (const n of activos) { if (exceso <= 0) break; if (n.vida > 0) { n.vida = 0; exceso--; } }
    for (const n of this.npcs) {
      if (n.tipo !== 'vendedor' && n.tipo !== 'lustrabotas') continue;
      if (this.cerrado && n.activo && !n.irse && !n.cliente) {
        if (n.estado === 'sentado') n.levantarse(); else if (n.estado === 'idle') n.timer = 0;
      } else if (!this.cerrado && !n.activo) this.reabrir(n);
    }
  }

  /** Un puesto vuelve a su hora: el lustrabotas a su banquito, el cafetero entra por un borde de la plaza. */
  private reabrir(n: Npc): void {
    if (n.tipo === 'lustrabotas') {
      const seat = this.seats.find((s) => s.kind === 'lustrador' && s.ocupadoPor === null);
      if (!seat || Math.hypot(seat.x - this.jugador.x, seat.z - this.jugador.z) < 6) return;
      n.reiniciar(lookLustrabotas(this.rng), seat.x, seat.z, seat.yaw);
      this.render.asignar(n, n.slot); this.render.commitColores();
      n.sentarInstantaneo(seat, this, Infinity);
      return;
    }
    const lejos = this.salidas.filter((s) => Math.hypot(s[0] - this.jugador.x, s[1] - this.jugador.z) > 28);
    if (!lejos.length) return;
    const e = lejos[Math.floor(this.rng() * lejos.length)];
    n.reiniciar(lookVendedor(this.rng), e[0], e[1], this.rng() * 6.28);
    n.ancho = true; n.empujaCarrito = true;
    this.render.asignar(n, n.slot); this.render.commitColores();
    n.parado(1);
  }

  /** Quien se queda parado sobre la calzada de una calle con tráfico (empujado, esperando) vuelve a la acera/plaza. */
  private despejarCalzada(dt: number): void {
    this.despejeT -= dt;
    if (this.despejeT > 0 || !this.trafico) return;
    this.despejeT = 0.6;
    for (const n of this.npcs) {
      if (!n.activo || (n.estado !== 'idle' && n.estado !== 'conversar')) continue;
      const r = this.trafico.calzada(n.x, n.z);
      if (!r) continue;
      // hacia la acera que le queda más cerca, así no tiene que atravesar el otro carril
      const lado = (n.x - r.x) * r.nx + (n.z - r.z) * r.nz < 0 ? -1 : 1, d = lado * (TRAFICO.cruce.semiCalzada + 1.6);
      const q = this.nav.puntoTransitable(r.x + r.nx * d, r.z + r.nz * d);
      if (q && n.irA(q[0], q[1], this)) n.nota = 'saliendo de la calzada';
    }
  }

  /** Vendedores atendiendo y lustrabotas trabajando: coordina a las dos partes cada frame. */
  private coordinar(dt: number): void {
    const V = PLAZA.npc.venta;
    for (const v of this.npcs) {
      if (!v.activo) continue;
      if (v.tipo === 'vendedor' && v.cliente) {
        const c = v.cliente;
        v.clienteT += dt;
        v.gesticula = c.estado === 'comprar'; // sirve el café mientras el cliente espera
        if (c.taza || !c.activo || v.clienteT > V.esperaCliente) { v.cliente = null; v.gesticula = false; }
      } else if (v.tipo === 'lustrabotas' && v.seat) {
        v.lustrando = this.npcs.some((c) => c.activo && c.estado === 'sentado' && c.seat?.kind === 'lustrar' && c.seat.furniture === v.seat!.furniture);
      }
    }
  }

  update(dt: number, jug: { x: number; z: number; montado: boolean }): void {
    dt = Math.min(dt, 0.1);
    const J = this.jugador;
    if (this.primero) { this.px = jug.x; this.pz = jug.z; this.primero = false; }
    J.vx = (jug.x - this.px) / Math.max(dt, 1e-3); J.vz = (jug.z - this.pz) / Math.max(dt, 1e-3);
    J.x = jug.x; J.z = jug.z; J.montado = jug.montado; J.velocidad = Math.hypot(J.vx, J.vz);
    this.px = jug.x; this.pz = jug.z;
    this.horarioT -= dt;
    if (this.horarioT <= 0) { this.horarioT = 2; this.ajustarHorario(); }
    this.coordinar(dt);
    this.despejarCalzada(dt);
    if (this.pendientes > 0) { this.reposT -= dt; if (this.reposT <= 0) this.reponer(); }
    // LOD de lógica: cerca del jugador cada frame; más lejos cada 2 o 4 frames con el dt acumulado
    const t0 = performance.now(), L = PLAZA.npc.lod;
    this.frame++; this.actualizados = 0;
    for (const n of this.npcs) {
      if (!n.activo) continue;
      if (n.lanzado) { n.volar(dt, this); this.render.escribir(n); this.actualizados++; continue; } // lanzado por un vehículo
      if (n.animador) { n.animador(dt); this.render.escribir(n); this.actualizados++; continue; } // gente de la feria: la anima `Feria`
      const d = Math.hypot(n.x - J.x, n.z - J.z), paso = d < L.cerca ? 1 : d < L.media ? L.pasoMedio : L.pasoLejos;
      n.dtAcum += dt;
      if (paso > 1 && (this.frame + n.id) % paso !== 0) continue;
      n.update(Math.min(n.dtAcum, 0.25), this); n.dtAcum = 0;
      this.render.escribir(n); this.actualizados++;
    }
    this.render.terminar();
    this.carritos.actualizar(this.npcs.filter((n) => n.tipo === 'vendedor'));
    this.msFrame += (performance.now() - t0 - this.msFrame) * 0.05;
    this.debug.actualizar(dt);
  }

  /** Resumen para F1: NPCs por tipo y estado, rendimiento, asientos libres/ocupados y el NPC al que se apunta. */
  debugText(camera: THREE.Camera): string {
    const porTipo: Record<string, number> = {}, porEstado: Record<string, number> = {};
    for (const n of this.npcs) { if (!n.activo) continue; porTipo[n.tipo] = (porTipo[n.tipo] ?? 0) + 1; porEstado[n.estado] = (porEstado[n.estado] ?? 0) + 1; }
    const kinds: SeatKind[] = ['banco', 'lustrar', 'lustrador', 'ajedrez'];
    const asientos = kinds.map((k) => { const t = this.seats.filter((s) => s.kind === k); return `${k} ${t.filter((s) => s.ocupadoPor === null).length}/${t.length}`; }).join(' · ');
    const ap = this.debug.apuntado(camera);
    return `NPCs ${this.npcs.filter((n) => n.activo).length}: ` + Object.entries(porTipo).map(([k, v]) => `${k} ${v}`).join(' · ') +
      `\n  ` + Object.entries(porEstado).map(([k, v]) => `${k} ${v}`).join(' · ') +
      `\n  cruces: esperando ${this.npcs.filter((n) => n.activo && n.estado === 'esperarCruce').length} · cruzando ${this.npcs.filter((n) => n.activo && n.estado === 'cruzar').length}` +
      `\n  lógica ${this.msFrame.toFixed(2)} ms/frame (${this.actualizados} de ${this.npcs.filter((n) => n.activo).length} actualizados) · reponer ${this.pendientes}` +
      `\nasientos libres/total: ${asientos}` +
      (ap ? `\napuntando: ${ap}` : '');
  }
}
