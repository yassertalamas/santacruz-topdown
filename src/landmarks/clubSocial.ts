import { facadeBuilding } from './generic';

/**
 * Club Social 24 de Septiembre (OSM way 396637719, Libertad 21), oeste de la plaza. Foto de Commons en ángulo
 * muy cerrado (esquina), no rectificable: arcada de columnas blancas en planta baja y planta alta con ventanas
 * de arco enmarcadas en rojo con balcones de hierro, según la foto de referencia.
 */
export const clubSocial = facadeBuilding({
  id: 396637719,
  name: 'Club Social 24 de Septiembre',
  height: 10.5,
  floors: 2,
  wall: '#f6f1ea',
  trim: '#fbf8f2',
  windowFrame: '#a32424',
  glass: '#7d2323',
  windows: 'arch',
  bays: 7,
  balconyColor: '#1c1c1c',
  arcade: { height: 5.2 },
  tileRoof: { color: '#b24a2d', rise: 1.8 },
});
