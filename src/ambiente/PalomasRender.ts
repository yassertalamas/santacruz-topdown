import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Palomas } from './Palomas';

const caja = (w: number, h: number, d: number, x: number, y: number, z: number, color: string) => {
  const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const c = new THREE.Color(color), n = g.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
};

/** Dibuja las palomas con dos InstancedMesh (cuerpo y alas), color plano low-poly. */
export class PalomasRender {
  readonly group = new THREE.Group();
  private readonly cuerpo: THREE.InstancedMesh;
  private readonly alas: THREE.InstancedMesh;
  private readonly o = new THREE.Object3D();
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();

  constructor(private readonly logica: Palomas) {
    const n = Math.max(1, logica.palomas.length);
    const cuerpo = mergeGeometries([
      caja(0.13, 0.12, 0.28, 0, 0.16, 0, '#8e939c'),      // torso
      caja(0.09, 0.09, 0.09, 0, 0.27, 0.15, '#6f7790'),   // cabeza
      caja(0.1, 0.06, 0.06, 0, 0.23, 0.11, '#4f8a74'),    // cuello iridiscente
      caja(0.03, 0.02, 0.05, 0, 0.26, 0.2, '#e0a030'),    // pico
      caja(0.09, 0.03, 0.14, 0, 0.17, -0.2, '#5a5f69'),   // cola
      caja(0.02, 0.1, 0.02, -0.035, 0.05, 0.02, '#c9667a'), // patas
      caja(0.02, 0.1, 0.02, 0.035, 0.05, 0.02, '#c9667a'),
    ])!;
    this.cuerpo = new THREE.InstancedMesh(cuerpo, new THREE.MeshLambertMaterial({ vertexColors: true }), n);
    this.alas = new THREE.InstancedMesh(caja(0.3, 0.015, 0.16, 0.15, 0, 0, '#7b808a'), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), n * 2);
    this.cuerpo.frustumCulled = this.alas.frustumCulled = false;
    this.group.add(this.cuerpo, this.alas);
  }

  /** `visible` = false las esconde (duermen de noche). */
  update(visible: boolean): void {
    this.group.visible = visible;
    if (!visible) return;
    const { o, m, q, e } = this;
    this.logica.palomas.forEach((p, i) => {
      const vuela = p.estado === 'vuela';
      const pitch = vuela ? -0.25 : p.picoteo * 0.7;
      o.position.set(p.x, p.y, p.z);
      o.rotation.set(pitch, p.yaw, 0, 'YXZ');
      o.scale.setScalar(1);
      o.updateMatrix();
      this.cuerpo.setMatrixAt(i, o.matrix);
      // alas: el hombro está en el cuerpo; abiertas y aleteando al volar, plegadas al caminar
      const ang = vuela ? Math.sin(p.aleteo) * 0.95 : -0.35, ancho = vuela ? 1 : 0.4;
      for (const lado of [1, -1]) {
        e.set(0, 0, lado * ang); q.setFromEuler(e);
        m.compose(new THREE.Vector3(lado * 0.06, 0.2, 0), q, new THREE.Vector3(lado * ancho, 1, 1));
        m.premultiply(o.matrix);
        this.alas.setMatrixAt(i * 2 + (lado > 0 ? 0 : 1), m);
      }
    });
    this.cuerpo.instanceMatrix.needsUpdate = this.alas.instanceMatrix.needsUpdate = true;
  }
}
