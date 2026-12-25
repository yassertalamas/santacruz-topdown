/**
 * Prueba headless de la máquina de estados de los NPCs: npm run test:npc
 *  1. Ir a un punto, sentarse (con reserva), estar sentado, levantarse y liberar el asiento.
 *  2. Un asiento solo lo ocupa un NPC (el segundo no puede reservarlo).
 *  3. Comprar → recibe un vasito y bebe; conversar y patrullar funcionan.
 *  4. Reacción al jugador: se aparta caminando y da un paso atrás si pasa en patineta.
 * Se usa un mundo simulado (sin edificios): la navegación real se comprueba en el navegador.
 */
import { Mundo, Npc } from '../src/npc/Npc';
import { crearRng, lookAleatorio } from '../src/npc/look';
import { Seat } from '../src/plaza/layout';
import { Cruce } from '../src/traffic/Cruces';

let failed = false;
const fail = (m: string) => { failed = true; console.error('FALLO:', m); };
const rng = crearRng(1);
const seats: Seat[] = [{ id: 0, kind: 'banco', x: 10, z: 10, yaw: 0, y: 0.52, acceso: [10, 11], furniture: 0, ocupadoPor: null }];
let cruceLibre = false;
const mundo: Mundo = {
  world: { move: (x: number, z: number, dx: number, dz: number) => ({ x: x + dx, z: z + dz }), sinVehiculos: <T>(f: () => T) => f(), resolve: (x: number, z: number) => ({ x, z }) } as never,
  navPara: () => ({ ruta: (_ax: number, _az: number, bx: number, bz: number) => [[bx, bz]] }) as never,
  rng,
  npcs: [],
  jugador: { x: 1000, z: 1000, vx: 0, vz: 0, montado: false, velocidad: 0 },
  reservar: (s, id) => { if (s.ocupadoPor !== null && s.ocupadoPor !== id) return false; s.ocupadoPor = id; return true; },
  liberar: (s, id) => { if (s.ocupadoPor === id) s.ocupadoPor = null; },
  pensar: (n) => n.parado(1),
  retirar: (n) => { n.activo = false; },
  cruceLibre: () => cruceLibre,
  cruceReservar: (c) => { c.reservas++; },
  cruceLiberar: (c) => { c.reservas--; },
};
const mk = (id: number, x: number, z: number) => { const n = new Npc(id, 'paseante', lookAleatorio(rng), x, z); (mundo.npcs as Npc[]).push(n); return n; };
const paso = (n: number, dt = 0.05) => { for (let i = 0; i < n; i++) for (const p of mundo.npcs) p.update(dt, mundo); };

const a = mk(1, 0, 0), b = mk(2, 0, 2);
a.parado(100); b.parado(100);
if (!a.sentarse(seats[0], mundo, 5)) fail('a no pudo reservar el asiento libre');
if (b.sentarse(seats[0], mundo, 5)) fail('b reservó un asiento ocupado');
if (seats[0].ocupadoPor !== 1) fail('la reserva no es de a');
paso(400);
if (a.estado !== 'sentado' && a.estado !== 'levantarse') fail(`a debería estar sentado (estado: ${a.estado})`);
const dd = Math.hypot(a.x - 10, a.z - 10);
if (a.estado === 'sentado' && dd > 0.05) fail(`a sentado no está en el asiento (dist ${dd.toFixed(2)})`);
paso(400);
if (seats[0].ocupadoPor !== null) fail('el asiento no se liberó al levantarse');
if (a.seat) fail('a sigue con el asiento asignado');

// comprar → vasito → beber
const c = mk(3, 50, 50); c.parado(100); c.comprar(51, 50, 2); paso(80);
if (!c.taza) fail('c no recibió el vasito');
let maxSorbo = 0; for (let i = 0; i < 600; i++) { paso(1); maxSorbo = Math.max(maxSorbo, c.sorboAlzado); }
if (maxSorbo < 0.9) fail('c no bebió (el vasito no llegó a subir)');

