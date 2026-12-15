import { facadeBuilding } from './generic';

/**
 * Shopping Bolívar (OSM way 302774766), este de la plaza. Sin foto rectificable (solo tomas nocturnas
 * parciales): arcada en planta baja y planta alta salmón con ventanas de arco, según fotos de referencia.
 */
export const shoppingBolivar = facadeBuilding({
  id: 302774766,
  name: 'Shopping Bolívar',
  height: 11,
  floors: 3,
  wall: '#e7a487',
  trim: '#f1ddd0',
  windowFrame: '#f4ebe2',
  glass: '#3b2a28',
  windows: 'arch',
  balconyColor: '#2a2a2a',
  arcade: { height: 4.2 },
  tileRoof: { color: '#a8432a', rise: 2.2 },
});
