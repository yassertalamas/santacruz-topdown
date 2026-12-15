import * as THREE from 'three';
import { Building, MapData } from '../map/MapData';
import { catedral } from './Catedral';
import { casaCultura } from './casaCultura';
import { casaGobierno } from './casaGobierno';
import { clubSocial } from './clubSocial';
import { edificioArgentina } from './edificioArgentina';
import { Ctx, Landmark } from './kit';
import { minorLandmarks } from './minor';
import { createPlaza } from './plaza';
import { shoppingBolivar } from './shoppingBolivar';

/** Edificios modelados a mano (el resto del mapa se extruye genéricamente). */
const LANDMARKS: Landmark[] = [catedral, casaCultura, casaGobierno, clubSocial, shoppingBolivar, edificioArgentina, ...minorLandmarks];

export interface LandmarkSet {
  group: THREE.Group;
  /** ids OSM que ya no deben extruirse de forma genérica */
  replaced: Set<number>;
  /** altura de cada landmark (m), para la cámara */
  heights: Map<number, number>;
}

export function createLandmarks(map: MapData): LandmarkSet {
  const ctx: Ctx = { plaza: map.plaza, plazaCenter: map.plazaCenter };
  const byId = new Map<number, Building>(map.buildings.map((b) => [b.id, b]));
  const group = new THREE.Group();
  const replaced = new Set<number>();
  const heights = new Map<number, number>();
  for (const lm of LANDMARKS) {
    const b = byId.get(lm.id);
    if (!b) { console.warn(`[landmarks] OSM ${lm.id} (${lm.name}) no está en los datos`); continue; }
    try {
      group.add(lm.build(b, ctx));
      replaced.add(lm.id); heights.set(lm.id, lm.height);
    } catch (e) {
      console.warn(`[landmarks] fallo al construir ${lm.name}`, e);
    }
  }
  try { group.add(createPlaza(map)); } catch (e) { console.warn('[landmarks] fallo al construir la plaza', e); }
  return { group, replaced, heights };
}
