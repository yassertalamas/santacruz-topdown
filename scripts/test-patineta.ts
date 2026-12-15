/**
 * Prueba headless de la patineta sobre los datos reales: npm run test:patineta
 *  1. Conducción aleatoria (turbo, giros, marcha atrás, dt de 16 ms a 500 ms): nunca dentro de un edificio.
 *  2. Choque de frente a velocidad alta contra paredes reales → choque fuerte (caída); a baja velocidad → rebote suave.
 *  3. Bordillos: despacio se suben, rápido rebotan y se queda en la calzada.
 *  4. Batería: se gasta al acelerar, con 0 % va lento, se recarga a pie.
 *  5. Al bajar siempre hay un punto libre (aunque la patineta esté pegada a una pared).
 */
import { readFileSync } from 'node:fs';
import { PATINETA as C } from '../src/config/patineta';
import { MapData } from '../src/map/MapData';
import { CollisionWorld, solidsFromBuildings } from '../src/physics/CollisionWorld';
import { pickDismountSpot } from '../src/vehicles/dismount';
import { RideInput } from '../src/vehicles/Rideable';
import { Skateboard } from '../src/vehicles/Skateboard';
import { Surface } from '../src/vehicles/Surface';

const map = new MapData(JSON.parse(readFileSync('public/data/centro.geojson', 'utf8')), 1);
const world = new CollisionWorld(solidsFromBuildings(map.buildings, () => 8), map.width, map.height);
const surface = new Surface(map);

let failed = false;
const fail = (m: string) => { failed = true; console.error('FALLO:', m); };
let seed = 12345;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

// Índice propio de la prueba para «dentro de un edificio» (independiente de CollisionWorld).
const BUCKET = 32;
const buckets = new Map<string, typeof map.buildings>();
for (const b of map.buildings) for (let cx = Math.floor(b.minX / BUCKET); cx <= Math.floor(b.maxX / BUCKET); cx++) for (let cz = Math.floor(b.minY / BUCKET); cz <= Math.floor(b.maxY / BUCKET); cz++) {
  const k = `${cx},${cz}`; (buckets.get(k) ?? buckets.set(k, []).get(k)!).push(b);
}
function insideAny(x: number, z: number): boolean {
  for (const b of buckets.get(`${Math.floor(x / BUCKET)},${Math.floor(z / BUCKET)}`) ?? []) {
    if (x < b.minX || x > b.maxX || z < b.minY || z > b.maxY) continue;
    let ins = false;
    for (const ring of [b.pts, ...(b.holes ?? [])]) for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      if (ring[i + 1] > z !== ring[j + 1] > z && x < ((ring[j] - ring[i]) * (z - ring[i + 1])) / (ring[j + 1] - ring[i + 1]) + ring[i]) ins = !ins;
    }
    if (ins) return true;
  }
  return false;
}

const input = (o: Partial<RideInput>): RideInput => ({ throttle: 0, brake: 0, steer: 0, turbo: false, ...o });
const roadStarts: { x: number; z: number; heading: number }[] = [];
for (let i = 0; i < 400; i++) {
  const p = surface.nearestRoadPoint(rnd() * map.width, rnd() * map.height, 60, (x, z) => !world.collides(x, z, 1.2));
  if (p) roadStarts.push(p);
}

// 1. Conducción aleatoria.
{
  let inside = 0, runs = 0, crashes = 0;
  for (const dtBase of [1 / 60, 0.05, 0.5]) {
    for (let r = 0; r < 60; r++) {
      const s = roadStarts[Math.floor(rnd() * roadStarts.length)];
      const b = new Skateboard(world, surface, s.x, s.z, s.heading + (rnd() < 0.5 ? 0 : Math.PI));
      b.mount(); runs++;
      let inp = input({ throttle: 1, turbo: rnd() < 0.5 }); let t = 0;
      for (let step = 0; step < 4000 && t < 40; step++) {
        if (step % 20 === 0) inp = input({ throttle: rnd() < 0.8 ? 1 : 0, brake: rnd() < 0.1 ? 1 : 0, steer: Math.floor(rnd() * 3) - 1, turbo: rnd() < 0.5 });
        b.update(dtBase, inp); t += Math.min(dtBase, 0.05);
        if (b.consumeCrash()) { crashes++; b.mount(); } // se «levanta» y sigue
        if (insideAny(b.x, b.z) || world.collides(b.x, b.z, C.radius - 0.05)) { inside++; fail(`dentro de un edificio: dt=${dtBase} en (${b.x.toFixed(1)}, ${b.z.toFixed(1)})`); break; }
      }
    }
  }
  console.log(`conducción aleatoria: ${runs} recorridos, ${inside} terminaron dentro de un edificio (caídas ocurridas: ${crashes})`);
}

