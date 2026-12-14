import { DEFAULT_ROAD_WIDTH_M, METERS_PER_PIXEL, ROAD_WIDTH_M } from './config';
import { Bbox, Projection } from './projection';

/** Puntos aplanados [x0, y0, x1, y1, ...] en píxeles del mundo. */
export interface Road { highway: string; name?: string; width: number; pts: number[] }
export interface Polygon { pts: number[]; holes?: number[][]; minX: number; minY: number; maxX: number; maxY: number }
export interface Park extends Polygon { name?: string }

interface GeoFeature {
  properties: { kind: 'road' | 'building' | 'park' | 'plaza'; highway?: string; name?: string };
  geometry: { type: 'LineString' | 'Polygon'; coordinates: number[][] | number[][][] };
}
interface GeoJson { metadata: { bbox: Bbox }; features: GeoFeature[] }

export class MapData {
  readonly width: number;
  readonly height: number;
  readonly roads: Road[] = [];
  readonly buildings: Polygon[] = [];
  readonly parks: Park[] = [];
  plaza!: Park;
  plazaCenter: [number, number] = [0, 0];

  constructor(geo: GeoJson) {
    const proj = new Projection(geo.metadata.bbox);
    this.width = proj.width;
    this.height = proj.height;

    const flat = (ring: number[][]): number[] => ring.flatMap(([lon, lat]) => proj.project(lon, lat));
    const poly = (pts: number[]): Polygon => {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (let i = 0; i < pts.length; i += 2) {
        minX = Math.min(minX, pts[i]); maxX = Math.max(maxX, pts[i]);
        minY = Math.min(minY, pts[i + 1]); maxY = Math.max(maxY, pts[i + 1]);
      }
      return { pts, minX, minY, maxX, maxY };
    };

    for (const f of geo.features) {
      const { kind, highway, name } = f.properties;
      if (kind === 'road') {
        const wm = ROAD_WIDTH_M[highway ?? ''] ?? DEFAULT_ROAD_WIDTH_M;
        this.roads.push({ highway: highway ?? '', name, width: wm / METERS_PER_PIXEL, pts: flat(f.geometry.coordinates as number[][]) });
      } else {
        const rings = f.geometry.coordinates as number[][][];
        const p = poly(flat(rings[0]));
        if (rings.length > 1) p.holes = rings.slice(1).map(flat);
        if (kind === 'building') this.buildings.push(p);
        else if (kind === 'plaza') this.plaza = { ...p, name };
        else this.parks.push({ ...p, name });
      }
    }
    if (!this.plaza) throw new Error('Falta la Plaza 24 de Septiembre en los datos');
    this.plazaCenter = [(this.plaza.minX + this.plaza.maxX) / 2, (this.plaza.minY + this.plaza.maxY) / 2];
  }
}
