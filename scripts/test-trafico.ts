/**
 * Prueba headless del tráfico: npm run test:trafico
 *  1. Carriles generados desde OSM: 2 calles × carriles, en el sentido confirmado (Libertad al sur, 24 de Septiembre al norte)
 *     y sobre la calzada.
 *  2. Simulación larga: siempre 10–20 autos y 4–6 motos, 5 modelos de auto y 3 de moto, las dos calles con tráfico.
 *  3. Nunca se solapan dos vehículos del mismo carril, no hay marcha atrás ni frenadas por encima del máximo.
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { PLAZA } from '../src/config/plaza';
import { TRAFICO } from '../src/config/trafico';
import { MapData } from '../src/map/MapData';
import { CollisionWorld, solidsFromBuildings } from '../src/physics/CollisionWorld';
import { Surface } from '../src/vehicles/Surface';
import { crearRed } from '../src/traffic/Carril';
import { TrafficManager } from '../src/traffic/TrafficManager';
import { crearPeatonales } from '../src/traffic/calles';

let failed = false;
const fail = (m: string) => { failed = true; console.error('FALLO:', m); };
const geo = JSON.parse(readFileSync(new URL('../public/data/centro.geojson', import.meta.url), 'utf8'));
const map = new MapData(geo, 1);
const red = crearRed(map, PLAZA.monumento);
const surface = new Surface(map);

// 1. carriles
if (red.porCalle.length !== 2) fail(`se esperaban 2 calles con tráfico, hay ${red.porCalle.length}`);
red.porCalle.forEach((cs, i) => {
  if (cs.length !== TRAFICO.carril.cantidad) fail(`calle ${i}: ${cs.length} carriles`);
  for (const c of cs) {
    const a = c.muestra(0), b = c.muestra(c.n - 1);
    const sur = b.z > a.z;
    const esperado = TRAFICO.calles[i].sentido === 'sur';
    if (sur !== esperado) fail(`${c.nombre} carril ${c.indice}: sentido ${sur ? 'sur' : 'norte'}, se esperaba ${TRAFICO.calles[i].sentido}`);
    if (c.largo < 300) fail(`${c.nombre}: tramo corto (${c.largo.toFixed(0)} m)`);
    let fuera = 0;
    for (let k = 0; k < c.n; k++) { const p = c.muestra(k); if (!surface.isRoad(p.x, p.z)) fuera++; }
    if (fuera / c.n > 0.03) fail(`${c.nombre} carril ${c.indice}: ${(100 * fuera / c.n).toFixed(1)}% de puntos fuera de la calzada`);
    // el carril pasa junto a la plaza (a menos de 80 m del monumento) y su rumbo es continuo
    let dmin = Infinity, saltoMax = 0;
    for (let k = 0; k < c.n; k++) {
      const p = c.muestra(k); dmin = Math.min(dmin, Math.hypot(p.x - PLAZA.monumento[0], p.z - PLAZA.monumento[1]));
      if (k) { let d = p.yaw - c.muestra(k - 1).yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); saltoMax = Math.max(saltoMax, Math.abs(d)); }
    }
    if (dmin > 80) fail(`${c.nombre}: el carril no pasa junto a la plaza (${dmin.toFixed(0)} m)`);
    if (saltoMax > 0.5) fail(`${c.nombre}: giro brusco de ${saltoMax.toFixed(2)} rad entre muestras`);
  }
});

// 2 y 3. simulación
const tm = new TrafficManager(red, new THREE.Scene());
tm.poblar();
let minA = 99, maxA = 0, minM = 99, maxM = 0, solapes = 0, atras = 0, frenadaMax = 0, saltos = 0;
const modelos = new Set<string>(), calles = new Set<string>();
const prev = new Map<number, { x: number; z: number; v: number }>();
const dt = 0.05;
for (let i = 0; i < 40 * 60 * 20; i++) { // 40 min
  tm.update(dt);
  const a = tm.contar('auto'), m = tm.contar('moto');
  minA = Math.min(minA, a); maxA = Math.max(maxA, a); minM = Math.min(minM, m); maxM = Math.max(maxM, m);
  for (const v of tm.vehiculos) {
    modelos.add(`${v.tipo}:${v.modeloId}`); calles.add(v.carril.nombre);
    if (v.v < -1e-6) atras++;
    const p = prev.get(v.id);
    if (p) {
      const d = Math.hypot(v.x - p.x, v.z - p.z);
      if (d > 20 * dt + 0.5) saltos++;
      frenadaMax = Math.max(frenadaMax, (p.v - v.v) / dt);
    }
    prev.set(v.id, { x: v.x, z: v.z, v: v.v });
  }
  for (const cs of red.porCalle) for (const c of cs) {
    const l = tm.vehiculos.filter((v) => v.carril === c).sort((p, q) => q.s - p.s);
    for (let k = 1; k < l.length; k++) if (l[k - 1].s - l[k].s < (l[k - 1].largo + l[k].largo) / 2 - 0.05) solapes++;
  }
}
console.log(`autos ${minA}–${maxA}, motos ${minM}–${maxM}, modelos: ${[...modelos].sort().join(', ')}`);
console.log(`calles usadas: ${[...calles].join(', ')} · frenada máx ${frenadaMax.toFixed(2)} m/s²`);
if (minA < TRAFICO.autos.min || maxA > TRAFICO.autos.max) fail(`autos fuera de rango: ${minA}–${maxA}`);
if (minM < TRAFICO.motos.min || maxM > TRAFICO.motos.max) fail(`motos fuera de rango: ${minM}–${maxM}`);
if (modelos.size < 8) fail(`faltan modelos (${modelos.size}/8)`);
if (calles.size < 2) fail('solo circula tráfico por una calle');
if (solapes) fail(`${solapes} solapes entre vehículos de un mismo carril`);
if (atras) fail('algún vehículo con velocidad negativa');
if (saltos) fail(`${saltos} saltos de posición`);
if (frenadaMax > TRAFICO.conduccion.frenadoMaximo + 0.5) fail(`frenada demasiado brusca: ${frenadaMax.toFixed(2)} m/s²`);
// 4. calles peatonales, cruces y bolardos
const previo = new CollisionWorld(solidsFromBuildings(map.buildings, () => 12), map.width, map.height);
const peat = crearPeatonales(map, red, (x, z, r) => !previo.collides(x, z, r));
if (peat.cruces.length !== 4) fail(`se esperaban 4 cruces (uno por esquina), hay ${peat.cruces.length}`);
if (peat.peatonales.length !== 2) fail('faltan las dos calles peatonales');
if (peat.solids.length < 4 * 4) fail(`faltan bolardos/macetones (${peat.solids.length} sólidos)`);
for (const c of peat.cruces) {
  if (Math.hypot(c.x - PLAZA.monumento[0], c.z - PLAZA.monumento[1]) > 90) fail(`${c.nombre}: el cruce está lejos de la plaza`);
  const a = c.espera[0], b = c.espera[1];
  if (Math.hypot(a[0] - PLAZA.monumento[0], a[1] - PLAZA.monumento[1]) > Math.hypot(b[0] - PLAZA.monumento[0], b[1] - PLAZA.monumento[1])) fail(`${c.nombre}: el lado A no es el de la plaza`);
  for (const pt of c.espera) if (Math.abs((pt[0] - c.x) * c.ex + (pt[1] - c.z) * c.ez) <= c.semiCalzada) fail(`${c.nombre}: un punto de espera cae sobre la calzada con tráfico`);
  if (previo.collides(a[0], a[1], 0.4) || previo.collides(b[0], b[1], 0.4)) fail(`${c.nombre}: un punto de espera está dentro de un edificio`);
}
// cada cruce se enlaza con las dos calles con tráfico y con las dos peatonales
if (new Set(peat.cruces.map((c) => c.calle)).size !== 2) fail('los cruces no están repartidos entre las dos calles con tráfico');

// 5. peatones: los vehículos frenan ante un obstáculo en el carril y ceden en un cruce ocupado
const tm2 = new TrafficManager(red, new THREE.Scene(), peat.cruces, peat.peatonales);
tm2.poblar();
for (let i = 0; i < 600; i++) tm2.update(0.05);
const cc = peat.cruces[0];
// 5a. cruce reservado: nadie lo pisa mientras dure y todos se detienen antes
cc.reservas = 1;
let invade = 0, mueve = 0;
for (let i = 0; i < 40 * 20; i++) {
  tm2.update(0.05);
  for (const v of tm2.vehiculos) {
    if (v.carril.calle !== cc.calle) continue;
    const sC = cc.s[v.carril.indice], front = v.s + v.largo / 2;
    if (i > 40 * 8 && front > sC - cc.semiLargo && v.s - v.largo / 2 < sC + cc.semiLargo && v.v > 0.5) invade++; // se supone que a los 8 s ya todos frenaron
  }
}
const parados = tm2.vehiculos.filter((v) => v.carril.calle === cc.calle && v.motivo.includes('cruce')).length;
if (invade) fail(`${invade} vehículos invadieron un cruce ocupado`);
if (parados < 1) fail('ningún vehículo cedió el paso en el cruce ocupado');
cc.reservas = 0;
for (let i = 0; i < 40 * 30; i++) tm2.update(0.05);
if (tm2.vehiculos.some((v) => v.carril.calle === cc.calle && v.v < 0.1 && v.motivo)) mueve++;
if (mueve) fail('hay vehículos que no reanudan la marcha cuando el cruce queda libre');
// 5b. un peatón en el carril: se detienen detrás, sin tocarlo
const lane = red.porCalle[0][0];
// el peatón aparece en un punto del carril al que ningún vehículo llega en menos de 45 m (si no, frenar a tiempo sería imposible)
let sPed = lane.largo * 0.5;
for (let s0 = 150; s0 < lane.largo - 20; s0 += 5) if (tm2.vehiculos.every((v) => v.carril !== lane || v.s < s0 - 45 || v.s > s0 + 8)) { sPed = s0; break; }
const pp = lane.en(sPed, { x: 0, z: 0, yaw: 0 });
const ped = { x: pp.x, z: pp.z, r: 0.4 };
tm2.fuente = (out) => { out[0].x = ped.x; out[0].z = ped.z; out[0].r = ped.r; return 1; };
let toca = 0;
for (let i = 0; i < 40 * 90; i++) {
  tm2.update(0.05);
  for (const v of tm2.vehiculos) {
    if (v.carril !== lane) continue;
    const dx = ped.x - v.x, dz = ped.z - v.z, d = dx * Math.sin(v.yaw) + dz * Math.cos(v.yaw), l = Math.abs(dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw));
    if (l < v.ancho / 2 + ped.r && d > -v.largo / 2 && d < v.largo / 2 + ped.r) toca++;
  }
}
const frenando = tm2.vehiculos.filter((v) => v.carril === lane && v.estado === 'esperando').length;
if (toca) fail(`un vehículo atropelló al peatón (${toca} frames)`);
if (frenando < 1) fail('ningún vehículo espera detrás del peatón');
console.log(`cruces ${peat.cruces.length}, sólidos ${peat.solids.length}; esperando tras el peatón: ${frenando}`);

console.log(failed ? 'RESULTADO: FALLO' : 'RESULTADO: OK');
process.exit(failed ? 1 : 0);
