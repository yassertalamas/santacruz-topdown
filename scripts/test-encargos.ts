/**
 * Prueba headless de los encargos: npm run test:encargos
 * Oferta, aceptar, cliente que espera sentado, entregar, y casos en que el encargo se cancela.
 */
import { MISIONES } from '../src/config/misiones';
import { cargar, guardar } from '../src/game/guardado';
import { Encargos } from '../src/misiones/Encargos';
import { Npc } from '../src/npc/Npc';
import { crearRng, lookAleatorio, lookVendedor } from '../src/npc/look';
import { Seat } from '../src/plaza/layout';

let failed = false;
const ok = (c: boolean, m: string) => { if (!c) { failed = true; console.error('FALLO:', m); } };

const rng = crearRng(7);
const vendedor = new Npc(1, 'vendedor', lookVendedor(rng), 0, 0);
const sentado = (id: number, x: number) => {
  const n = new Npc(id, 'paseante', lookAleatorio(rng), x, 0);
  n.estado = 'sentado'; n.timer = 20; n.seat = { id, kind: 'banco' } as Seat;
  return n;
};
const cerca = sentado(2, MISIONES.distanciaMin - 5), lejos = sentado(3, MISIONES.distanciaMin + 5);
const e = new Encargos(() => [vendedor, cerca, lejos], rng);
const correr = (s: number) => { for (let t = 0; t < s; t += 1 / 60) e.update(1 / 60); };

ok(!e.aceptar() && e.entregar() === 0, 'acepta o entrega sin encargo');
correr(MISIONES.primero + 0.1);
ok(e.estado === 'oferta' && e.vendedor === vendedor, `no hay oferta: ${e.estado}`);
ok(e.objetivo?.entrega === false && e.texto(0, 0).startsWith('Un cafetero'), 'objetivo de la oferta');
ok(e.aceptar() && e.cliente === lejos, 'el cliente debe ser el sentado lejano');
ok(e.objetivo?.entrega === true && e.objetivo.x === lejos.x, 'objetivo de la entrega');
ok(lejos.timer === Infinity, 'el cliente no espera en su asiento');
ok(e.propina === MISIONES.propinaMax, 'propina completa al salir');
ok(e.entregar() === MISIONES.pago + MISIONES.propinaMax && lejos.taza && Number.isFinite(lejos.timer) && e.entregados === 1, 'entrega incompleta');
correr(MISIONES.pausa - 1);
ok((e.estado as string) === 'espera', 'no respeta la pausa');

lejos.taza = false;
correr(2);
ok((e.estado as string) === 'oferta', 'no vuelve a ofrecer');
vendedor.activo = false; correr(0.1);
ok((e.estado as string) === 'espera', 'la oferta sigue sin vendedor');
vendedor.activo = true; correr(2);
e.aceptar(); correr(e.caliente / 2);
ok(e.propina === 2 && e.texto(0, 0).includes('propina Bs 2'), `propina a medias: ${e.propina}`);
correr(100);
ok((e.estado as string) === 'llevando' && e.propina === 0 && e.texto(0, 0).includes('se enfrió'), 'al enfriarse se sigue pudiendo entregar, sin propina');
ok(e.entregar() === MISIONES.pago, 'sin propina se paga lo fijo');
lejos.taza = false; lejos.timer = 20; correr(MISIONES.pausa + 1);
e.aceptar(); lejos.activo = false; correr(0.1);
ok((e.estado as string) === 'espera', 'sigue llevando sin cliente');
correr(MISIONES.pausa + 3);
ok((e.estado as string) === 'espera', 'ofrece sin clientes posibles');

// partida guardada
let dato: string | null = null;
const almacen = { getItem: () => dato, setItem: (_k: string, v: string) => { dato = v; } };
ok(cargar(almacen) === null, 'carga sin partida');
guardar({ dinero: 27, hora: 18.5 }, almacen);
ok(cargar(almacen)?.dinero === 27 && cargar(almacen)?.hora === 18.5, 'no recupera la partida');
for (const malo of ['{', 'null', '{"dinero":-1,"hora":3}', '{"dinero":5,"hora":99}', '{"dinero":"9","hora":3}']) { dato = malo; ok(cargar(almacen) === null, `acepta ${malo}`); }

console.log(failed ? 'RESULTADO: FALLA' : 'RESULTADO: OK');
process.exit(failed ? 1 : 0);
