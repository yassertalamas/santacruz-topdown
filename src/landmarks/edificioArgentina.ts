import { facadeBuilding } from './generic';

/**
 * Edificio Argentina (OSM way 408580095, Calle Libertad), norte de la plaza: 6 niveles (20 m) según OSM.
 * No hay foto libre identificada con certeza (una toma de Commons de un edificio blanco moderno con
 * balcones curvos podría ser este, sin confirmar): fachada procedural moderna, blanca, con fajas de ventanas.
 */
export const edificioArgentina = facadeBuilding({
  id: 408580095,
  name: 'Edificio Argentina',
  height: 20,
  floors: 6,
  wall: '#f0eee8',
  trim: '#d9d6cd',
  windowFrame: '#4a4a48',
  glass: '#2b3a46',
  windows: 'strip',
  bays: 4,
  groundH: 4,
  door: false,
});
