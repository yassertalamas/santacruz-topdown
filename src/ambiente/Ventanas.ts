import * as THREE from 'three';
import { AMBIENTE } from '../config/ambiente';

export interface Ventana { x: number; y: number; z: number; yaw: number; color: number; /** tamaño del vidrio (m) */ w: number; h: number }

/** Todas las ventanas encendidas cerca de `centro`, en una sola malla instanciada (una draw call). Visible solo de noche. */
export class Ventanas {
  readonly mesh: THREE.InstancedMesh;
  readonly total: number;
  private readonly mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0, depthWrite: false });

  /** `ventanas`: las que dibujó el generador de fachadas; se descartan las lejanas y las que quedarían tapadas. */
  constructor(ventanas: Ventana[], centro: [number, number], libre?: (x: number, z: number) => boolean) {
    const V = AMBIENTE.ventanas;
    const todas = ventanas.filter((w) => Math.hypot(w.x - centro[0], w.z - centro[1]) <= V.alcance && (!libre || libre(w.x, w.z)));
    this.total = todas.length;
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(V.ancho, V.alto), this.mat, Math.max(1, todas.length));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), escala = new THREE.Vector3(), c = new THREE.Color();
    todas.forEach((w, i) => {
      m.compose(new THREE.Vector3(w.x, w.y, w.z), q.setFromEuler(e.set(0, w.yaw, 0)), escala.set(w.w / V.ancho, w.h / V.alto, 1));
      this.mesh.setMatrixAt(i, m); this.mesh.setColorAt(i, c.set(V.colores[w.color]));
    });
    this.mesh.count = todas.length; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 3;
  }

  update(luces: number): void { this.mat.opacity = luces; this.mesh.visible = luces > 0.02 && this.total > 0; }
}
