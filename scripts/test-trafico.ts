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
import { Skateboard } from '../src/vehicles/Skateboard';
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
// solape geométrico entre dos vehículos (rectángulos orientados, aproximados en el marco del primero)
const solapan = (p: { x: number; z: number; yaw: number; largo: number; ancho: number }, q: typeof p): boolean => {
  const dx = q.x - p.x, dz = q.z - p.z, s = Math.sin(p.yaw), c = Math.cos(p.yaw);
  const along = dx * s + dz * c, lat = dx * c - dz * s;
  const dyaw = Math.abs(Math.atan2(Math.sin(q.yaw - p.yaw), Math.cos(q.yaw - p.yaw)));
  const extL = (q.largo / 2) * Math.cos(dyaw) + (q.ancho / 2) * Math.sin(dyaw), extA = (q.largo / 2) * Math.sin(dyaw) + (q.ancho / 2) * Math.cos(dyaw);
  return Math.abs(along) < p.largo / 2 + extL - 0.05 && Math.abs(lat) < p.ancho / 2 + extA - 0.05;
};

/** Pone obstáculos fijos en la calle y deja correr `seg` segundos. Devuelve choques con ellos, solapes entre vehículos y cuántos pasaron. */
function prueba(carriles: number[], seg: number) {
  const t = new TrafficManager(red, new THREE.Scene(), peat.cruces, peat.peatonales);
  t.poblar();
  for (let i = 0; i < 600; i++) t.update(0.05);
  const lane0 = red.porCalle[0][0];
  let sObs = lane0.largo * 0.5;
  for (let s0 = 150; s0 < lane0.largo - 20; s0 += 5) if (t.vehiculos.every((v) => v.carril.calle !== 0 || v.s < s0 - 60 || v.s > s0 + 12)) { sObs = s0; break; }
  const obs = carriles.map((k) => { const p = red.porCalle[0][k].en(sObs, { x: 0, z: 0, yaw: 0 }); return { x: p.x, z: p.z, r: 0.45 }; });
  t.fuente = (out) => { obs.forEach((o, i) => { out[i].x = o.x; out[i].z = o.z; out[i].r = o.r; out[i].vx = 0; out[i].vz = 0; }); return obs.length; };
  const detras = new Set<number>(), pasaron = new Set<number>();
  let toca = 0, solape = 0, minDist = Infinity;
  for (let i = 0; i < seg * 20; i++) {
    t.update(0.05);
    for (const v of t.vehiculos) {
      if (v.carril.calle !== 0) continue;
      const along = (obs[0].x - v.x) * Math.sin(v.yaw) + (obs[0].z - v.z) * Math.cos(v.yaw);
      if (along > 0) detras.add(v.id); else if (detras.has(v.id) && along < -3) pasaron.add(v.id);
      for (const o of obs) {
        const dx = o.x - v.x, dz = o.z - v.z, d = dx * Math.sin(v.yaw) + dz * Math.cos(v.yaw), l = Math.abs(dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw));
        if (l < v.ancho / 2 + o.r && Math.abs(d) < v.largo / 2 + o.r) toca++;
        minDist = Math.min(minDist, Math.hypot(Math.max(0, Math.abs(d) - v.largo / 2), Math.max(0, l - v.ancho / 2)) - o.r); // holgura entre la persona y el rectángulo del vehículo
      }
    }
    for (let a = 0; a < t.vehiculos.length; a++) for (let b = a + 1; b < t.vehiculos.length; b++) if (solapan(t.vehiculos[a], t.vehiculos[b])) solape++;
  }
  return { t, toca, solape, pasaron: pasaron.size, minDist, esperando: t.vehiculos.filter((v) => v.estado === 'esperando').length };
}

