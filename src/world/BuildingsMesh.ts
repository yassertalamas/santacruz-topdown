import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Building } from '../map/MapData';
import { facadeColor, hash01 } from './colors';

const CHUNK_M = 256;

/** Altura en metros: la de OSM si existe; si no, un valor por defecto con variación determinista. */
export function buildingHeight(b: Building): number {
  if (b.height) return Math.max(2.5, b.height);
  const area = (b.maxX - b.minX) * (b.maxY - b.minY);
  if (area < 40) return 3; // casetas
  return 4 + hash01(b.id) * 6; // 4–10 m (1–3 pisos), típico del casco viejo
}

/** Convierte puntos aplanados [x,z,...] a Vector2 con y = -z (tras rotateX(-90°) vuelve a ser +z). */
function ring(pts: number[]): THREE.Vector2[] {
  const out: THREE.Vector2[] = [];
  for (let i = 0; i < pts.length; i += 2) out.push(new THREE.Vector2(pts[i], -pts[i + 1]));
  return out;
}

/**
 * Extruye cada polígono (con huecos) y fusiona los edificios por chunks espaciales:
 * pocas draw calls y frustum culling por chunk. Color por vértice: techo más oscuro que la fachada.
 */
export function createBuildings(buildings: Building[], exclude?: Set<number>): THREE.Group {
  const chunks = new Map<string, THREE.BufferGeometry[]>();

  for (const b of buildings) {
    if (exclude?.has(b.id)) continue; // modelado aparte en src/landmarks
    try {
      const shape = new THREE.Shape(ring(b.pts));
      for (const h of b.holes ?? []) shape.holes.push(new THREE.Path(ring(h)));
      const height = buildingHeight(b);
      const g = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
      g.rotateX(-Math.PI / 2);

      const wall = facadeColor(b.id);
      const roof = wall.clone().multiplyScalar(0.62);
      const n = g.attributes.position.count;
      const colors = new Float32Array(n * 3);
      for (const grp of g.groups) {
        const c = grp.materialIndex === 0 ? roof : wall; // 0 = tapas (techo), 1 = lados
        for (let v = grp.start; v < grp.start + grp.count; v++) c.toArray(colors, v * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      g.clearGroups();
      g.deleteAttribute('uv');

      const key = `${Math.floor((b.minX + b.maxX) / 2 / CHUNK_M)}_${Math.floor((b.minY + b.maxY) / 2 / CHUNK_M)}`;
      (chunks.get(key) ?? chunks.set(key, []).get(key)!).push(g);
    } catch {
      // polígono degenerado (auto-intersecciones en OSM): se omite
    }
  }

  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const group = new THREE.Group();
  for (const geoms of chunks.values()) {
    const merged = mergeGeometries(geoms, false);
    geoms.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
