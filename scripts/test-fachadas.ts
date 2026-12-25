/**
 * Prueba headless de las fachadas: npm run test:fachadas
 *  1. Ningún edificio tiene una pared lisa hacia la calle: cada punto de pared que mira a una calzada tiene una puerta,
 *     ventana o vidriera dibujada cerca. Se mide sobre la geometría generada, no sobre lo que el generador dice haber hecho.
 *  2. Los horcones de las galerías no quedan en la calzada, dentro de un edificio ni en la plaza, y dejan paso detrás.
 *  3. Vecinos: no comparten color de muro.
 */
import { readFileSync } from 'node:fs';
import { createLandmarks } from '../src/landmarks';
import { Building, MapData } from '../src/map/MapData';
import { CollisionWorld, solidsFromBuildings } from '../src/physics/CollisionWorld';
import { PLAYER_RADIUS } from '../src/player/PlayerController';
import { buildingHeight } from '../src/world/BuildingsMesh';
import { UV } from '../src/world/fachadas/atlas';
import { dentroAnillo, Entorno } from '../src/world/fachadas/entorno';
import { colorearSinRepetir } from '../src/world/fachadas/estilo';
import { generarFachadas } from '../src/world/fachadas/generar';

const nada: unknown = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : nada), apply: () => nada, set: () => true });
const elemento = () => ({ width: 0, height: 0, style: {}, getContext: () => nada, addEventListener() {}, removeEventListener() {}, set src(_v: string) {} });
(globalThis as Record<string, unknown>).document = { createElement: elemento, createElementNS: elemento };

let failed = false;
const fail = (m: string) => { failed = true; console.error('FALLO:', m); };

const map = new MapData(JSON.parse(readFileSync('public/data/centro.geojson', 'utf8')), 1);
const lm = createLandmarks(map);
const f = generarFachadas(map, buildingHeight, lm.propios);
const entorno = new Entorno(map);

// vértices de puertas/ventanas (UV en las dos primeras filas del atlas), en una rejilla
const vanos = new Map<string, [number, number, number][]>();
const esVano = (v: number) => v > UV.baja.puertaMadera[1] - 1e-4;
for (const s of f.sectores) {
  const g = s.base.geometria(), p = g.attributes.position.array, uv = g.attributes.uv.array;
  for (let i = 0, j = 0; i < p.length; i += 3, j += 2) {
    if (!esVano(uv[j + 1])) continue;
    const k = `${Math.floor(p[i] / 8)}_${Math.floor(p[i + 2] / 8)}`;
    (vanos.get(k) ?? vanos.set(k, []).get(k)!).push([p[i], p[i + 1], p[i + 2]]);
  }
}
const hayVano = (x: number, z: number, nx: number, nz: number) => {
  for (let cx = Math.floor((x - 3) / 8); cx <= Math.floor((x + 3) / 8); cx++) for (let cz = Math.floor((z - 3) / 8); cz <= Math.floor((z + 3) / 8); cz++) {
    for (const [px, py, pz] of vanos.get(`${cx}_${cz}`) ?? []) {
      const perp = (px - x) * nx + (pz - z) * nz, largo = Math.abs((px - x) * nz - (pz - z) * nx);
      if (py < 4.5 && perp > -0.05 && perp < 0.25 && largo < 2.6) return true;
    }
  }
  return false;
};
const haciaCalle = (x: number, z: number, nx: number, nz: number) => {
  for (let t = 0.45; t < 25; t += 0.5) {
    if (entorno.ocupado(x + nx * t, z + nz * t)) return false;
    if (entorno.hastaCalle(x + nx * t, z + nz * t) <= 0) return true;
  }
  return false;
};

/** Puntos (cada 2 m) de las paredes exteriores que miran a una calle. */
function paredesACalle(b: Building): { x: number; z: number; nx: number; nz: number; len: number }[] {
  const p = b.pts, out: { x: number; z: number; nx: number; nz: number; len: number }[] = [];
  for (let i = 0; i + 3 < p.length; i += 2) {
    const [ax, az, bx, bz] = [p[i], p[i + 1], p[i + 2], p[i + 3]], len = Math.hypot(bx - ax, bz - az);
    if (len < 2) continue;
    let nx = (bz - az) / len, nz = -(bx - ax) / len;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    if (dentroAnillo(mx + nx * 0.05, mz + nz * 0.05, p)) { nx = -nx; nz = -nz; }
    const n = Math.max(1, Math.round(len / 2));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      if (haciaCalle(x, z, nx, nz)) out.push({ x, z, nx, nz, len });
    }
  }
  return out;
}

