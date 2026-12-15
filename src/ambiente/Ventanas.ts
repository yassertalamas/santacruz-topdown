import * as THREE from 'three';
import { AMBIENTE } from '../config/ambiente';
import { Building } from '../map/MapData';
import { hash01 } from '../world/colors';

export interface Ventana { x: number; y: number; z: number; yaw: number; color: number }

const ruido = (a: number, b: number, c: number) => hash01((a * 73856093) ^ (b * 19349663) ^ (c * 83492791));

/**
 * Ventanas encendidas de un edificio. Determinista: la semilla es el id OSM, así que son siempre las mismas.
 * Se reparten por las fachadas (aristas del contorno exterior), por piso; solo se devuelven las encendidas.
 * `libre(x, z)` descarta las que quedarían dentro de otro edificio (paredes medianeras).
 */
export function ventanasDeEdificio(b: Building, altura: number, libre?: (x: number, z: number) => boolean): Ventana[] {
  const V = AMBIENTE.ventanas, out: Ventana[] = [];
  const pts = b.pts, n = pts.length / 2;
  if (n < 3 || altura < 5) return out;
  let area = 0; // signo del contorno: decide hacia qué lado mira la fachada
  for (let i = 0, j = n - 1; i < n; j = i++) area += pts[2 * j] * pts[2 * i + 1] - pts[2 * i] * pts[2 * j + 1];
  const signo = area >= 0 ? 1 : -1;
  const pisos = Math.min(V.pisosMax, Math.max(1, Math.floor(altura / V.piso)));
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const x0 = pts[2 * j], z0 = pts[2 * j + 1], x1 = pts[2 * i], z1 = pts[2 * i + 1];
    const l = Math.hypot(x1 - x0, z1 - z0);
    if (l < V.separacion * 1.2) continue;
    const tx = (x1 - x0) / l, tz = (z1 - z0) / l, nx = tz * signo, nz = -tx * signo; // normal saliente
    const cuantas = Math.floor(l / V.separacion);
    for (let k = 0; k < cuantas; k++) {
      const u = (k + 0.5) * (l / cuantas);
      for (let p = 0; p < pisos; p++) {
        const r = ruido(b.id, i * 31 + k, p);
        if (r >= V.probabilidad) continue;
        const wx = x0 + tx * u + nx * 0.05, wz = z0 + tz * u + nz * 0.05;
        if (libre && !libre(wx, wz)) continue;
        out.push({ x: wx, y: 1.6 + p * V.piso, z: wz, yaw: Math.atan2(nx, nz), color: Math.floor(ruido(b.id, k + 7, p + 3) * V.colores.length) });
      }
    }
  }
  return out;
}

/** Todas las ventanas encendidas cerca de `centro`, en una sola malla instanciada (una draw call). Visible solo de noche. */
export class Ventanas {
  readonly mesh: THREE.InstancedMesh;
  readonly total: number;
  private readonly mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0, depthWrite: false });

  constructor(edificios: Building[], excluir: Set<number>, altura: (b: Building) => number, centro: [number, number], libre?: (x: number, z: number) => boolean) {
    const V = AMBIENTE.ventanas, todas: Ventana[] = [];
    for (const b of edificios) {
      if (excluir.has(b.id)) continue;
      if (Math.hypot((b.minX + b.maxX) / 2 - centro[0], (b.minY + b.maxY) / 2 - centro[1]) > V.alcance) continue;
      todas.push(...ventanasDeEdificio(b, altura(b), libre));
    }
    this.total = todas.length;
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(V.ancho, V.alto), this.mat, Math.max(1, todas.length));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), uno = new THREE.Vector3(1, 1, 1), c = new THREE.Color();
    todas.forEach((w, i) => {
      m.compose(new THREE.Vector3(w.x, w.y, w.z), q.setFromEuler(e.set(0, w.yaw, 0)), uno);
      this.mesh.setMatrixAt(i, m); this.mesh.setColorAt(i, c.set(V.colores[w.color]));
    });
    this.mesh.count = todas.length; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 3;
  }

  update(luces: number): void { this.mat.opacity = luces; this.mesh.visible = luces > 0.02 && this.total > 0; }
}