// 5b. una persona se queda en un carril: los vehículos frenan, esperan y la rodean por el otro carril sin tocarla ni chocar entre sí
{
  const r = prueba([0], 200);
  console.log(`persona parada en un carril: rodeos ${r.t.rodeos}, vehículos que la pasaron ${r.pasaron}, holgura mínima ${r.minDist.toFixed(2)} m`);
  if (r.toca) fail(`un vehículo atropelló a la persona (${r.toca} frames)`);
  if (r.solape) fail(`${r.solape} solapes entre vehículos al rodear`);
  if (r.t.rodeos < 1 || r.pasaron < 1) fail('ningún vehículo rodeó a la persona parada (rodeos ' + r.t.rodeos + ', pasaron ' + r.pasaron + ')');
  if (r.minDist < 0.4) fail(`un vehículo pasó a ${r.minDist.toFixed(2)} m de la persona`);
}
// 5c. una persona en cada carril (no hay por dónde rodear): esperan indefinidamente, sin tocarla ni rodear
{
  const r = prueba([0, 1], 120);
  console.log(`personas en los dos carriles: rodeos ${r.t.rodeos}, esperando ${r.esperando}`);
  if (r.toca) fail(`un vehículo atropelló a una persona con los dos carriles ocupados (${r.toca} frames)`);
  if (r.solape) fail(`${r.solape} solapes entre vehículos con los dos carriles ocupados`);
  if (r.pasaron) fail('un vehículo pasó por donde no cabía');
  if (r.esperando < 1) fail('nadie espera con los dos carriles bloqueados');
}

// 6. los vehículos son sólidos para el jugador, los NPCs y la patineta
{
  const w = new CollisionWorld([], 2000, 2000);
  w.setDinamicos([{ x: 100, z: 100, yaw: 0, hw: 0.9, hl: 2.2 }], 1);
  if (!w.collides(100, 100, 0.4)) fail('un círculo dentro de un vehículo no colisiona');
  if (w.collides(105, 100, 0.4)) fail('un círculo lejos del vehículo colisiona');
  const p = w.move(100, 90, 0, 20, 0.4); // camina hacia el vehículo desde el sur-norte
  if (p.z > 100 - 2.2 + 0.1 && Math.abs(p.x - 100) < 1) fail(`el jugador atravesó el vehículo (z ${p.z.toFixed(2)})`);
  w.setDinamicos([], 0);
  if (w.collides(100, 100, 0.4)) fail('al quitar el vehículo el sólido sigue ahí');
  // patineta contra un vehículo parado a velocidad: se cae (como contra un edificio)
  let cae = 0;
  for (let k = 0; k < 5; k++) {
    const st = roadPoint(k);
    const tab = new Skateboard(w, surface, st.x, st.z, st.heading);
    const fx = Math.sin(st.heading), fz = Math.cos(st.heading);
    w.setDinamicos([{ x: st.x + fx * 14, z: st.z + fz * 14, yaw: st.heading + Math.PI / 2, hw: 0.9, hl: 2.2 }], 1);
    tab.mount();
    let crash = false;
    for (let i = 0; i < 300 && !crash; i++) { tab.update(1 / 60, { throttle: 1, brake: 0, steer: 0, turbo: true }); crash = tab.consumeCrash() !== null; }
    if (crash) cae++;
  }
  w.setDinamicos([], 0);
  console.log(`patineta contra vehículo parado a toda velocidad: caídas ${cae}/5`);
  if (cae < 4) fail(`la patineta solo se cayó ${cae}/5 veces al chocar de frente con un vehículo`);
}
function roadPoint(k: number): { x: number; z: number; heading: number } {
  for (let i = 0; i < 2000; i++) {
    const p = surface.nearestRoadPoint(300 + ((k * 7919 + i * 37) % 1400), 300 + ((k * 104729 + i * 53) % 1400), 80, (x, z) => !previo.collides(x, z, 1.5) && !previo.collides(x + 16, z, 1.5));
    if (p) return p;
  }
  throw new Error('no hay calzada libre para la prueba');
}

console.log(`cruces ${peat.cruces.length}, sólidos ${peat.solids.length}`);

console.log(failed ? 'RESULTADO: FALLO' : 'RESULTADO: OK');
process.exit(failed ? 1 : 0);
