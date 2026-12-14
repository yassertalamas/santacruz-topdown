/** Escala del mundo: metros reales por píxel. Menor = más detalle y mapa más grande. */
export const METERS_PER_PIXEL = 0.5;

/** Tamaño (px) de cada chunk de textura pre-renderizada. */
export const CHUNK_SIZE = 1024;

/** Ancho de calzada en metros según tipo de vía OSM. */
export const ROAD_WIDTH_M: Record<string, number> = {
  motorway: 16, motorway_link: 8, trunk: 16, trunk_link: 8,
  primary: 14, primary_link: 8, secondary: 12, secondary_link: 7,
  tertiary: 10, tertiary_link: 6, unclassified: 7, residential: 8,
  living_street: 6, service: 5, pedestrian: 6, track: 3,
  footway: 2, path: 2, cycleway: 2.5, steps: 2, bridleway: 2,
};
export const DEFAULT_ROAD_WIDTH_M = 6;

export const COLORS = {
  ground: '#566b3e',
  roadCasing: '#34353a',
  road: '#5d5e64',
  roadMinor: '#7a7a7c',
  footway: '#b9a77f',
  building: '#9a8472',
  buildingEdge: '#5e4d40',
  park: '#6f9a4f',
  plaza: '#86b560',
  plazaEdge: '#3f6a2d',
};
