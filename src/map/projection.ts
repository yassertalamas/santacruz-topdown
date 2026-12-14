import { METERS_PER_PIXEL } from './config';

export interface Bbox { south: number; west: number; north: number; east: number }

const M_PER_DEG_LAT = 110574;
const M_PER_DEG_LON_EQ = 111320;

/** Proyección local equirectangular: origen = esquina noroeste del bbox, y hacia abajo. */
export class Projection {
  readonly width: number;
  readonly height: number;
  private readonly kx: number;
  private readonly ky: number;

  constructor(private readonly bbox: Bbox, mpp = METERS_PER_PIXEL) {
    const lat0 = ((bbox.south + bbox.north) / 2) * (Math.PI / 180);
    this.kx = (M_PER_DEG_LON_EQ * Math.cos(lat0)) / mpp;
    this.ky = M_PER_DEG_LAT / mpp;
    this.width = Math.ceil((bbox.east - bbox.west) * this.kx);
    this.height = Math.ceil((bbox.north - bbox.south) * this.ky);
  }

  project(lon: number, lat: number): [number, number] {
    return [(lon - this.bbox.west) * this.kx, (this.bbox.north - lat) * this.ky];
  }
}
