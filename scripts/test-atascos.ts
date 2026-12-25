/**
 * Prueba larga de la plaza con el mapa real: npm run test:atascos
 * Simula 30 minutos de gente y tráfico juntos y falla si alguien se queda congelado o si el tráfico queda trabado
 * (pasaba en los cruces peatonales: un auto detenido encima y un peatón atascado contra él).
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { PLAZA } from '../src/config/plaza';
import { createLandmarks } from '../src/landmarks';
import { MapData } from '../src/map/MapData';
import { NpcManager } from '../src/npc/NpcManager';
import { Npc } from '../src/npc/Npc';
import { CollisionWorld, solidsFromBuildings } from '../src/physics/CollisionWorld';
import { registrarPeatonales } from '../src/plaza/layout';
import { crearPeatonales } from '../src/traffic/calles';
import { crearRed } from '../src/traffic/Carril';
import { TrafficManager } from '../src/traffic/TrafficManager';
import { Surface } from '../src/vehicles/Surface';
import { buildingHeight, createBuildings } from '../src/world/BuildingsMesh';

const nada: unknown = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : nada), apply: () => nada, set: () => true });
const elemento = () => ({ width: 0, height: 0, style: {}, getContext: () => nada, addEventListener() {}, removeEventListener() {}, set src(_v: string) {} });
(globalThis as Record<string, unknown>).document = { createElement: elemento, createElementNS: elemento };

const map = new MapData(JSON.parse(readFileSync('public/data/centro.geojson', 'utf8')), 1);
const lm = createLandmarks(map);
const ed = createBuildings(map, lm.propios);
const red = crearRed(map, PLAZA.monumento);
const base = [...solidsFromBuildings(map.buildings, (b) => lm.heights.get(b.id) ?? buildingHeight(b)), ...lm.solids, ...ed.solids];
const previo = new CollisionWorld(base, map.width, map.height);
const calles = crearPeatonales(map, red, (x, z, r) => !previo.collides(x, z, r));
registrarPeatonales(calles.peatonales);
const world = new CollisionWorld([...base, ...calles.solids], map.width, map.height);
const scene = new THREE.Scene();
const npcs = new NpcManager(map, world, new Surface(map), lm.seats, scene);
npcs.poblar();
const traffic = new TrafficManager(red, scene, calles.cruces, calles.peatonales);
traffic.mundo = world;
const J = { x: 0, z: 0 }; // el jugador, lejos de la plaza
traffic.fuente = (out) => { let n = 0; for (const p of npcs.npcs) if (p.activo && n < out.length - 3) { const o = out[n++]; o.x = p.x; o.z = p.z; o.r = 0.35; o.vx = 0; o.vz = 0; o.margen = 0.7; } return n; };
npcs.cruces = calles.cruces; npcs.trafico = traffic; traffic.poblar();
const dt = 1 / 30, MINUTOS = 30, LIMITE = 90;
const visto = new Map<Npc, { x: number; z: number; t: number }>();
const congelados = new Map<number, string>();
let parado = 0, peorParado = 0; // segundos seguidos con todos los vehículos detenidos
for (let f = 0; f < MINUTOS * 60 * 30; f++) {
  const t = f * dt;
  traffic.update(dt); npcs.update(dt, { x: J.x, z: J.z, montado: false });
  if (f % 30) continue;
  parado = traffic.vehiculos.every((v) => v.v < 0.1) ? parado + 1 : 0;
  peorParado = Math.max(peorParado, parado);
  for (const n of npcs.npcs) {
    const u = visto.get(n), c = n.companero;
    // quietos con motivo: fuera de la plaza, sentado, vendiendo, lustrabotas o esperando a su pareja
    const conMotivo = !n.activo || n.estado === 'sentado' || n.vendiendo || n.tipo === 'lustrabotas' || (!!c && !n.lider && ['sentado', 'sentarse', 'comprar', 'idle', 'conversar'].includes(c.estado));
    if (conMotivo || !u || Math.hypot(u.x - n.x, u.z - n.z) > 0.6) { visto.set(n, { x: n.x, z: n.z, t }); continue; }
    if (t - u.t > LIMITE) congelados.set(n.id, `${n.tipo} ${n.estado} «${n.nota}» en ${n.x.toFixed(1)}, ${n.z.toFixed(1)}`);
  }
}
const paseantes = npcs.npcs.filter((n) => n.activo && n.tipo === 'paseante').length;
console.log(`${MINUTOS} min simulados: ${congelados.size} congelados, ${paseantes} paseantes al final, tráfico totalmente parado ${peorParado} s como máximo`);
for (const c of congelados.values()) console.error('  ', c);
const fallos: string[] = [];
if (congelados.size) fallos.push('hay gente congelada');
if (peorParado > 60) fallos.push('el tráfico quedó trabado');
if (paseantes < PLAZA.npc.gente * 0.8) fallos.push('la plaza se vació');
for (const m of fallos) console.error('FALLO:', m);
console.log(fallos.length ? 'RESULTADO: FALLO' : 'RESULTADO: OK');
process.exit(fallos.length ? 1 : 0);
