/**
 * Prueba headless de las interacciones del jugador sobre la plaza real: npm run test:interacciones
 *  1. Desde el acceso de cada banco se puede sentar, el asiento queda reservado y al levantarse queda libre y fuera de sólidos.
 *  3. Café: se cobra, el vaso se bebe y se termina; sin dinero no se vende.
 *  2. Un asiento ocupado no se ofrece; caminar también levanta; un vehículo al alcance tiene prioridad.
 */
import { readFileSync } from 'node:fs';
import { ID_JUGADOR } from '../src/config/interaccion';
import { Interacciones } from '../src/interaccion/Interacciones';
import { createLandmarks } from '../src/landmarks';
import { MapData } from '../src/map/MapData';
import { Npc } from '../src/npc/Npc';
import { crearRng, lookVendedor } from '../src/npc/look';
import { CollisionWorld, solidsFromBuildings } from '../src/physics/CollisionWorld';
import { CambaModel } from '../src/player/CambaModel';
import { PLAYER_RADIUS, PlayerController } from '../src/player/PlayerController';
import { VehicleManager } from '../src/vehicles/VehicleManager';

// DOM mínimo: los edificios y el piso de la plaza crean texturas en un canvas
const nada: unknown = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : nada), apply: () => nada, set: () => true });
const elemento = () => ({ width: 0, height: 0, style: {}, getContext: () => nada, addEventListener() {}, removeEventListener() {}, set src(_v: string) {} });
(globalThis as Record<string, unknown>).document = { createElement: elemento, createElementNS: elemento };

const map = new MapData(JSON.parse(readFileSync('public/data/centro.geojson', 'utf8')), 1);
const lm = createLandmarks(map);
const world = new CollisionWorld([...solidsFromBuildings(map.buildings, () => 8), ...lm.solids], map.width, map.height);

let failed = false;
const fail = (m: string) => { failed = true; console.error('FALLO:', m); };

const player = { x: 0, z: 0, heading: 0, speed: 0, externalControl: false, eReserved: false, keys: new Set<string>(), model: new CambaModel() };
const vendedores: Npc[] = [];
const veh = { state: 'foot', nearby: null as object | null, enabled: true, get hayCerca() { return this.nearby !== null; } };
const it = new Interacciones(player as unknown as PlayerController, () => veh as unknown as VehicleManager, world, lm.seats, () => vendedores);
const correr = (s: number) => { for (let t = 0; t < s; t += 1 / 60) it.update(1 / 60); };

const bancos = lm.seats.filter((s) => s.kind === 'banco');
let sentados = 0;
for (const s of bancos) {
  [player.x, player.z] = s.acceso;
  it.update(1 / 60);
  if (it.aviso !== 'Sentarte') { fail(`sin aviso junto al asiento ${s.id}`); continue; }
  it.usar(); correr(1);
  const ocupado = lm.seats.filter((o) => o.ocupadoPor === ID_JUGADOR);
  if (it.estado !== 'sentado' || ocupado.length !== 1) { fail(`no se sienta en ${s.id}: ${it.estado}, reservados ${ocupado.length}`); break; }
  sentados++;
  if (!player.externalControl || veh.enabled) fail('sentado sin bloquear movimiento o vehículos');
  it.usar(); correr(1);
  if ((it.estado as string) !== 'libre' || lm.seats.some((o) => o.ocupadoPor === ID_JUGADOR) || player.externalControl || !veh.enabled) fail(`no queda libre tras levantarse (${s.id})`);
  if (world.collides(player.x, player.z, PLAYER_RADIUS - 0.02)) fail(`al levantarse queda dentro de un sólido (${s.id})`);
}
console.log(`bancos: ${bancos.length} asientos, ${sentados} probados`);

// ocupados, caminar y prioridad de vehículos
const s0 = bancos[0];
[player.x, player.z] = s0.acceso;
for (const s of bancos) s.ocupadoPor = 3;
it.update(1 / 60);
if (it.aviso !== null) fail('ofrece un asiento ocupado');
for (const s of bancos) s.ocupadoPor = null;
veh.nearby = {};
it.update(1 / 60); it.usar();
if (it.estado !== 'libre' || it.aviso !== null) fail('el vehículo no tiene prioridad');
veh.nearby = null;
it.update(1 / 60); it.usar(); correr(1);
player.keys.add('KeyW'); correr(1); player.keys.clear();
if ((it.estado as string) !== 'libre') fail('caminar no levanta');

