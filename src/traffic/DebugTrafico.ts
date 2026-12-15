import * as THREE from 'three';
import { TrafficManager } from './TrafficManager';
import { Vehiculo } from './Vehiculo';

const COLORES = [0xff8a00, 0x00d1ff];

/**
 * Depuración visual del tráfico (solo con F1): cada carril como línea con flechas que marcan el sentido,
 * y, al apuntar a un vehículo con el centro de la pantalla, su estado completo.
 */
export class DebugTrafico {
  readonly objetos: THREE.Object3D[] = [];
  private readonly anillo: THREE.LineLoop;
  private actual: Vehiculo | null = null;
  private readonly cruces: { mat: THREE.LineBasicMaterial; c: import('./Cruces').Cruce }[] = [];

  constructor(private readonly m: TrafficManager) {
    const cono = new THREE.ConeGeometry(0.7, 2.2, 6); cono.rotateX(Math.PI / 2); // apunta a +z
    const flechas: { x: number; z: number; yaw: number; c: number }[] = [];
    this.m.red.carriles.forEach((c) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < c.n; i++) { const p = c.muestra(i); pts.push(new THREE.Vector3(p.x, 0.35, p.z)); }
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: COLORES[c.calle % COLORES.length], depthTest: false }));
      l.renderOrder = 12; l.frustumCulled = false; this.objetos.push(l);
      for (let s = 8; s < c.largo; s += 18) { const p = c.muestra(Math.round(s)); flechas.push({ ...p, c: COLORES[c.calle % COLORES.length] }); }
    });
    const im = new THREE.InstancedMesh(cono, new THREE.MeshBasicMaterial({ depthTest: false }), flechas.length);
    const d = new THREE.Object3D(), col = new THREE.Color();
    flechas.forEach((f, i) => { d.position.set(f.x, 0.4, f.z); d.rotation.set(0, f.yaw, 0); d.updateMatrix(); im.setMatrixAt(i, d.matrix); im.setColorAt(i, col.set(f.c)); });
    im.renderOrder = 12; im.frustumCulled = false; this.objetos.push(im);
    // calles peatonales: contorno magenta de la franja (sin vehículos)
    for (const p of this.m.peatonales) {
      const lados: THREE.Vector3[][] = [[], []];
      p.pts.forEach(([x, z], i) => {
        const a = p.pts[Math.max(0, i - 1)], b = p.pts[Math.min(p.pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
        lados[0].push(new THREE.Vector3(x - (dz / l) * p.ancho / 2, 0.3, z + (dx / l) * p.ancho / 2));
        lados[1].push(new THREE.Vector3(x + (dz / l) * p.ancho / 2, 0.3, z - (dx / l) * p.ancho / 2));
      });
      for (const ps of lados) { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(ps), new THREE.LineBasicMaterial({ color: 0xff44ff, depthTest: false })); l.renderOrder = 12; l.frustumCulled = false; this.objetos.push(l); }
    }
    // cruces peatonales: rectángulo verde (libre) o rojo (ocupado) y los puntos de espera
    for (const cr of this.m.cruces) {
      const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => new THREE.Vector3(cr.x + cr.tx * a * cr.semiLargo + cr.ex * b * cr.semiCalzada, 0.3, cr.z + cr.tz * a * cr.semiLargo + cr.ez * b * cr.semiCalzada));
      const mat = new THREE.LineBasicMaterial({ color: 0x30ff60, depthTest: false });
      const l = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), mat); l.renderOrder = 13; l.frustumCulled = false; this.objetos.push(l);
      this.cruces.push({ mat, c: cr });
      for (const e of cr.espera) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.3, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false })); s.position.set(e[0], 0.5, e[1]); s.renderOrder = 13; this.objetos.push(s); }
    }
    const c: THREE.Vector3[] = [];
    for (let i = 0; i < 24; i++) c.push(new THREE.Vector3(Math.cos((i / 24) * Math.PI * 2) * 2.6, 0, Math.sin((i / 24) * Math.PI * 2) * 2.6));
    this.anillo = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(c), new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false }));
    this.anillo.renderOrder = 13; this.anillo.frustumCulled = false; this.anillo.visible = false; this.objetos.push(this.anillo);
  }

  /** Vehículo más cercano al rayo central de la cámara (a menos de 4 m del rayo y 120 m de distancia). */
  private buscar(camera: THREE.Camera): Vehiculo | null {
    const o = camera.position, d = camera.getWorldDirection(new THREE.Vector3());
    let mejor: Vehiculo | null = null, mejorD = 4;
    for (const v of this.m.vehiculos) {
      const vx = v.x - o.x, vy = 0.9 - o.y, vz = v.z - o.z;
      const t = vx * d.x + vy * d.y + vz * d.z;
      if (t < 1 || t > 120) continue;
      const dist = Math.hypot(vx - d.x * t, vy - d.y * t, vz - d.z * t);
      if (dist < mejorD) { mejorD = dist; mejor = v; }
    }
    return mejor;
  }

  /** Descripción del vehículo apuntado (o null). */
  apuntado(camera: THREE.Camera): string | null {
    if (!this.anillo.visible && !this.objetos[0]?.visible) return null;
    const v = this.buscar(camera);
    this.actual = v;
    if (!v) return null;
    return `#${v.id} ${v.tipo} ${v.modeloId} · ${v.estado}${v.motivo ? ` (${v.motivo})` : ''} · ${(v.v * 3.6).toFixed(0)} km/h · ${v.carril.nombre} carril ${v.carril.indice + 1} · s=${v.s.toFixed(0)}/${v.carril.largo.toFixed(0)} m`;
  }

  actualizar(): void {
    for (const k of this.cruces) k.mat.color.setHex(k.c.ocupado ? 0xff3030 : 0x30ff60);
    const v = this.actual;
    const visible = !!v && !!this.objetos[0]?.visible;
    this.anillo.visible = visible;
    if (visible && v) this.anillo.position.set(v.x, 0.4, v.z);
  }
}
