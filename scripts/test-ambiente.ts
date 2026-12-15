/**
 * Prueba headless del ciclo día/noche: npm run test:ambiente
 *  1. Fases por hora, y curva continua (sin saltos) de cielo, sol, luz ambiente y niebla durante 24 h.
 *  2. De día no hay luces artificiales; de noche están al máximo; el sol sale por el este y se pone por el oeste.
 *  3. La luz (sol o luna) siempre viene de arriba y su dirección no da saltos (las sombras no «parpadean»).
 *  4. Ventanas: deterministas (semilla = id OSM), ~20 % encendidas, en las fachadas y no dentro del edificio.
 *  5. Farolas de calle: no dentro de edificios ni sobre la calzada, separadas entre sí.
 *  6. Tráfico: los límites de noche respetan la configuración y de día son los de siempre.
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { Ciclo, elevacionSol, faseDe } from '../src/ambiente/Ciclo';
import { puntosFarolas } from '../src/ambiente/Farolas';
import { ventanasDeEdificio } from '../src/ambiente/Ventanas';
import { AMBIENTE } from '../src/config/ambiente';
import { TRAFICO } from '../src/config/trafico';
import { MapData } from '../src/map/MapData';
import { CollisionWorld, solidsFromBuildings } from '../src/physics/CollisionWorld';
import { Surface } from '../src/vehicles/Surface';
import { buildingHeight } from '../src/world/BuildingsMesh';

let failed = false;
const fail = (m: string) => { failed = true; console.error('FALLO:', m); };

// 1
const esperadas: [number, string][] = [[3, 'noche'], [6, 'amanecer'], [12, 'día'], [18, 'atardecer'], [21, 'noche'], [23.9, 'noche']];
for (const [h, f] of esperadas) if (faseDe(h) !== f) fail(`a las ${h} la fase es ${faseDe(h)} y debía ser ${f}`);
const sol = new THREE.DirectionalLight(), amb = new THREE.AmbientLight(), cielo = new THREE.Color(), niebla = new THREE.Fog('#fff', 1, 2);
const ciclo = new Ciclo(sol, amb, cielo, niebla);
{
  let prev: { c: THREE.Color; si: number; ai: number; f: number; dir: THREE.Vector3; luces: number } | null = null;
  let maxC = 0, maxI = 0, maxDir = 0, maxLuces = 0;
  for (let m = 0; m <= 24 * 60; m += 1) {
    const e = ciclo.update(m / 60);
    const cur = { c: cielo.clone(), si: sol.intensity, ai: amb.intensity, f: niebla.far, dir: ciclo.haciaLuz.clone(), luces: e.luces };
    if (prev) {
      maxC = Math.max(maxC, Math.abs(cur.c.r - prev.c.r) + Math.abs(cur.c.g - prev.c.g) + Math.abs(cur.c.b - prev.c.b));
      maxI = Math.max(maxI, Math.abs(cur.si - prev.si), Math.abs(cur.ai - prev.ai));
      maxDir = Math.max(maxDir, cur.dir.distanceTo(prev.dir));
      maxLuces = Math.max(maxLuces, Math.abs(cur.luces - prev.luces));
    }
    if (ciclo.haciaLuz.y <= 0.05) fail(`a las ${(m / 60).toFixed(2)} la luz viene de abajo (y=${ciclo.haciaLuz.y.toFixed(2)})`);
    prev = cur;
  }
  console.log(`saltos máximos por minuto de juego: cielo ${maxC.toFixed(4)}, intensidad ${maxI.toFixed(4)}, dirección ${maxDir.toFixed(4)}, luces ${maxLuces.toFixed(4)}`);
  if (maxC > 0.06) fail(`el color del cielo salta (${maxC.toFixed(3)} en un minuto)`);
  if (maxI > 0.03) fail(`la intensidad de la luz salta (${maxI.toFixed(3)} en un minuto)`);
  if (maxDir > 0.05) fail(`la dirección de la luz salta (${maxDir.toFixed(3)} en un minuto): las sombras parpadearían`);
  const a = ciclo.update(0), b = ciclo.update(24);
  if (Math.abs(sol.intensity - AMBIENTE.ciclo[0].solInt) > 1e-6 || a.noche !== b.noche) fail('a las 0 h y a las 24 h el ciclo no coincide');
}

// 2
{
  for (const h of [9, 12, 15, 17]) if (ciclo.update(h).luces !== 0) fail(`a las ${h} h hay luces artificiales encendidas`);
  for (const h of [21, 23, 1, 4]) if (ciclo.update(h).luces < 0.99) fail(`a las ${h} h las luces no están al máximo`);
  if (ciclo.update(12).luces !== 0 || ciclo.update(12).noche !== 0) fail('a mediodía no es de día pleno');
  ciclo.update(AMBIENTE.sol.sale + 1);
  const manana = ciclo.haciaLuz.x;
  ciclo.update(AMBIENTE.sol.pone - 1);
  const tarde = ciclo.haciaLuz.x;
  if (!(manana > 0.3 && tarde < -0.3)) fail(`el sol debe salir por el este (+x) y ponerse por el oeste (x ${manana.toFixed(2)} / ${tarde.toFixed(2)})`);
  if (elevacionSol(12.5) < 0.5 || elevacionSol(0) > -0.5) fail('elevación del sol incoherente');
  console.log(`atardecer: luces ${ciclo.update(18.5).luces.toFixed(2)}, 19:30 ${ciclo.update(19.5).luces.toFixed(2)}`);
}

// 3-5 sobre datos reales
const map = new MapData(JSON.parse(readFileSync('public/data/centro.geojson', 'utf8')), 1);
const world = new CollisionWorld(solidsFromBuildings(map.buildings, (b) => buildingHeight(b)), map.width, map.height);
const surface = new Surface(map);
const centro = [890.6, 1135.2] as [number, number];
{
  const libre = (x: number, z: number) => !world.collides(x, z, 0);
  let total = 0, edificios = 0, dentro = 0;
  const cerca = map.buildings.filter((b) => Math.hypot((b.minX + b.maxX) / 2 - centro[0], (b.minY + b.maxY) / 2 - centro[1]) < AMBIENTE.ventanas.alcance);
  for (const b of cerca) {
    const h = buildingHeight(b), a = ventanasDeEdificio(b, h, libre), c = ventanasDeEdificio(b, h, libre);
    if (JSON.stringify(a) !== JSON.stringify(c)) fail(`las ventanas del edificio ${b.id} no son deterministas`);
    if (a.length) edificios++;
    total += a.length;
    for (const w of a) if (world.collides(w.x, w.z, 0)) dentro++;
  }
  console.log(`ventanas encendidas: ${total} en ${edificios} de ${cerca.length} edificios; dentro de un edificio: ${dentro}`);
  if (total < 400) fail(`muy pocas ventanas encendidas (${total})`);
  if (total > 12000) fail(`demasiadas ventanas (${total}): cuesta rendimiento`);
  if (dentro > 0) fail(`${dentro} ventanas quedan dentro de edificios (de ${total})`);
  // ~20 % de las posibles: contamos las posibles con probabilidad 1
  const p = AMBIENTE.ventanas.probabilidad;
  AMBIENTE.ventanas.probabilidad = 1.01;
  let posibles = 0;
  for (const b of cerca) posibles += ventanasDeEdificio(b, buildingHeight(b), libre).length;
  AMBIENTE.ventanas.probabilidad = p;
  const frac = total / posibles;
  console.log(`fracción encendida: ${(frac * 100).toFixed(1)} % (objetivo ${(p * 100).toFixed(0)} %)`);
  if (Math.abs(frac - p) > 0.05) fail(`la fracción de ventanas encendidas (${frac.toFixed(2)}) se aleja de ${p}`);
}
{
  const f = puntosFarolas(map, centro, (x, z) => !world.collides(x, z, 0.4) && !surface.isRoad(x, z));
  let enCalzada = 0, enEdificio = 0;
  for (const [x, z] of f) { if (surface.isRoad(x, z)) enCalzada++; if (world.collides(x, z, 0.1)) enEdificio++; }
  console.log(`farolas de calle: ${f.length} (en calzada ${enCalzada}, en edificio ${enEdificio})`);
  if (f.length < 60) fail(`muy pocas farolas (${f.length})`);
  if (f.length > 600) fail(`demasiadas farolas (${f.length})`);
  if (enCalzada || enEdificio) fail('hay farolas sobre la calzada o dentro de un edificio');
  for (const [x, z] of f) if (Math.hypot(x - centro[0], z - centro[1]) > AMBIENTE.farolas.alcance + 15) fail('farola fuera del alcance');
}

// 6
{
  const N = AMBIENTE.vida.trafico;
  if (!(N.autos.min >= 1 && N.autos.max < TRAFICO.autos.max && N.autos.min < TRAFICO.autos.min && N.motos.max <= TRAFICO.motos.max && N.motos.min < TRAFICO.motos.min)) fail('límites nocturnos del tráfico incoherentes');
  if (AMBIENTE.vida.gente.noche < 0.3 || AMBIENTE.vida.gente.noche > 0.7) fail('la gente de noche debe ser ~la mitad');
  if (!(AMBIENTE.vida.puestos.cierran > 18 && AMBIENTE.vida.puestos.abren < 10)) fail('horario de los puestos incoherente');
}

console.log(failed ? 'RESULTADO: FALLO' : 'RESULTADO: OK');
process.exit(failed ? 1 : 0);
