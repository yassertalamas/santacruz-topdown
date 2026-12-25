/**
 * Prueba headless del auto sobre las calles reales: npm run test:auto
 *  1. Conducción aleatoria: nunca dentro de un edificio ni fuera de la calzada.
 *  2. Con una persona delante frena y no la toca, también en turbo y marcha atrás.
 *  3. Solo el jugador y los demás chocan con el auto; el auto no choca consigo mismo.
 */
import { readFileSync } from 'node:fs';
import { AUTO as C } from '../src/config/auto';
import { MapData } from '../src/map/MapData';
import { CollisionWorld, solidsFromBuildings } from '../src/physics/CollisionWorld';
import { Auto, circulosAuto, RADIO_AUTO } from '../src/vehicles/Auto';
import { RideInput } from '../src/vehicles/Rideable';
import { Surface } from '../src/vehicles/Surface';

const map = new MapData(JSON.parse(readFileSync('public/data/centro.geojson', 'utf8')), 1);
const world = new CollisionWorld(solidsFromBuildings(map.buildings, () => 8), map.width, map.height);
const surface = new Surface(map);
let failed = false;
const fail = (m: string) => { failed = true; console.error('FALLO:', m); };
let seed = 99;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const input = (o: Partial<RideInput>): RideInput => ({ throttle: 0, brake: 0, steer: 0, turbo: false, ...o });

const salidas: { x: number; z: number; heading: number }[] = [];
for (let i = 0; i < 600 && salidas.length < 80; i++) {
  const p = surface.nearestRoadPoint(rnd() * map.width, rnd() * map.height, 60);
  if (p && circulosAuto(p.x, p.z, p.heading).every(([x, z]) => !world.collides(x, z, RADIO_AUTO))) salidas.push(p);
}

// 1. conducción aleatoria
let metros = 0, malas = 0;
for (const s of salidas) {
  const a = new Auto(world, surface, [], s.x, s.z, s.heading);
  a.mount();
  let inp = input({ throttle: 1 });
  for (let i = 0; i < 1800; i++) {
    if (i % 60 === 0) inp = input({ throttle: rnd() < 0.8 ? 1 : 0, brake: rnd() < 0.15 ? 1 : 0, steer: Math.floor(rnd() * 3) - 1, turbo: rnd() < 0.3 });
    const x = a.x, z = a.z;
    a.update(i % 200 === 0 ? 0.5 : 1 / 60, inp);
    metros += Math.hypot(a.x - x, a.z - z);
    if (a.estorbos(a.x, a.z, a.heading) > 0) malas++;
  }
}
console.log(`conducción: ${salidas.length} salidas, ${metros.toFixed(0)} m, frames fuera de sitio: ${malas}`);
if (salidas.length < 40 || metros < 3000) fail('se condujo muy poco');
if (malas) fail('el auto se metió en un edificio o se salió de la calzada');

// 1b. cualquier auto o moto del tráfico se puede conducir sin meterse en edificios ni salirse de la calzada
{
  const especs = [
    { tipo: 'auto', modelo: 'pickup', color: '#a8201a', largo: 5.2, ancho: 1.9 },
    { tipo: 'auto', modelo: 'hatchback', color: '#1f4e8c', largo: 3.9, ancho: 1.7 },
    { tipo: 'moto', modelo: 'scooter', color: '#e38b1d', largo: 1.75, ancho: 0.65 },
    { tipo: 'moto', modelo: 'trabajo', color: '#2f7a46', largo: 2.1, ancho: 0.75 },
  ] as const;
  let m2 = 0, fuera = 0, n = 0;
  for (const e of especs) {
    for (const s2 of salidas.slice(0, 20)) {
      if (!circulosAuto(s2.x, s2.z, s2.heading, e).every(([x, z]) => !world.collides(x, z, e.ancho / 2))) continue;
      const v = new Auto(world, surface, [], s2.x, s2.z, s2.heading, e);
      v.mount(); n++;
      let inp = input({ throttle: 1 });
      for (let i = 0; i < 900; i++) {
        if (i % 60 === 0) inp = input({ throttle: 1, steer: Math.floor(rnd() * 3) - 1, turbo: rnd() < 0.3 });
        const x = v.x, z = v.z;
        v.update(1 / 60, inp);
        m2 += Math.hypot(v.x - x, v.z - z);
        if (v.estorbos(v.x, v.z, v.heading) > 0) fuera++;
      }
    }
  }
  console.log(`otros vehículos (autos y motos del tráfico): ${n} recorridos, ${m2.toFixed(0)} m, frames fuera de sitio: ${fuera}`);
  if (n < 20 || m2 < 1000) fail('se condujo muy poco con los otros modelos');
  if (fuera) fail('un auto o moto del tráfico se metió en un edificio o salió de la calzada');
}

// 2. personas: en un tramo recto y largo
let probadas = 0, tocadas = 0;
for (const s of salidas) {
  for (const marcha of [1, -1]) {
    const fx = Math.sin(s.heading) * marcha, fz = Math.cos(s.heading) * marcha;
    const persona = { x: s.x + fx * 18, z: s.z + fz * 18 };
    const libre = new Auto(world, surface, [], s.x, s.z, s.heading);
    if ([...Array(19).keys()].some((d) => libre.estorbos(s.x + fx * d, s.z + fz * d, s.heading) > 0)) continue;
    const a = new Auto(world, surface, [], s.x, s.z, s.heading);
    a.gente = () => [persona];
    a.mount();
    for (let i = 0; i < 900; i++) a.update(1 / 60, marcha > 0 ? input({ throttle: 1, turbo: true }) : input({ brake: 1 }));
    probadas++;
    const hueco = (persona.x - a.x) * fx + (persona.z - a.z) * fz - C.largo / 2;
    if (hueco < 0.35 || hueco > 3 || Math.abs(a.speed) > 0.3) { tocadas++; console.error(`  hueco ${hueco.toFixed(2)} m, v ${a.speed.toFixed(2)}`); }
  }
}
console.log(`personas: ${probadas} frenadas probadas`);
if (probadas < 10 || tocadas) fail(`no frena bien ante personas (${tocadas} de ${probadas})`);

// 3. el auto como sólido
const s = salidas[0];
const a = new Auto(world, surface, [], s.x, s.z, s.heading);
world.setExtra([a.solido()]);
if (!world.collides(a.x, a.z, 0.4)) fail('el auto no es sólido');
let enSinExtra = true;
world.sinExtra(() => { enSinExtra = world.collides(a.x, a.z, 0.4); });
if (enSinExtra) fail('el auto choca consigo mismo');

console.log(failed ? 'RESULTADO: FALLA' : 'RESULTADO: OK');
process.exit(failed ? 1 : 0);