// 2. Choques de frente contra paredes reales.
{
  let tried = 0, hard = 0, softOk = 0, softTried = 0;
  for (const b of map.buildings) {
    if (tried >= 80) break;
    const p = b.pts;
    for (let i = 0; i < p.length - 2; i += 2) {
      const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 8) continue;
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      let nx = -(bz - az) / len, nz = (bx - ax) / len;
      if (insideAny(mx + nx * 0.5, mz + nz * 0.5)) { nx = -nx; nz = -nz; }
      if (insideAny(mx + nx * 0.5, mz + nz * 0.5)) continue;
      const sx = mx + nx * 12, sz = mz + nz * 12;
      let clear = true; for (let d = 0.6; d <= 12; d += 0.4) if (world.collides(mx + nx * d, mz + nz * d, C.radius + 0.1) || surface.isRoad(mx + nx * d, mz + nz * d) !== surface.isRoad(sx, sz)) { clear = false; break; } // sin bordillos en el camino
      if (!clear) continue;
      tried++;
      const heading = Math.atan2(-nx, -nz);
      // alta velocidad
      const fast = new Skateboard(world, surface, sx, sz, heading); fast.mount(); fast.speed = C.turboSpeed;
      let crashed = false;
      for (let k = 0; k < 120 && !crashed; k++) { fast.update(1 / 60, input({ throttle: 1, turbo: true })); crashed = fast.consumeCrash() !== null; }
      if (crashed) hard++; else fail(`choque de frente a ${C.turboSpeed} m/s contra la pared en (${mx.toFixed(0)}, ${mz.toFixed(0)}) no provocó caída`);
      // baja velocidad
      softTried++;
      const slow = new Skateboard(world, surface, mx + nx * 3, mz + nz * 3, heading); slow.mount(); slow.speed = 3.5;
      let c2 = false;
      for (let k = 0; k < 240; k++) { slow.update(1 / 60, input({ throttle: 0 })); if (slow.consumeCrash()) c2 = true; }
      if (!c2 && slow.stats.softBounces >= 1 && !insideAny(slow.x, slow.z)) softOk++; else fail(`choque lento en (${mx.toFixed(0)}, ${mz.toFixed(0)}): caída=${c2} rebotes=${slow.stats.softBounces}`);
      break;
    }
  }
  console.log(`choques de frente: ${hard}/${tried} a alta velocidad provocan caída; ${softOk}/${softTried} a baja velocidad rebotan sin caída`);
  if (tried < 30) fail('muy pocas paredes de prueba');
}

// 3. Bordillos.
{
  let tested = 0, slowOk = 0, fastOk = 0;
  for (let i = 0; i < 4000 && tested < 60; i++) {
    const s = roadStarts[Math.floor(rnd() * roadStarts.length)];
    const a = rnd() * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
    let cx = 0, cz = 0, found = false;
    for (let d = 0; d < 25; d += 0.25) {
      if (!surface.isRoad(s.x + dx * d, s.z + dz * d)) { cx = s.x + dx * (d - 0.25); cz = s.z + dz * (d - 0.25); found = true; break; }
    }
    if (!found) continue;
    const toRoad = surface.normalToward(cx, cz, true);
    if (!toRoad) continue;
    const sx = cx + toRoad[0] * 4, sz = cz + toRoad[1] * 4;
    if (!surface.isRoad(sx, sz)) continue;
    const sxs = cx + toRoad[0] * 1.2, szs = cz + toRoad[1] * 1.2; // inicio cercano para la prueba lenta
    let clear = true; for (let d = 0; d <= 8; d += 0.4) if (world.collides(cx + toRoad[0] * (4 - d) - toRoad[0] * 3, cz + toRoad[1] * (4 - d) - toRoad[1] * 3, C.radius + 0.2) || world.collides(sx - toRoad[0] * d, sz - toRoad[1] * d, C.radius + 0.2)) { clear = false; break; }
    if (!clear) continue;
    const heading = Math.atan2(-toRoad[0], -toRoad[1]);
    tested++;
    const slow = new Skateboard(world, surface, sxs, szs, heading); slow.mount(); slow.speed = 3;
    for (let k = 0; k < 90; k++) slow.update(1 / 60, input({ throttle: 0 }));
    if (slow.stats.curbClimbs >= 1 && slow.stats.curbBounces === 0) slowOk++;
    const fast = new Skateboard(world, surface, sx, sz, heading); fast.mount(); fast.speed = 9;
    for (let k = 0; k < 90; k++) fast.update(1 / 60, input({ throttle: 0 }));
    if (fast.stats.curbBounces >= 1 && surface.isRoad(fast.x, fast.z)) fastOk++;
  }
  console.log(`bordillos: ${slowOk}/${tested} despacio lo suben; ${fastOk}/${tested} rápido rebotan y se quedan en la calzada`);
  if (tested < 20) fail('muy pocos bordillos de prueba');
  if (slowOk < tested * 0.9) fail('a baja velocidad no siempre se sube el bordillo');
  if (fastOk < tested * 0.9) fail('a alta velocidad no siempre rebota en el bordillo');
}

