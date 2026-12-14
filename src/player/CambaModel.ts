import * as THREE from 'three';

const C = {
  skin: '#8d5a3b',
  white: '#f4f1ea',
  straw: '#d8b45b',
  hatBand: '#6b3e1e',
  sandal: '#4a2c17',
  sash: '#b03a2e',
  eye: '#1a1210',
};

const mat = (color: string) => new THREE.MeshLambertMaterial({ color, flatShading: true });

/**
 * Camba clásico low-poly hecho solo con primitivas: sombrero de saó, camisa y pantalón blancos,
 * abarcas marrón oscuro, piel morena y faja. Origen en los pies; el frente mira a +Z local (~1.8 m).
 */
export class CambaModel {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly legL = new THREE.Group();
  private readonly legR = new THREE.Group();
  private readonly armL = new THREE.Group();
  private readonly armR = new THREE.Group();
  private phase = 0;
  private amount = 0; // 0 = quieto, 1 = animación completa

  constructor() {
    const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geo, mat(color));
      m.position.set(x, y, z);
      m.castShadow = true;
      parent.add(m);
      return m;
    };
    const cyl = (rt: number, rb: number, h: number) => new THREE.CylinderGeometry(rt, rb, h, 8);
    const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

    // Piernas (pivote en la cadera): pantalón blanco + pie moreno + abarca marrón.
    for (const [leg, side] of [[this.legL, -1], [this.legR, 1]] as const) {
      leg.position.set(side * 0.1, 0.9, 0);
      add(leg, cyl(0.075, 0.065, 0.78), C.white, 0, -0.39, 0);
      add(leg, box(0.11, 0.06, 0.22), C.skin, 0, -0.83, 0.04);
      add(leg, box(0.14, 0.04, 0.3), C.sandal, 0, -0.88, 0.05); // suela
      add(leg, box(0.12, 0.02, 0.06), C.sandal, 0, -0.795, 0.06); // tira
      this.body.add(leg);
    }

    // Torso: camisa blanca + faja.
    add(this.body, box(0.38, 0.5, 0.2), C.white, 0, 1.15, 0);
    add(this.body, box(0.4, 0.1, 0.22), C.sash, 0, 0.95, 0);

    // Brazos (pivote en el hombro): manga corta + antebrazo moreno + mano.
    for (const [arm, side] of [[this.armL, -1], [this.armR, 1]] as const) {
      arm.position.set(side * 0.25, 1.35, 0);
      add(arm, cyl(0.065, 0.06, 0.2), C.white, 0, -0.1, 0);
      add(arm, cyl(0.05, 0.045, 0.25), C.skin, 0, -0.325, 0);
      add(arm, new THREE.SphereGeometry(0.055, 6, 5), C.skin, 0, -0.47, 0);
      this.body.add(arm);
    }

    // Cuello y cabeza.
    add(this.body, cyl(0.05, 0.05, 0.08), C.skin, 0, 1.44, 0);
    add(this.body, new THREE.SphereGeometry(0.12, 8, 6), C.skin, 0, 1.57, 0);
    add(this.body, box(0.025, 0.02, 0.02), C.eye, -0.045, 1.59, 0.11);
    add(this.body, box(0.025, 0.02, 0.02), C.eye, 0.045, 1.59, 0.11);

    // Sombrero de saó: ala ancha, copa y cinta.
    add(this.body, cyl(0.34, 0.34, 0.025), C.straw, 0, 1.66, 0);
    add(this.body, cyl(0.135, 0.155, 0.14), C.straw, 0, 1.735, 0);
    add(this.body, cyl(0.16, 0.16, 0.035), C.hatBand, 0, 1.685, 0);

    this.root.add(this.body);
  }

  /** @param speed0to1 0 = quieto, 1 = velocidad máxima. @param running correr = ciclo más rápido y más amplio. */
  update(dt: number, speed0to1: number, running: boolean): void {
    const target = Math.min(1, speed0to1);
    this.amount += (target - this.amount) * Math.min(1, dt * 14);
    this.phase += dt * (running ? 15 : 9) * (0.4 + 0.6 * this.amount);

    const swing = this.amount * (running ? 0.95 : 0.55);
    const s = Math.sin(this.phase);
    this.legL.rotation.x = s * swing;
    this.legR.rotation.x = -s * swing;
    this.armL.rotation.x = -s * swing * 0.85;
    this.armR.rotation.x = s * swing * 0.85;
    this.body.position.y = Math.abs(Math.cos(this.phase)) * 0.035 * this.amount;
    this.body.rotation.x = (running ? 0.14 : 0.04) * this.amount; // se inclina al avanzar
  }
}
