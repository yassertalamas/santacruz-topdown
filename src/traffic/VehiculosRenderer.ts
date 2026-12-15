import * as THREE from 'three';
import { TRAFICO } from '../config/trafico';
import { Vehiculo } from './Vehiculo';

const CAPACIDAD = 64;

/**
 * Dibujo provisional de los vehículos (caja + cabina) con una malla instanciada por parte. Los modelos definitivos
 * (sedán, hatchback…, motos con conductor) sustituyen esto en el paso de modelos.
 */
export class VehiculosRenderer {
  private readonly cuerpo: THREE.InstancedMesh;
  private readonly cabina: THREE.InstancedMesh;
  private readonly d = new THREE.Object3D();
  private readonly col = new THREE.Color();

  constructor(scene: THREE.Scene) {
    const box = new THREE.BoxGeometry(1, 1, 1);
    this.cuerpo = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial({ flatShading: true }), CAPACIDAD);
    this.cabina = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial({ color: '#2a3340', flatShading: true }), CAPACIDAD);
    for (const m of [this.cuerpo, this.cabina]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; scene.add(m); }
  }

  actualizar(vs: readonly Vehiculo[]): void {
    const d = this.d, y0 = TRAFICO.carril.y;
    const n = Math.min(vs.length, CAPACIDAD);
    for (let i = 0; i < n; i++) {
      const v = vs[i];
      const hCuerpo = v.alto * 0.55, hCab = v.alto * 0.42;
      d.position.set(v.x, y0 + 0.3 + hCuerpo / 2, v.z); d.rotation.set(0, v.yaw, 0); d.scale.set(v.ancho, hCuerpo, v.largo);
      d.updateMatrix(); this.cuerpo.setMatrixAt(i, d.matrix); this.cuerpo.setColorAt(i, this.col.set(v.color));
      d.position.set(v.x, y0 + 0.3 + hCuerpo + hCab / 2, v.z); d.scale.set(v.ancho * 0.9, hCab, v.largo * (v.tipo === 'auto' ? 0.5 : 0.3));
      d.updateMatrix(); this.cabina.setMatrixAt(i, d.matrix);
    }
    this.cuerpo.count = this.cabina.count = n;
    this.cuerpo.instanceMatrix.needsUpdate = this.cabina.instanceMatrix.needsUpdate = true;
    if (this.cuerpo.instanceColor) this.cuerpo.instanceColor.needsUpdate = true;
  }
}
