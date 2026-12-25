/**
 * Prueba headless de la feria de la Manzana Uno: npm run test:feria
 *  - los kioscos no bloquean el paso: desde el pasillo se llega a todos los puntos de la feria (mostradores, pista de baile)
 *    y se puede cruzar entre las dos filas por los huecos;
 *  - nadie (vendedores, curiosos, bailarines) aparece dentro de un sólido.
 */
import { readFileSync } from 'node:fs';
import { FERIA } from '../src/config/feria';
import { createLandmarks } from '../src/landmarks';
import { MapData } from '../src/map/MapData';
import { CollisionWorld, solidsFromBuildings } from '../src/physics/CollisionWorld';
import { PLAYER_RADIUS } from '../src/player/PlayerController';

const nada: unknown = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : nada), apply: () => nada, set: () => true });
const elemento = () => ({ width: 0, height: 0, style: {}, getContext: () => nada, addEventListener() {}, removeEventListener() {}, set src(_v: string) {} });
(globalThis as Record<string, unknown>).document = { createElement: elemento, createElementNS: elemento };

const map = new MapData(JSON.parse(readFileSync('public/data/centro.geojson', 'utf8')), 1);
const lm = createLandmarks(map);
let failed = false;
const fail = (m: string) => { failed = true; console.error('FALLO:', m); };
if (!lm.feria) { fail('no se construyó la feria'); process.exit(1); }
const f = lm.feria;
const world = new CollisionWorld([...solidsFromBuildings(map.buildings, () => 8), ...lm.solids], map.width, map.height);

const n = FERIA.filas[0].a.length + FERIA.filas[1].a.length;
if (f.vendedores.length !== n) fail(`vendedores: ${f.vendedores.length} (kioscos ${n})`);
for (const p of [...f.mirar, { x: f.baile.x, z: f.baile.z, yaw: 0 }]) if (world.collides(p.x, p.z, PLAYER_RADIUS)) fail(`un punto de la feria queda dentro de un sólido (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
for (const p of f.vendedores) if (world.collides(p.x, p.z, 0.2)) fail(`un vendedor queda dentro de un sólido (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);

// alcanzabilidad: relleno por una cuadrícula de 0,25 m con el radio del jugador
const x0 = f.baile.x - 40, z0 = f.baile.z - 40, paso = 0.25, N = 320;
const libre = new Uint8Array(N * N);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) libre[j * N + i] = world.collides(x0 + i * paso, z0 + j * paso, PLAYER_RADIUS) ? 0 : 1;
const celda = (x: number, z: number) => Math.round((z - z0) / paso) * N + Math.round((x - x0) / paso);
const visto = new Uint8Array(N * N), cola: number[] = [celda(f.baile.x, f.baile.z)];
visto[cola[0]] = 1;
for (let q = 0; q < cola.length; q++) {
  const k = cola[q], i = k % N, j = Math.floor(k / N);
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const a = i + di, b = j + dj;
    if (a < 0 || b < 0 || a >= N || b >= N) continue;
    const m = b * N + a;
    if (!visto[m] && libre[m]) { visto[m] = 1; cola.push(m); }
  }
}
let alcanzables = 0;
for (const p of f.mirar) if (visto[celda(p.x, p.z)]) alcanzables++;
console.log(`feria: ${f.vendedores.length} kioscos, ${f.mirar.length} sitios para mirar, ${alcanzables} alcanzables desde la pista de baile`);
if (alcanzables !== f.mirar.length) fail('hay puestos a los que no se llega: los kioscos bloquean el paso');

// se puede cruzar de un pasillo al otro por entre los kioscos de la misma fila (hueco ≥ 1 m)
const sA = f.mirar[0], sB = f.mirar[f.mirar.length - 1];
if (!visto[celda(sA.x, sA.z)] || !visto[celda(sB.x, sB.z)]) fail('no se comunican las dos filas');

// kioscos destructibles: cada uno tiene su malla y su mostrador; al romperlo el mostrador deja de ser sólido
if (f.kioscos.length !== n) fail(`kioscos destructibles: ${f.kioscos.length} (esperados ${n})`);
const k0 = f.kioscos[0];
const antes = world.solids.length, c0 = Math.cos(k0.th), s0 = Math.sin(k0.th);
const cx = k0.ox + k0.a * c0 + (k0.b + (k0.b > 30 ? -1 : 1) * 0.9) * s0, cz = k0.oz - k0.a * s0 + (k0.b + (k0.b > 30 ? -1 : 1) * 0.9) * c0; // sobre el mostrador
const sobre = world.collides(cx, cz, 0.1);
world.quitar(k0.solido);
if (world.solids.length !== antes - 1) fail('quitar no sacó el sólido de la lista');
if (sobre && world.collides(cx, cz, 0.1)) fail('el mostrador roto sigue siendo sólido');
world.agregar(k0.solido);
if (!world.collides(cx, cz, 0.1) && sobre) fail('el kiosco rearmado no volvió a ser sólido');
if (world.solids.length !== antes) fail('agregar no devolvió el sólido');
console.log(`kioscos destructibles: ${f.kioscos.length}; mostrador sólido antes: ${sobre}, tras rearmar: ${world.collides(cx, cz, 0.1)}`);

console.log(failed ? 'RESULTADO: FALLA' : 'RESULTADO: OK');
process.exit(failed ? 1 : 0);
