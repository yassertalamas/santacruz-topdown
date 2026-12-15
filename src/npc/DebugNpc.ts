import * as THREE from 'three';
import { NpcManager } from './NpcManager';
import { Npc } from './Npc';

/**
 * Depuración visual de los NPCs (solo con F1): rutas de patrulla de los gendarmes, asientos libres (verde) y ocupados (rojo),
 * y, al apuntar a un NPC con el centro de la pantalla, su estado completo y su ruta actual.
 */
export class DebugNpc {
  readonly objetos: THREE.Object3D[] = [];
  private readonly asientos: THREE.InstancedMesh;
  private readonly rutaApuntado: THREE.Line;
  private readonly anillo: THREE.LineLoop;
  private ocupados = new Uint8Array(0);
  private t = 0;
  private actual: Npc | null = null;

  constructor(private readonly m: NpcManager) {
    // asientos: disco verde (libre) o rojo (ocupado) sobre cada punto de asiento
    this.asientos = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 8), new THREE.MeshBasicMaterial({ depthTest: false }), m.seats.length);
    this.asientos.renderOrder = 12; this.asientos.frustumCulled = false;
    const mat = new THREE.Matrix4();
    m.seats.forEach((s, i) => this.asientos.setMatrixAt(i, mat.makeTranslation(s.x, s.y + 0.15, s.z)));
    this.ocupados = new Uint8Array(m.seats.length).fill(2);
    this.objetos.push(this.asientos);
    // ruta del NPC apuntado y anillo alrededor suyo
    this.rutaApuntado = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false }));
    this.rutaApuntado.renderOrder = 13; this.rutaApuntado.frustumCulled = false; this.objetos.push(this.rutaApuntado);
    const c: THREE.Vector3[] = [];
    for (let i = 0; i < 24; i++) c.push(new THREE.Vector3(Math.cos((i / 24) * Math.PI * 2) * 0.6, 0, Math.sin((i / 24) * Math.PI * 2) * 0.6));
    this.anillo = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(c), new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false }));
    this.anillo.renderOrder = 13; this.anillo.frustumCulled = false; this.objetos.push(this.anillo);
  }

  /** Rutas de patrulla (una por pareja); se crean cuando el manager ya las conoce. */
  crearRutas(): void {
    const colores = [0x00e5ff, 0xffd400, 0xff66ff];
    this.m.rutasGendarmes.forEach((r, i) => {
      const pts = r.map(([x, z]) => new THREE.Vector3(x, 0.7, z));
      const l = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: colores[i % colores.length], depthTest: false }));
      l.renderOrder = 12; l.frustumCulled = false; this.objetos.push(l);
      for (const p of pts) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.35, 6, 4), new THREE.MeshBasicMaterial({ color: colores[i % colores.length], depthTest: false })); s.position.copy(p); s.renderOrder = 12; this.objetos.push(s); }
    });
  }

  /** Se llama cada frame: refresca colores de asientos (4 veces por segundo) y la ruta del NPC apuntado. */
  actualizar(dt: number): void {
    if (!this.asientos.visible) return;
    this.t += dt;
    if (this.t > 0.25) {
      this.t = 0;
      const c = new THREE.Color();
      this.m.seats.forEach((s, i) => {
        const o = s.ocupadoPor === null ? 0 : 1;
        if (this.ocupados[i] !== o) { this.ocupados[i] = o; this.asientos.setColorAt(i, c.set(o ? 0xff3030 : 0x30ff60)); }
      });
      if (this.asientos.instanceColor) this.asientos.instanceColor.needsUpdate = true;
    }
    const n = this.actual;
    this.anillo.visible = this.rutaApuntado.visible = !!n && this.asientos.visible;
    if (n) {
      this.anillo.position.set(n.x, 0.5, n.z);
      const pts = [new THREE.Vector3(n.x, 0.6, n.z), ...n.ruta.map(([x, z]) => new THREE.Vector3(x, 0.6, z))];
      this.rutaApuntado.geometry.dispose();
      this.rutaApuntado.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    }
  }

  /** NPC más cercano al rayo del centro de la pantalla (hasta 40 m); devuelve su descripción o null. */
  apuntado(camera: THREE.Camera): string | null {
    if (!this.asientos.visible) { this.actual = null; return null; }
    const o = camera.getWorldPosition(new THREE.Vector3()), d = camera.getWorldDirection(new THREE.Vector3());
    let mejor: Npc | null = null, mejorD = 1e9;
    for (const n of this.m.npcs) {
      if (!n.activo) continue;
      const vx = n.x - o.x, vy = 0.9 - o.y, vz = n.z - o.z, t = vx * d.x + vy * d.y + vz * d.z;
      if (t < 1 || t > 40) continue;
      const px = vx - d.x * t, py = vy - d.y * t, pz = vz - d.z * t, perp = Math.hypot(px, py, pz);
      if (perp < 0.7 + 0.03 * t && perp < mejorD) { mejorD = perp; mejor = n; }
    }
    this.actual = mejor;
    if (!mejor) return null;
    const n = mejor;
    return `#${n.id} ${n.tipo} · ${n.estado}${n.nota ? ` (${n.nota})` : ''}` +
      (n.seat ? ` · asiento ${n.seat.kind} #${n.seat.id}` : '') + (n.taza ? ' · con café' : '') +
      (n.companero ? ` · con #${n.companero.id}` : '') + (n.ruta.length ? ` · ${n.ruta.length} puntos de ruta` : '') +
      (Number.isFinite(n.vida) ? ` · sale en ${Math.max(0, n.vida).toFixed(0)} s` : '');
  }
}
