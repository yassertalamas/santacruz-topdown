import { Landmark } from './kit';
import { facadeBuilding } from './generic';

/**
 * Edificios menores que dan a la plaza (todos a ≤ 30 m del borde). Se configuran como datos: color y estilo
 * tomados de las fotos de referencia (galerías con arcos blancas/crema al este, fachadas coloniales
 * ocres/blancas con techo de teja). Sin foto libre específica → fachada procedural.
 */
const cfg = [
  { id: 288266786, name: 'Oficinas junto a la Catedral', height: 9, floors: 2, wall: '#efe6d3', trim: '#d8c9a8', windows: 'rect' as const, tile: '#b24a2d' },
  { id: 403710473, name: 'Edificio Dr. Rómulo Herrera Justiniano', height: 14, floors: 4, wall: '#e9dfc8', trim: '#cfc2a4', windows: 'strip' as const },
  { id: 405682398, name: 'Comercio este 1 (galería)', height: 8, floors: 2, wall: '#efe7d6', trim: '#fbf6ea', windows: 'arch' as const, arcade: 4.0, tile: '#b24a2d' },
  { id: 326798553, name: 'Comercio este 2 (galería)', height: 8, floors: 2, wall: '#e9a98c', trim: '#f4e8dc', windows: 'arch' as const, arcade: 4.0, tile: '#a8432a' },
  { id: 302514269, name: 'Comercio este 3', height: 8, floors: 2, wall: '#f1ead9', trim: '#fff', windows: 'arch' as const, arcade: 4.0 },
  { id: 408586012, name: 'Comercio oeste', height: 7.5, floors: 2, wall: '#e6cf9f', trim: '#f4ecd6', windows: 'rect' as const },
  { id: 408580094, name: 'Comercio noroeste', height: 6, floors: 2, wall: '#ead7c4', trim: '#f6efe4', windows: 'rect' as const },
  { id: 440412488, name: 'Edificio René Moreno 44', height: 8, floors: 2, wall: '#efe7d8', trim: '#d9cdb7', windows: 'rect' as const, tile: '#b24a2d' },
];

export const minorLandmarks: Landmark[] = cfg.map((c) =>
  facadeBuilding({
    id: c.id, name: c.name, height: c.height, floors: c.floors, wall: c.wall, trim: c.trim, windows: c.windows,
    arcade: c.arcade ? { height: c.arcade } : undefined,
    tileRoof: c.tile ? { color: c.tile, rise: 1.8 } : undefined,
  }),
);
