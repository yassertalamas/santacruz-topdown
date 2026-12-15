import * as THREE from 'three';
import { CollisionWorld } from '../physics/CollisionWorld';
import { PLAYER_RADIUS } from '../player/PlayerController';

/** F1: contornos reales de colisión (en rojo), círculo del jugador (cian), fps y posición. */
export class DebugOverlay {
  private readonly lines: THREE.LineSegments;
  private readonly circle: THREE.LineLoop;
  private readonly panel = document.getElementById('debug')!;
  private on = false;
  private readonly extras: (() => string)[] = [];
  get enabled(): boolean { return this.on; }
  addExtra(fn: () => string): void { this.extras.push(fn); }
  private readonly visuals: THREE.Object3D[] = [];
  /** Objeto 3D de depuración: solo se ve con F1. */
  addVisual(o: THREE.Object3D): void { o.visible = this.on; this.visuals.push(o); }
  private frames = 0;
  private acc = 0;
  private fps = 0;

  constructor(scene: THREE.Scene, world: CollisionWorld) {
    const pos: number[] = [];
    for (const s of world.solids) {
      for (const ring of s.rings) {
        for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
          pos.push(ring[j], 0.4, ring[j + 1], ring[i], 0.4, ring[i + 1]);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xff2020, depthTest: false }));
    this.lines.renderOrder = 10;
    this.lines.frustumCulled = false;
    this.lines.visible = false;
    scene.add(this.lines);

    const c: THREE.Vector3[] = [];
    for (let i = 0; i < 40; i++) c.push(new THREE.Vector3(Math.cos((i / 40) * Math.PI * 2) * PLAYER_RADIUS, 0, Math.sin((i / 40) * Math.PI * 2) * PLAYER_RADIUS));
    this.circle = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(c), new THREE.LineBasicMaterial({ color: 0x00ffff, depthTest: false }));
    this.circle.renderOrder = 11;
    this.circle.visible = false;
    scene.add(this.circle);

    window.addEventListener('keydown', (e) => {
      if (e.code !== 'F1' || e.repeat) return;
      e.preventDefault();
      this.on = !this.on;
      this.lines.visible = this.circle.visible = this.on;
      for (const v of this.visuals) v.visible = this.on;
      this.panel.classList.toggle('hidden', !this.on);
    });
  }

  update(dt: number, x: number, z: number, speed: number, renderer: THREE.WebGLRenderer): void {
    this.frames++; this.acc += dt;
    if (this.acc >= 0.5) { this.fps = this.frames / this.acc; this.frames = 0; this.acc = 0; }
    if (!this.on) return;
    this.circle.position.set(x, 0.45, z);
    const i = renderer.info;
    this.panel.textContent =
      `FPS ${this.fps.toFixed(0)}\npos x=${x.toFixed(1)} z=${z.toFixed(1)} m\nvel ${speed.toFixed(1)} m/s\n` +
      `draw calls ${i.render.calls} · tris ${(i.render.triangles / 1000).toFixed(0)}k\ncolisión: ${world_count(this.lines)} aristas` + this.extras.map((f) => '\n' + f()).join('');
  }
}

function world_count(l: THREE.LineSegments): number {
  return l.geometry.attributes.position.count / 2;
}
