import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Npc } from './Npc';

/**
 * Carritos de café de los vendedores (fotos): caja verde con ruedas, mango, termos blancos y pilas de vasitos.
 * Un InstancedMesh con color por vértice; cada carrito va delante de su vendedor, apoyado en el mango.
 */
function parte(g: THREE.BufferGeometry, color: string, x: number, y: number, z: number, rx = 0, rz = 0): THREE.BufferGeometry {
  g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z);
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g.index ? g.toNonIndexed() : g;
}

function carritoGeo(): THREE.BufferGeometry {
  const V = '#2f7a4a', V2 = '#25613b', B = '#f2f2ee', N = '#222428';
  const p: THREE.BufferGeometry[] = [];
  const box = (w: number, h: number, d: number, c: string, x: number, y: number, z: number) => p.push(parte(new THREE.BoxGeometry(w, h, d), c, x, y, z));
  box(0.62, 0.3, 0.7, V, 0, 0.5, 0); // caja
  box(0.66, 0.04, 0.74, V2, 0, 0.67, 0); // borde
  box(0.5, 0.1, 0.02, '#e8d9a8', 0, 0.5, 0.36); // cartel «Santa Cruz» (color plano)
  for (const sx of [-0.19, 0.19]) for (const sz of [-0.15, 0.15]) p.push(parte(new THREE.CylinderGeometry(0.075, 0.085, 0.3, 6), B, sx, 0.84, sz)); // termos
  p.push(parte(new THREE.CylinderGeometry(0.045, 0.06, 0.3, 6), B, 0, 0.84, 0.28)); // pila de vasitos
  for (const sx of [-0.36, 0.36]) {
    p.push(parte(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 8), N, sx, 0.13, 0.05, 0, Math.PI / 2)); // ruedas
    p.push(parte(new THREE.CylinderGeometry(0.06, 0.06, 0.058, 6), B, sx, 0.13, 0.05, 0, Math.PI / 2)); // buje blanco
  }
  box(0.05, 0.05, 0.6, V2, 0, 0.3, 0); // eje
  box(0.04, 0.5, 0.04, V2, -0.28, 0.7, -0.42); box(0.04, 0.5, 0.04, V2, 0.28, 0.7, -0.42); // montantes del mango
  box(0.62, 0.04, 0.04, V2, 0, 0.95, -0.42); // mango
  return mergeGeometries(p.map((g) => { g.deleteAttribute('uv'); return g; }), false)!;
}

export class Carritos {
  readonly mesh: THREE.InstancedMesh;
  constructor(readonly max: number) {
    this.mesh = new THREE.InstancedMesh(carritoGeo(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), max);
    this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.count = 0;
  }
  /** Coloca el carrito de cada vendedor delante suyo (el mango queda a ~0.5 m de él). */
  actualizar(vendedores: readonly Npc[]): void {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    let i = 0;
    for (const v of vendedores) {
      if (!v.activo || i >= this.max) continue;
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
      this.mesh.setMatrixAt(i++, m.compose(new THREE.Vector3(v.x + fx * 0.95, 0.04, v.z + fz * 0.95), q.setFromAxisAngle(up, v.yaw), one));
    }
    this.mesh.count = i; this.mesh.instanceMatrix.needsUpdate = true;
  }
}
