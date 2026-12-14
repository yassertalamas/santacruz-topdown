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
  way["leisure"~"^(park|garden)$"](${b});
);
out geom tags;`;

interface OsmWay {
  type: 'way';
  id: number;
  tags?: Record<string, string>;
  geometry?: { lat: number; lon: number }[];
}

async function query(): Promise<OsmWay[]> {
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
      return (JSON.parse(text).elements as OsmWay[]).filter((e) => e.type === 'way');
    } catch (e) {
      console.warn(`  falló: ${(e as Error).message}`);
    }
  }
  throw new Error('Ningún endpoint de Overpass respondió');
}

const NON_ROAD = new Set(['proposed', 'construction', 'bus_stop', 'platform', 'elevator', 'corridor']);
const r6 = (n: number) => Math.round(n * 1e6) / 1e6;

const ways = await query();
const features: object[] = [];
const counts = { highway: 0, building: 0, park: 0 };

for (const w of ways) {
  const t = w.tags ?? {};
  const g = w.geometry;
  if (!g || g.length < 2) continue;
  const coords = g.map((p) => [r6(p.lon), r6(p.lat)]);
  const closed = g.length >= 4 && g[0].lat === g[g.length - 1].lat && g[0].lon === g[g.length - 1].lon;

  if (t.building && closed) {
    features.push({ type: 'Feature', id: w.id, properties: { kind: 'building' }, geometry: { type: 'Polygon', coordinates: [coords] } });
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