let conCalle = 0, lisos = 0, puntos = 0, sinVano = 0, aMano = 0;
const ejemplos: string[] = [];
for (const b of map.buildings) {
  const paredes = paredesACalle(b);
  if (!paredes.length) continue;
  conCalle++;
  const propio = lm.propios.get(b.id);
  if (propio?.completo) { aMano++; continue; }
  const malas = paredes.filter((q) => {
    if (propio?.frentes?.some((fr) => q.nx * fr.nx + q.nz * fr.nz > 0.98 && Math.hypot(q.x - fr.cx, q.z - fr.cz) < fr.len / 2 + 0.6)) return false;
    return !hayVano(q.x, q.z, q.nx, q.nz);
  });
  puntos += paredes.length; sinVano += malas.length;
  if (malas.length) { lisos++; if (ejemplos.length < 8) ejemplos.push(`${b.id} (${malas[0].x.toFixed(0)}, ${malas[0].z.toFixed(0)}) pared de ${malas[0].len.toFixed(1)} m`); }
}
const c = f.cuenta;
console.log(`edificios: ${c.edificios}; vestidos por el generador: ${c.vestidos}; modelados a mano: ${c.propios}; fallidos: ${c.fallidos.length}`);
console.log(`dan a una calle: ${conCalle} (${aMano} vestidos enteros a mano); puntos de pared comprobados: ${puntos}; sin vano: ${sinVano}`);
console.log(`EDIFICIOS CON FACHADA LISA HACIA LA CALLE: ${lisos}`);
if (ejemplos.length) console.log('  ' + ejemplos.join('\n  '));
if (lisos) fail(`${lisos} edificios tienen paredes lisas hacia la calle`);
if (c.vestidos + c.propios !== c.edificios) fail('hay edificios sin vestir');
for (const x of c.fallidos) console.log(`  fallido ${x.id}: ${x.motivo}`);
const tris = f.sectores.reduce((n, s) => n + (s.base.geometria().attributes.position.count + (s.detalle.vacio ? 0 : s.detalle.geometria().attributes.position.count)) / 3, 0);
console.log(`triángulos: ${(tris / 1000).toFixed(0)} mil en ${f.sectores.length} sectores; galerías: ${c.galerias}; locales: ${c.locales}; ventanas encendidas: ${f.ventanas.length}`);

// 2
{
  for (const h of f.horcones) {
    if (entorno.hastaCalle(h.x, h.z) < 0.15) fail(`horcón en la calzada (${h.x.toFixed(1)}, ${h.z.toFixed(1)})`);
    if (entorno.ocupado(h.x, h.z)) fail(`horcón dentro de un edificio (${h.x.toFixed(1)}, ${h.z.toFixed(1)})`);
    if (entorno.enPlaza(h.x, h.z)) fail(`horcón en la plaza (${h.x.toFixed(1)}, ${h.z.toFixed(1)})`);
    if (h.hueco < 1) fail(`galería sin paso detrás del horcón (${h.hueco.toFixed(2)} m)`);
  }
  // los horcones no cierran ningún paso: alrededor de la plaza se llega a los mismos sitios con y sin ellos
  const base = [...solidsFromBuildings(map.buildings, () => 8), ...lm.solids];
  const sin = new CollisionWorld(base.map((s) => ({ ...s, stamp: 0 })), map.width, map.height);
  const con = new CollisionWorld([...base, ...f.solids], map.width, map.height);
  const [cx, cz] = map.plazaCenter, R = 200, paso = 0.5, N = (2 * R) / paso;
  const llenar = (w: CollisionWorld) => {
    const visto = new Uint8Array(N * N), cola = [(N / 2) * N + N / 2];
    visto[cola[0]] = 1;
    for (let q = 0; q < cola.length; q++) {
      const k = cola[q], i = k % N, j = Math.floor(k / N);
      for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
        if (a < 0 || b < 0 || a >= N || b >= N || visto[b * N + a] || w.collides(cx - R + a * paso, cz - R + b * paso, PLAYER_RADIUS)) continue;
        visto[b * N + a] = 1; cola.push(b * N + a);
      }
    }
    return visto;
  };
  const A = llenar(sin), B = llenar(con);
  let perdidas = 0;
  for (let k = 0; k < N * N; k++) if (A[k] && !B[k] && !con.collides(cx - R + (k % N) * paso, cz - R + Math.floor(k / N) * paso, PLAYER_RADIUS)) perdidas++;
  console.log(`horcones: ${f.horcones.length}; celdas que dejan de ser alcanzables cerca de la plaza: ${perdidas}`);
  if (perdidas > 20) fail(`los horcones cierran pasos (${perdidas} celdas)`);
}

// 3
{
  const col = colorearSinRepetir(map.buildings);
  let pares = 0, iguales = 0;
  for (let i = 0; i < map.buildings.length; i++) for (let j = i + 1; j < map.buildings.length; j++) {
    const a = map.buildings[i], b = map.buildings[j];
    if (a.minX - 3 > b.maxX || a.maxX + 3 < b.minX || a.minY - 3 > b.maxY || a.maxY + 3 < b.minY) continue;
    pares++;
    if (col.get(a.id) === col.get(b.id)) iguales++;
  }
  console.log(`vecinos: ${pares} pares, ${iguales} con el mismo color`);
  if (iguales > pares * 0.01) fail(`demasiados vecinos iguales (${iguales})`);
}

console.log(failed ? 'RESULTADO: FALLA' : 'RESULTADO: OK');
process.exit(failed ? 1 : 0);
