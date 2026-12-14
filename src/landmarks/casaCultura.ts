import * as THREE from 'three';
import { Building } from '../map/MapData';
import { Ctx, Landmark, faceBox, facePlane, footprintPrism, lambert, mergeByMaterial, plazaFace } from './kit';
import { loadFacade } from './textures';

/**
 * Casa Municipal de Cultura "Raúl Otero Reiche" (OSM way 302936318), oeste de la plaza.
 * Fachada: foto real rectificada (Wikimedia Commons, ver ASSETS.md). La relación de aspecto de la foto
 * (1.416) fija la altura: 19 m de ancho → 13.4 m de alto (OSM dice 9 m; la foto muestra 2 plantas + ático).
 */
const ID = 302936318;
const ASPECT = 1.416;

export const casaCultura: Landmark = {
  id: ID,
  name: 'Casa Municipal de Cultura Raúl Otero Reiche',
  height: 13.4,
  build(b: Building, ctx: Ctx): THREE.Object3D {
    const g = new THREE.Group();
    const f = plazaFace(b, ctx);
    const H = f.len / ASPECT;
    g.add(footprintPrism(b, H, '#ebe8df', '#cfcabd'));

    const mat = new THREE.MeshBasicMaterial({ map: loadFacade(ID), color: '#f2f2f2' }); // sin iluminación: conserva el aspecto de la foto
    g.add(facePlane(f, 0, 1, 0, H, mat, 0.05));

    // cornisa/balaustrada remarcada y zócalo de mármol
    const trim = lambert('#f2efe8');
    g.add(faceBox(f, 0.5, 0.15, H - 0.25, f.len + 0.3, 0.45, 0.5, trim));
    g.add(faceBox(f, 0.5, 0.12, 0, f.len + 0.2, 0.5, 0.35, lambert('#c9c5bb')));
    return mergeByMaterial(g);
  },
};
