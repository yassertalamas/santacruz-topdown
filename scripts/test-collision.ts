/**
 * Prueba de colisiones sobre los datos reales (sin navegador): npm run test:collision
 *  1. Adversarial: apunta contra cada edificio con pasos de distinto tamaño (hasta 50 m por frame).
 *  2. Caminatas aleatorias: el centro nunca debe quedar dentro de un edificio.
 *  3. El punto de aparición (plaza) está libre.
 */
import { readFileSync } from 'node:fs';
import { MapData } from '../src/map/MapData';
import { CollisionWorld, solidsFromBuildings } from '../src/physics/CollisionWorld';

const R = 0.4;
const map = new MapData(JSON.parse(readFileSync('public/data/centro.geojson', 'utf8')), 1);
const world = new CollisionWorld(solidsFromBuildings(map.buildings, () => 8), map.width, map.height);

/** Índice propio de la prueba (independiente de CollisionWorld): cubetas de 32 m por bbox. */
const BUCKET = 32;
const buckets = new Map<string, typeof map.buildings>();
for (const b of map.buildings) {
  for (let cx = Math.floor(b.minX / BUCKET); cx <= Math.floor(b.maxX / BUCKET); cx++) {
    for (let cz = Math.floor(b.minY / BUCKET); cz <= Math.floor(b.maxY / BUCKET); cz++) {
      const k = `${cx},${cz}`;
      (buckets.get(k) ?? buckets.set(k, []).get(k)!).push(b);
    }
  }
}

/** Punto dentro de un edificio (par/impar sobre todos sus anillos), independiente de CollisionWorld. */
function insideAny(x: number, z: number): boolean {
  for (const b of buckets.get(`${Math.floor(x / BUCKET)},${Math.floor(z / BUCKET)}`) ?? []) {
    if (x < b.minX || x > b.maxX || z < b.minY || z > b.maxY) continue;
    let ins = false;
    for (const ring of [b.pts, ...(b.holes ?? [])]) {
      for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
        if (ring[i + 1] > z !== ring[j + 1] > z && x < ((ring[j] - ring[i]) * (z - ring[i + 1])) / (ring[j + 1] - ring[i + 1]) + ring[i]) ins = !ins;
      }
    }
    if (ins) return true;
  }
  return false;
}

let failed = false;
const fail = (msg: string) => { failed = true; console.error('FALLO:', msg); };

// 3. Aparición
const [px, pz] = map.plazaCenter;
if (world.collides(px, pz, R)) fail('el punto de aparición (plaza) está ocupado');

// 1. Adversarial: avanzar contra cada edificio (en +x y +z) con pasos de distinto tamaño.
//    Invariante: tras cada movimiento el centro NO está dentro de un edificio y el círculo no solapa ninguno.
for (const step of [0.15, 0.45, 2, 10, 50]) {
  let tested = 0, violations = 0;
  for (const b of map.buildings) {
    for (const axis of ['x', 'z'] as const) {
      let x = axis === 'x' ? b.minX - 3 : (b.minX + b.maxX) / 2;
      let z = axis === 'x' ? (b.minY + b.maxY) / 2 : b.minY - 3;
      if (world.collides(x, z, R)) continue;
      tested++;
      let stuck = 0;
      for (let i = 0; i < 400 && stuck < 3; i++) { // 3 frames sin avanzar = bloqueado por la pared
        const p = world.move(x, z, axis === 'x' ? step : 0, axis === 'z' ? step : 0, R);
        stuck = Math.hypot(p.x - x, p.z - z) < 0.01 ? stuck + 1 : 0;
        x = p.x; z = p.z;
        if (insideAny(x, z) || world.collides(x, z, R)) { violations++; break; }
        if ((axis === 'x' ? x : z) > (axis === 'x' ? b.maxX : b.maxY) + 3) break;
      }
    }
  }
  console.log(`adversarial paso=${step} m: ${tested} recorridos, ${violations} violaciones`);
  if (violations) fail(`violaciones con paso ${step} m`);
}

// 2. Caminatas aleatorias (semilla fija)
let seed = 424242;
const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
for (const [dt, speed] of [[1 / 60, 9], [0.05, 9], [0.5, 9], [2, 9]] as const) {
  let bad = 0;
  for (let run = 0; run < 150; run++) {
    let x = px + (rnd() - 0.5) * 900, z = pz + (rnd() - 0.5) * 900;
    if (world.collides(x, z, R)) continue;
    let a = rnd() * Math.PI * 2;
    for (let i = 0; i < 1500; i++) {
      if (rnd() < 0.05) a = rnd() * Math.PI * 2;
      const p = world.move(x, z, Math.cos(a) * speed * dt, Math.sin(a) * speed * dt, R);
      x = p.x; z = p.z;
      if (insideAny(x, z) || world.collides(x, z, R)) { bad++; break; }
    }
  }
  console.log(`caminata dt=${dt}s: ${bad} de 150 recorridos terminaron dentro de un edificio`);
  if (bad) fail(`caminata dt=${dt}`);
}

console.log(failed ? 'RESULTADO: FALLÓ' : 'RESULTADO: OK');
process.exit(failed ? 1 : 0);
