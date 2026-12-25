import * as THREE from 'three';
import { Building, MapData } from '../map/MapData';
import { hash01 } from './colors';
import { materialFachadas } from './fachadas/atlas';
import { Fachadas, generarFachadas, Propio } from './fachadas/generar';

/** Distancia (m) a partir de la cual dejan de dibujarse galerías, balcones y toldos. */
const DETALLE_HASTA = 320;

/** Altura en metros: la de OSM si existe; si no, un valor por defecto con variación determinista. */
export function buildingHeight(b: Building): number {
  if (b.height) return Math.max(2.5, b.height);
  const area = (b.maxX - b.minX) * (b.maxY - b.minY);
  if (area < 40) return 3; // casetas
  return 4 + hash01(b.id) * 6; // 4–10 m (1–3 pisos), típico del casco viejo
}

/**
 * Todos los edificios que no están modelados a mano (y las caras sin fachada de los que sí), vestidos por el generador
 * y fusionados por sectores: un solo material, pocas draw calls y frustum culling por sector.
 */
export function createBuildings(map: MapData, propios: Map<number, Propio> = new Map()): Omit<Fachadas, 'sectores'> & { group: THREE.Group; actualizar(x: number, z: number): void } {
  const { sectores, ...f } = generarFachadas(map, buildingHeight, propios); // los lienzos (arrays grandes) se sueltan al salir
  const material = materialFachadas();
  const group = new THREE.Group();
  const detalles: { mesh: THREE.Mesh; x: number; z: number }[] = [];
  for (const s of sectores) {
    for (const lienzo of [s.base, s.detalle]) {
      if (lienzo.vacio) continue;
      const mesh = new THREE.Mesh(lienzo.geometria(), material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      if (lienzo === s.detalle) detalles.push({ mesh, x: s.x, z: s.z });
    }
  }
  const actualizar = (x: number, z: number) => {
    for (const d of detalles) d.mesh.visible = Math.hypot(d.x - x, d.z - z) < DETALLE_HASTA;
  };
  return { ...f, group, actualizar };
}
