import { DEFAULT_ROAD_WIDTH_M, METERS_PER_PIXEL, ROAD_WIDTH_M } from './config';
import { Bbox, Projection } from './projection';

/** Puntos aplanados [x0, y0, x1, y1, ...] en píxeles del mundo. */
export interface Road { id?: number; highway: string; name?: string; width: number; pts: number[]; /** OSM oneway=yes: el sentido es el del dibujo de la vía. */ oneway?: boolean }
export interface Polygon { pts: number[]; holes?: number[][]; minX: number; minY: number; maxX: number; maxY: number }
export interface Park extends Polygon { name?: string }
/** Edificio con id OSM y altura (m) solo si OSM la trae vía `height` o `building:levels`. */
export interface Building extends Polygon { id: number; height?: number }

interface GeoFeature {
  id?: number;
  properties: { kind: 'road' | 'building' | 'park' | 'plaza'; highway?: string; name?: string; height?: number; levels?: number; oneway?: boolean };
  geometry: { type: 'LineString' | 'Polygon'; coordinates: number[][] | number[][][] };
}
interface GeoJson { metadata: { bbox: Bbox }; features: GeoFeature[] }

export class MapData {
  readonly width: number;
  readonly height: number;
  readonly roads: Road[] = [];
  readonly buildings: Building[] = [];
  readonly parks: Park[] = [];
  plaza!: Park;
  plazaCenter: [number, number] = [0, 0];

  /** @param mpp metros por unidad de salida (2D: píxeles = 0.5 m; 3D: 1 = metros). */
  constructor(geo: GeoJson, mpp = METERS_PER_PIXEL) {
    const proj = new Projection(geo.metadata.bbox, mpp);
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
      const { kind, highway, name, height, levels, oneway } = f.properties;
      if (kind === 'road') {
        const wm = ROAD_WIDTH_M[highway ?? ''] ?? DEFAULT_ROAD_WIDTH_M;
        this.roads.push({ id: f.id, highway: highway ?? '', name, oneway, width: wm / mpp, pts: flat(f.geometry.coordinates as number[][]) });
      } else {
        const rings = f.geometry.coordinates as number[][][];
        const p = poly(flat(rings[0]));
        if (rings.length > 1) p.holes = rings.slice(1).map(flat);
        if (kind === 'building') this.buildings.push({ ...p, id: f.id ?? 0, height: height ?? (levels ? levels * 3 : undefined) });
        else if (kind === 'plaza') this.plaza = { ...p, name };
        else this.parks.push({ ...p, name });
      }
    }
    if (!this.plaza) throw new Error('Falta la Plaza 24 de Septiembre en los datos');
    this.plazaCenter = [(this.plaza.minX + this.plaza.maxX) / 2, (this.plaza.minY + this.plaza.maxY) / 2];
  }
}
