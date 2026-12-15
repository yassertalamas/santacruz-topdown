/**
 * Descarga UNA vez calles, edificios y parques del casco viejo de Santa Cruz
 * (dentro del Primer Anillo) desde Overpass y los guarda en public/data/centro.geojson.
 * Uso: npm run fetch-osm
 *
 * Datos © OpenStreetMap contributors, licencia ODbL.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

// Bbox [sur, oeste, norte, este].
// OSM no tiene una vía única "Primer Anillo" (solo la ciclovía "Primer Anillo", ~48 tramos,
// cuyos tramos abarcan lat -17.7976..-17.7746, lon -63.1889..-63.1714). Se usa esa extensión
// más ~170 m de margen para incluir las avenidas del anillo completas.
export const BBOX = { south: -17.799, west: -63.1905, north: -17.773, east: -63.17 };
// Way OSM 440254832 "Plaza 24 de Septiembre" (verificado vía Overpass).
const PLAZA_WAY_ID = 440254832;
const OUT = 'public/data/centro.geojson';

const ENDPOINTS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];

const b = `${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east}`;
const QUERY = `[out:json][timeout:120];
(
  way["highway"](${b});
  way["building"](${b});
  relation["building"](${b});
  way["leisure"~"^(park|garden)$"](${b});
);
out geom;`;

type Pt = { lat: number; lon: number };
interface OsmWay {
  type: 'way';
  id: number;
  tags?: Record<string, string>;
  geometry?: Pt[];
}
interface OsmRelation {
  type: 'relation';
  id: number;
  tags?: Record<string, string>;
  members?: { type: string; role: string; geometry?: Pt[] }[];
}

async function query(): Promise<(OsmWay | OsmRelation)[]> {
  for (let round = 1; round <= 3; round++) {
    const res = await queryOnce();
    if (res) return res;
    console.warn(`Ronda ${round} sin éxito; reintentando en 15 s...`);
    await new Promise((r) => setTimeout(r, 15_000));
  }
  throw new Error('Ningún endpoint de Overpass respondió');
}

async function queryOnce(): Promise<(OsmWay | OsmRelation)[] | null> {
  for (const url of ENDPOINTS) {
    try {
      console.log(`Consultando ${url} ...`);
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'santacruz-topdown-fetch/0.1',
        },
        body: 'data=' + encodeURIComponent(QUERY),
        signal: AbortSignal.timeout(150_000),
      });
      const text = await res.text();
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (JSON.parse(text).elements as (OsmWay | OsmRelation)[]).filter((e) => e.type === 'way' || e.type === 'relation');
    } catch (e) {
      console.warn(`  falló: ${(e as Error).message}`);
    }
  }
  return null;
}

/** Une segmentos de way (por extremos coincidentes) hasta formar anillos cerrados. Descarta los abiertos. */
function assembleRings(segments: Pt[][]): Pt[][] {
  const same = (a: Pt, b: Pt) => a.lat === b.lat && a.lon === b.lon;
  const pool = segments.filter((sgm) => sgm.length >= 2).map((sgm) => sgm.slice());
  const rings: Pt[][] = [];
  while (pool.length) {
    const cur = pool.pop()!;
    let progress = true;
    while (progress && !same(cur[0], cur[cur.length - 1])) {
      progress = false;
      for (let i = 0; i < pool.length; i++) {
        const c = pool[i];
        const end = cur[cur.length - 1];
        if (same(c[0], end)) cur.push(...c.slice(1));
        else if (same(c[c.length - 1], end)) cur.push(...c.slice(0, -1).reverse());
        else continue;
        pool.splice(i, 1);
        progress = true;
        break;
      }
    }
    if (cur.length >= 4 && same(cur[0], cur[cur.length - 1])) rings.push(cur);
  }
  return rings;
}

function pointInRing(pt: Pt, ring: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], c = ring[j];
    if (a.lat > pt.lat !== c.lat > pt.lat && pt.lon < ((c.lon - a.lon) * (pt.lat - a.lat)) / (c.lat - a.lat) + a.lon) inside = !inside;
  }
  return inside;
}

const NON_ROAD = new Set(['proposed', 'construction', 'bus_stop', 'platform', 'elevator', 'corridor']);
const r6 = (n: number) => Math.round(n * 1e6) / 1e6;

const ways = await query();
const features: object[] = [];
const counts = { highway: 0, building: 0, buildingFromRelations: 0, relationsSkipped: 0, park: 0 };

/** Altura/niveles OSM (height="12", "12 m", building:levels="3"). */
function buildingProps(t: Record<string, string> | undefined): Record<string, unknown> {
  const num = (v?: string) => {
    const n = v ? parseFloat(v.replace(',', '.')) : NaN;
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };
  return { kind: 'building', height: num(t?.height), levels: num(t?.['building:levels']) };
}

const toCoords = (ring: Pt[]) => ring.map((p) => [r6(p.lon), r6(p.lat)]);

for (const el of ways) {
  if (el.type === 'relation') {
    // Edificios multipolígono: anillos exteriores (outer) con huecos interiores (inner).
    const members = (el.members ?? []).filter((m) => m.type === 'way' && m.geometry);
    const outers = assembleRings(members.filter((m) => m.role !== 'inner').map((m) => m.geometry!));
    const inners = assembleRings(members.filter((m) => m.role === 'inner').map((m) => m.geometry!));
    if (!outers.length) { counts.relationsSkipped++; continue; }
    for (const outer of outers) {
      const holes = inners.filter((h) => pointInRing(h[0], outer));
      features.push({
        type: 'Feature', id: el.id, properties: { ...buildingProps(el.tags), relation: true },
        geometry: { type: 'Polygon', coordinates: [toCoords(outer), ...holes.map(toCoords)] },
      });
      counts.buildingFromRelations++;
    }
    continue;
  }
  const w = el;
  const t = w.tags ?? {};
  const g = w.geometry;
  if (!g || g.length < 2) continue;
  const coords = g.map((p) => [r6(p.lon), r6(p.lat)]);
  const closed = g.length >= 4 && g[0].lat === g[g.length - 1].lat && g[0].lon === g[g.length - 1].lon;

  if (t.building && closed) {
    features.push({ type: 'Feature', id: w.id, properties: buildingProps(t), geometry: { type: 'Polygon', coordinates: [coords] } });
    counts.building++;
  } else if (t.leisure && closed) {
    features.push({
      type: 'Feature', id: w.id,
      properties: { kind: w.id === PLAZA_WAY_ID ? 'plaza' : 'park', name: t.name },
      geometry: { type: 'Polygon', coordinates: [coords] },
    });
    counts.park++;
  } else if (t.highway && !NON_ROAD.has(t.highway)) {
    features.push({
      type: 'Feature', id: w.id,
      properties: { kind: 'road', highway: t.highway, name: t.name, oneway: t.oneway === 'yes' || undefined },
      geometry: { type: 'LineString', coordinates: coords },
    });
    counts.highway++;
  }
}

if (!features.some((f) => (f as { properties: { kind: string } }).properties.kind === 'plaza')) {
  throw new Error('No se encontró la Plaza 24 de Septiembre en la respuesta');
}

const geojson = {
  type: 'FeatureCollection',
  metadata: {
    attribution: '© OpenStreetMap contributors (ODbL)',
    generated: new Date().toISOString(),
    bbox: BBOX,
    plazaWayId: PLAZA_WAY_ID,
  },
  features,
};

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(geojson));
console.log(`OK → ${OUT}`, counts);
