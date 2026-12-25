import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Producto } from '../config/vendedores';
import { Npc } from './Npc';

/**
 * Carritos de los vendedores, uno por producto (cada uno es un InstancedMesh con color por vértice):
 *  - café (fotos): caja verde con ruedas, mango, termos blancos y pilas de vasitos;
 *  - somó: carrito REDONDO, una olla cilíndrica crema con tapa, vasos y letrero circular;
 *  - raspadillo: cajón azul con bloque de hielo, botellas de jarabe de colores y sombrilla.
 * Cada carrito va delante de su vendedor, apoyado en el mango.
 */
function parte(g: THREE.BufferGeometry, color: string, x: number, y: number, z: number, rx = 0, rz = 0): THREE.BufferGeometry {
  g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z);
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g.index ? g.toNonIndexed() : g;
}

type Parte = THREE.BufferGeometry;
const box = (p: Parte[], w: number, h: number, d: number, c: string, x: number, y: number, z: number) => p.push(parte(new THREE.BoxGeometry(w, h, d), c, x, y, z));
const cil = (p: Parte[], rs: number, ri: number, h: number, seg: number, c: string, x: number, y: number, z: number, rx = 0, rz = 0) => p.push(parte(new THREE.CylinderGeometry(rs, ri, h, seg), c, x, y, z, rx, rz));
const ruedas = (p: Parte[], x: number, r: number, y: number, c1 = '#222428', c2 = '#f2f2ee') => {
  for (const sx of [-x, x]) {
    cil(p, r, r, 0.05, 10, c1, sx, y, 0.05, 0, Math.PI / 2);
    cil(p, r * 0.45, r * 0.45, 0.058, 6, c2, sx, y, 0.05, 0, Math.PI / 2);
  }
};
const mango = (p: Parte[], ancho: number, c: string) => {
  box(p, 0.04, 0.5, 0.04, c, -ancho / 2, 0.7, -0.42); box(p, 0.04, 0.5, 0.04, c, ancho / 2, 0.7, -0.42);
  box(p, ancho, 0.04, 0.04, c, 0, 0.95, -0.42);
};

function cafeGeo(): Parte[] {
  const V = '#2f7a4a', V2 = '#25613b', B = '#f2f2ee';
  const p: Parte[] = [];
  box(p, 0.62, 0.3, 0.7, V, 0, 0.5, 0); // caja
  box(p, 0.66, 0.04, 0.74, V2, 0, 0.67, 0); // borde
  box(p, 0.5, 0.1, 0.02, '#e8d9a8', 0, 0.5, 0.36); // cartel «Santa Cruz» (color plano)
  for (const sx of [-0.19, 0.19]) for (const sz of [-0.15, 0.15]) cil(p, 0.075, 0.085, 0.3, 6, B, sx, 0.84, sz); // termos
  cil(p, 0.045, 0.06, 0.3, 6, B, 0, 0.84, 0.28); // pila de vasitos
  ruedas(p, 0.36, 0.13, 0.13);
  box(p, 0.05, 0.05, 0.6, V2, 0, 0.3, 0); // eje
  mango(p, 0.56, V2);
  return p;
}

/** Carrito de somó: todo redondo (olla cilíndrica, tapa, letrero circular y vasos en círculo). */
function somoGeo(): Parte[] {
  const C = '#f1d98c', C2 = '#d9a441', B = '#f6f3ea', R = '#c8452c';
  const p: Parte[] = [];
  cil(p, 0.42, 0.38, 0.5, 14, C, 0, 0.55, 0.02); // olla
  cil(p, 0.44, 0.44, 0.05, 14, C2, 0, 0.32, 0.02); // aro inferior
  cil(p, 0.44, 0.44, 0.05, 14, C2, 0, 0.8, 0.02); // aro superior
  cil(p, 0.4, 0.42, 0.05, 14, B, 0, 0.855, 0.02); // tapa
  cil(p, 0.08, 0.1, 0.07, 8, C2, 0, 0.91, 0.02); // perilla de la tapa
  cil(p, 0.17, 0.17, 0.03, 14, R, 0, 0.58, 0.43, Math.PI / 2, 0); // letrero circular al frente
  cil(p, 0.1, 0.1, 0.034, 14, B, 0, 0.58, 0.43, Math.PI / 2, 0);
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; cil(p, 0.045, 0.035, 0.1, 6, B, Math.sin(a) * 0.26, 0.93, 0.02 + Math.cos(a) * 0.26); } // vasos sobre la tapa
  ruedas(p, 0.38, 0.17, 0.17, '#222428', C2);
  box(p, 0.05, 0.05, 0.1, '#7a5a3a', 0, 0.3, 0.02); // eje
  mango(p, 0.5, C2);
  cil(p, 0.012, 0.012, 0.4, 5, '#8c8c90', 0.18, 1.05, -0.12, 0.4, 0); // cucharón apoyado
  return p;
}

