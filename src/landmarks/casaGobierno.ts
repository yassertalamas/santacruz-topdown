import { facadeBuilding } from './generic';

/**
 * Casa de Gobierno (OSM way 405683326), norte de la plaza. Sin foto libre usable (la única de Commons está
 * tapada por palmeras y banderas): fachada procedural basada en fotos de referencia — cuatro plantas blancas
 * con ventanas pareadas con rejas, galería de arcos en la última planta, portal central con columnas,
 * frontón central y techos de teja.
 */
export const casaGobierno = facadeBuilding({
  id: 405683326,
  name: 'Casa de Gobierno',
  height: 16.5,
  floors: 4,
  wall: '#f3efe5',
  trim: '#e3ddcf',
  windowFrame: '#3c3a38',
  glass: '#26303a',
  windows: 'rect',
  bays: 9,
  groundH: 4.2,
  door: true,
  topGallery: true,
  portal: true,
  tileRoof: { color: '#b24a2d', rise: 2.6 },
  centerTower: { width: 7, rise: 3.2, roof: '#b24a2d' },
});
