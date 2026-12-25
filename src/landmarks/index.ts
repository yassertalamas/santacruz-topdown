import * as THREE from 'three';
import { Building, MapData } from '../map/MapData';
import { catedral } from './Catedral';
import { casaCultura } from './casaCultura';
import { casaGobierno } from './casaGobierno';
import { clubSocial } from './clubSocial';
import { createComercios, Puesto } from './comercios';
import { createFeria, FeriaInfo } from './feria';
import { edificioArgentina } from './edificioArgentina';
import { Ctx, Landmark } from './kit';
import { minorLandmarks } from './minor';
import { manzanaUno } from './manzanaUno';
import { createPlaza } from './plaza';
import { shoppingBolivar } from './shoppingBolivar';
import { PLAZA } from '../config/plaza';
import { createMobiliario } from '../plaza/mobiliario';
import { Seat } from '../plaza/layout';
import { Solid } from '../physics/CollisionWorld';
import type { Propio } from '../world/fachadas/generar';

/** Edificios modelados a mano (el resto del mapa se extruye genéricamente). */
const LANDMARKS: Landmark[] = [catedral, casaCultura, casaGobierno, clubSocial, shoppingBolivar, edificioArgentina, manzanaUno, ...minorLandmarks];

export interface LandmarkSet {
  group: THREE.Group;
  /** ids OSM que ya no deben extruirse de forma genérica */
  replaced: Set<number>;
  /** lo que cada edificio modelado ya trae vestido (para el generador de fachadas) */
  propios: Map<number, Propio>;
  /** altura de cada landmark (m), para la cámara */
  heights: Map<number, number>;
  /** Colisión extra de la plaza: troncos y mobiliario. */
  solids: Solid[];
  /** Puntos de asiento de la plaza (bancos, lustrar, ajedrez) para los NPCs. */
  seats: Seat[];
  /** Puestos de comida donde se puede comprar. */
  puestos: Puesto[];
  /** Feria del patio de la Manzana Uno (null si falla): puntos donde se ponen vendedores, curiosos y bailarines. */
  feria: FeriaInfo | null;
}

export function createLandmarks(map: MapData): LandmarkSet {
  const ctx: Ctx = { plaza: map.plaza, plazaCenter: map.plazaCenter };
  const byId = new Map<number, Building>(map.buildings.map((b) => [b.id, b]));
  const group = new THREE.Group();
  const replaced = new Set<number>();
  const heights = new Map<number, number>();
  const propios = new Map<number, Propio>();
  const extra: Solid[] = [];
  for (const lm of LANDMARKS) {
    const b = byId.get(lm.id);
    if (!b) { console.warn(`[landmarks] OSM ${lm.id} (${lm.name}) no está en los datos`); continue; }
    try {
      group.add(lm.build(b, ctx));
      replaced.add(lm.id); heights.set(lm.id, lm.height);
      propios.set(lm.id, lm.propio?.(b, ctx) ?? { completo: true });
      if (lm.solids) extra.push(...lm.solids(b));
    } catch (e) {
      console.warn(`[landmarks] fallo al construir ${lm.name}`, e);
    }
  }
  let solids: Solid[] = extra, seats: Seat[] = [];
  try {
    group.add(createPlaza(map));
    const mob = createMobiliario(PLAZA.monumento);
    group.add(mob.group); solids = [...solids, ...mob.solids]; seats = mob.seats;
  } catch (e) { console.warn('[landmarks] fallo al construir la plaza', e); }
  let puestos: Puesto[] = [];
  try {
    const c = createComercios(map);
    group.add(c.group); solids = [...solids, ...c.solids]; puestos = c.puestos;
  } catch (e) { console.warn('[landmarks] fallo al construir los puestos', e); }
  let feria: FeriaInfo | null = null;
  try {
    feria = createFeria(map);
    if (feria) { group.add(feria.group); solids = [...solids, ...feria.solids]; }
  } catch (e) { console.warn('[landmarks] fallo al construir la feria', e); }
  return { group, replaced, propios, heights, solids, seats, puestos, feria };
}