/** Carrito de raspadillos: cajón azul, bloque de hielo, raspador, botellas de jarabe y sombrilla roja. */
function raspadilloGeo(): Parte[] {
  const A = '#3b7bbf', A2 = '#2b5b95', B = '#f2f2ee';
  const p: Parte[] = [];
  box(p, 0.66, 0.34, 0.74, A, 0, 0.5, 0); // cajón
  box(p, 0.7, 0.04, 0.78, A2, 0, 0.69, 0);
  box(p, 0.3, 0.3, 0.3, '#d3eef7', -0.12, 0.86, -0.05); // bloque de hielo
  box(p, 0.16, 0.08, 0.16, '#9aa0a8', -0.12, 1.05, -0.05); // raspador
  cil(p, 0.012, 0.012, 0.18, 5, '#3a3a3e', 0.0, 1.1, -0.05, 0, Math.PI / 2); // manivela
  const jarabes = ['#e0394f', '#3fae5a', '#f2c230', '#2f6fd6'];
  jarabes.forEach((c, k) => cil(p, 0.035, 0.04, 0.2, 6, c, -0.24 + k * 0.16, 0.81, 0.27)); // botellas de jarabe
  jarabes.forEach((_, k) => cil(p, 0.012, 0.012, 0.06, 4, B, -0.24 + k * 0.16, 0.94, 0.27)); // tapitas
  for (let k = 0; k < 3; k++) cil(p, 0.04, 0.03, 0.07, 7, B, 0.2, 0.76 + k * 0.05, -0.1); // vasitos apilados
  box(p, 0.5, 0.1, 0.02, '#f2c230', 0, 0.5, 0.38); // cartel
  ruedas(p, 0.37, 0.13, 0.13, '#222428', B);
  mango(p, 0.56, A2);
  cil(p, 0.018, 0.018, 1.0, 5, '#9aa0a8', 0.3, 1.2, -0.3); // palo de la sombrilla
  p.push(parte(new THREE.ConeGeometry(0.72, 0.28, 8), '#e0394f', 0.3, 1.78, -0.3)); // sombrilla
  return p;
}

const GEOS: Record<Producto, () => Parte[]> = { café: cafeGeo, somó: somoGeo, raspadillo: raspadilloGeo };

export class Carritos {
  /** Un InstancedMesh por producto. */
  readonly grupo = new THREE.Group();
  private readonly meshes = new Map<Producto, THREE.InstancedMesh>();
  constructor(readonly max: number) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    for (const k of Object.keys(GEOS) as Producto[]) {
      const geo = mergeGeometries(GEOS[k]().map((g) => { g.deleteAttribute('uv'); return g; }), false)!;
      const m = new THREE.InstancedMesh(geo, mat, max);
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.count = 0;
      this.meshes.set(k, m); this.grupo.add(m);
    }
  }
  /** Coloca el carrito de cada vendedor delante suyo (el mango queda a ~0.5 m de él). */
  actualizar(vendedores: readonly Npc[]): void {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    for (const [producto, mesh] of this.meshes) {
      let i = 0;
      for (const v of vendedores) {
        if (!v.activo || v.producto !== producto || i >= this.max) continue;
        const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
        mesh.setMatrixAt(i++, m.compose(new THREE.Vector3(v.x + fx * 0.95, 0.04, v.z + fz * 0.95), q.setFromAxisAngle(up, v.yaw), one));
      }
      mesh.count = i; mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