// 4. Batería.
{
  const s = roadStarts[0];
  const b = new Skateboard(world, surface, s.x, s.z, s.heading); b.mount();
  const b0 = b.battery;
  for (let k = 0; k < 60 * 5; k++) b.update(1 / 60, input({ throttle: 1 }));
  const used = b0 - b.battery;
  if (used <= 0) fail('la batería no se gasta al acelerar');
  const b2 = new Skateboard(world, surface, s.x, s.z, s.heading); b2.mount();
  for (let k = 0; k < 60 * 5; k++) b2.update(1 / 60, input({ throttle: 1, turbo: true }));
  if (b0 - b2.battery <= used) fail('el turbo no gasta más batería');
  const e = new Skateboard(world, surface, s.x, s.z, s.heading); e.mount(); e.battery = 0;
  let maxV = 0; for (let k = 0; k < 60 * 6; k++) { e.update(1 / 60, input({ throttle: 1, turbo: true })); maxV = Math.max(maxV, e.speed); }
  if (maxV > C.limpSpeed + 0.05) fail(`con batería 0 llegó a ${maxV.toFixed(1)} m/s (límite ${C.limpSpeed})`);
  e.dismount(); const lvl = e.battery; for (let k = 0; k < 60 * 5; k++) e.update(1 / 60, null);
  if (e.battery <= lvl) fail('no se recarga a pie');
  console.log(`batería: 5 s de W gastan ${used.toFixed(1)} %, turbo ${(b0 - b2.battery).toFixed(1)} %; con 0 % vmax ${maxV.toFixed(1)} m/s; recarga OK`);
}

// 5. Punto de bajada libre, incluso pegado a las paredes.
{
  let n = 0, bad = 0;
  for (const bd of map.buildings.slice(0, 600)) {
    const p = bd.pts;
    for (let i = 0; i < p.length - 2; i += 2) {
      const len = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
      if (len < 3) continue;
      const mx = (p[i] + p[i + 2]) / 2, mz = (p[i + 1] + p[i + 3]) / 2;
      let nx = -(p[i + 3] - p[i + 1]) / len, nz = (p[i + 2] - p[i]) / len;
      if (insideAny(mx + nx * 0.5, mz + nz * 0.5)) { nx = -nx; nz = -nz; }
      const bx = mx + nx * (C.radius + 0.02), bz = mz + nz * (C.radius + 0.02);
      if (world.collides(bx, bz, C.radius - 0.05)) continue;
      const b = new Skateboard(world, surface, bx, bz, Math.atan2(nx, nz) + rnd() * 6.28);
      const [x, z] = pickDismountSpot(world, b.dismountCandidates(), b.x, b.z, 0.55);
      n++;
      if (insideAny(x, z) || world.collides(x, z, 0.4)) { bad++; fail(`bajada dentro de un edificio en (${bx.toFixed(1)}, ${bz.toFixed(1)})`); }
      break;
    }
  }
  console.log(`bajada: ${n} patinetas pegadas a paredes, ${bad} con el camba dentro de un edificio`);
}

console.log(failed ? 'RESULTADO: FALLO' : 'RESULTADO: OK');
process.exit(failed ? 1 : 0);