// café
const vend = new Npc(1, 'vendedor', lookVendedor(crearRng(3)), 500, 500);
vendedores.push(vend);
let compras = 0;
for (let i = 0; i < 12; i++) {
  player.x = 501.5; player.z = 500;
  it.update(1 / 60);
  if (it.dinero < 2) break;
  if (it.aviso !== 'Comprar café (Bs 2)') { fail(`sin aviso de café: ${it.aviso}`); break; }
  it.usar();
  if (vend.nota !== 'atendiendo al jugador') fail('el vendedor no atiende');
  correr(3);
  if ((it.estado as string) !== 'libre' || it.sorbos <= 0 || player.externalControl) { fail('no se completa la compra'); break; }
  compras++;
  it.update(1 / 60);
  if (it.aviso?.startsWith('Comprar')) fail('ofrece café con el vaso lleno');
  correr(60);
  if (it.sorbos !== 0) fail(`el café no se termina (${it.sorbos} sorbos)`);
}
if (compras !== 10 || it.dinero !== 0) fail(`dinero: ${compras} compras, quedan Bs ${it.dinero}`);
it.update(1 / 60); it.usar();
if (!it.aviso?.startsWith('No te alcanza') || (it.estado as string) !== 'libre' || it.dinero !== 0) fail('sin dinero debe avisar y no vender');
console.log(`café: ${compras} compras con Bs 20`);

// somó y raspadillo: mismo mecanismo, otro precio y otro objeto en la mano
for (const [producto, aviso, precio] of [['somó', 'Comprar somó (Bs 3)', 3], ['raspadillo', 'Comprar raspadillo (Bs 3)', 3]] as const) {
  const v2 = new Npc(2, 'vendedor', lookVendedor(crearRng(4), producto), 600, 600);
  v2.producto = producto; vendedores.length = 0; vendedores.push(v2);
  it.dinero = 10; it.sorbos = 0; player.x = 601.5; player.z = 600;
  it.update(1 / 60);
  if (it.aviso !== aviso) fail(`sin aviso de ${producto}: ${it.aviso}`);
  it.usar(); correr(3);
  if (it.dinero !== 10 - precio || it.comida !== producto || it.sorbos <= 0) fail(`${producto}: dinero ${it.dinero}, en mano ${it.comida}, sorbos ${it.sorbos}`);
  correr(60); if (it.sorbos !== 0) fail(`${producto} no se termina`);
}
console.log('somó y raspadillo: compra OK');
it.dinero = 0; it.sorbos = 0;

// puestos de salteñas y jugos: el sitio del cliente está libre, se cobra y queda en la mano
const q = new Interacciones(player as unknown as PlayerController, () => veh as unknown as VehicleManager, world, [], () => [], lm.puestos);
if (lm.puestos.length !== 2) fail(`puestos: ${lm.puestos.length}`);
for (const puesto of lm.puestos) {
  player.x = puesto.x; player.z = puesto.z; q.sorbos = 0; q.dinero = 20;
  if (world.collides(player.x, player.z, PLAYER_RADIUS)) fail(`no se puede llegar al puesto de ${puesto.info.tipo}`);
  q.update(1 / 60);
  if (!q.aviso?.startsWith(puesto.info.comprar)) fail(`sin aviso en ${puesto.info.tipo}: ${q.aviso}`);
  q.usar();
  if (q.dinero !== 20 - puesto.info.precio || q.sorbos !== puesto.info.bocados || q.comida !== puesto.info.tipo) fail(`compra de ${puesto.info.tipo}`);
  q.sorbos = 0; q.dinero = 1; q.update(1 / 60); q.usar();
  if (!q.aviso?.startsWith('No te alcanza') || q.dinero !== 1) fail('vende sin dinero');
  console.log(`puesto de ${puesto.info.tipo}: (${puesto.x.toFixed(1)}, ${puesto.z.toFixed(1)})`);
}

console.log(failed ? 'RESULTADO: FALLA' : 'RESULTADO: OK');
process.exit(failed ? 1 : 0);
