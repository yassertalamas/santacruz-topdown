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
import { Surface } from '../src/vehicles/Surface';
import { crearRed } from '../src/traffic/Carril';
import { TrafficManager } from '../src/traffic/TrafficManager';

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
console.log(failed ? 'RESULTADO: FALLO' : 'RESULTADO: OK');
process.exit(failed ? 1 : 0);