// conversar
const d = mk(4, 80, 80), e = mk(5, 81, 80); d.parado(100); e.parado(100);
d.conversar(e, 2); e.conversar(d, 2); paso(20);
if (!d.gesticula || d.estado !== 'conversar') fail('d no está conversando');
paso(80); if (d.estado === 'conversar') fail('d no terminó de conversar');

// patrullar: recorre sus puntos en bucle
const p = mk(6, 100, 100); p.parado(100);
const pts: [number, number][] = [[110, 100], [110, 110], [100, 110]]; p.patrullar(pts, mundo);
const vistos = new Set<number>();
for (let i = 0; i < 3000; i++) { paso(1); pts.forEach((q, k) => { if (Math.hypot(p.x - q[0], p.z - q[1]) < 1) vistos.add(k); }); }
if (vistos.size < 3) fail(`el gendarme solo visitó ${vistos.size}/3 puntos`);

// reacción al jugador
const f = mk(7, 200, 200); f.parado(100);
const x0 = f.x; mundo.jugador.x = 201; mundo.jugador.z = 200; paso(20);
if (f.x - x0 > -0.3) fail('f no se apartó del jugador que camina cerca');
const g = mk(8, 300, 300); g.parado(100);
Object.assign(mundo.jugador, { x: 296, z: 300, vx: 8, vz: 0, montado: true, velocidad: 8 }); paso(12);
if (Math.hypot(g.x - 300, g.z - 300) < 0.3) fail('g no dio un paso atrás al pasar la patineta');

// pareja de gendarmes: patrullan los mismos puntos y no se separan
const ga = mk(9, 400, 400), gb = mk(10, 401, 400); ga.velFija = gb.velFija = 1; ga.companero = gb; gb.companero = ga; gb.lider = false;
const ptsG: [number, number][] = [[420, 400], [420, 420], [400, 420], [400, 400]];
ga.patrullar(ptsG, mundo, [2, 2, 2, 2]); gb.patrullar(ptsG.map(([x, z]) => [x + 1, z] as [number, number]), mundo, [2, 2, 2, 2]);
let maxSep = 0; for (let i = 0; i < 3000; i++) { paso(1); maxSep = Math.max(maxSep, Math.hypot(ga.x - gb.x, ga.z - gb.z)); }
if (maxSep > 6) fail(`los gendarmes se separaron ${maxSep.toFixed(1)} m`);
if (ga.patN < 4 || gb.patN < 4) fail('la pareja de gendarmes no avanzó en su ruta');

// salir de la plaza: llega al borde y se retira
const h = mk(11, 500, 500); h.parado(100); h.salirPor(510, 500, mundo); paso(300);
if (h.activo) fail('h no salió de la plaza');

// cruce peatonal: espera en el borde mientras viene un vehículo, cruza cuando está libre y libera la reserva
const cr: Cruce = { id: 0, calle: 0, nombre: 'prueba', x: 600, z: 600, tx: 0, tz: 1, ex: 1, ez: 0, semiLargo: 1.6, semiCalzada: 4, espera: [[595.1, 600], [604.9, 600]], s: [0], reservas: 0, ocupado: false };
const k = mk(12, 590, 600); k.parado(100);
let fin = false;
cruceLibre = false;
if (!k.cruzarCalle(cr, 0, mundo, 2, () => { fin = true; })) fail('k no pudo ir a cruzar');
paso(400);
if (k.estado !== 'esperarCruce') fail(`k debería esperar en el borde (estado: ${k.estado})`);
if (Math.abs(k.x - 595.1) > 1) fail(`k no espera en el borde de la calzada (x ${k.x.toFixed(2)})`);
cruceLibre = true; paso(40);
if (k.estado !== 'cruzar' || cr.reservas !== 1) fail(`k debería estar cruzando con el cruce reservado (estado ${k.estado}, reservas ${cr.reservas})`);
paso(400);
if (!fin || cr.reservas !== 0) fail(`k no terminó de cruzar o no liberó el cruce (fin ${fin}, reservas ${cr.reservas})`);
if (k.x < 604.0) fail(`k no llegó al otro lado (x ${k.x.toFixed(2)})`);

console.log(failed ? 'RESULTADO: FALLO' : 'RESULTADO: OK');
process.exit(failed ? 1 : 0);
