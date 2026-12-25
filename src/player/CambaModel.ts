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
  private readonly hat = new THREE.Group();
  private readonly kneeL = new THREE.Group();
  private readonly kneeR = new THREE.Group();
  private readonly elbowL = new THREE.Group();
  private readonly elbowR = new THREE.Group();
  /** Vasito de café en la mano derecha. */
  private readonly cup = new THREE.Group();
  private sitPose = 0; // 0 = de pie, 1 = sentado
  private seatY = 0.45;
  private readonly vaso = new THREE.Group();
  private readonly salteña = new THREE.Group();
  private readonly somo = new THREE.Group();
  private readonly raspa = new THREE.Group();
  private sip = 0; // 0 = vaso abajo, 1 = en la boca
  private sitTarget = 0;
  private ridePose = 0; // 0 = a pie, 1 = montado
  private rideTarget = 0;
  private rideSpeed = 0;
  private gripH = 0.9;
  private gripDz = 0.35;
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

    // Piernas (pivote en la cadera y en la rodilla): pantalón blanco + pie moreno + abarca marrón.
    for (const [leg, knee, side] of [[this.legL, this.kneeL, -1], [this.legR, this.kneeR, 1]] as const) {
      leg.position.set(side * 0.1, 0.9, 0);
      add(leg, cyl(0.075, 0.07, 0.42), C.white, 0, -0.21, 0);
      knee.position.set(0, -0.42, 0);
      add(knee, cyl(0.07, 0.065, 0.36), C.white, 0, -0.18, 0);
      add(knee, box(0.11, 0.06, 0.22), C.skin, 0, -0.41, 0.04);
      add(knee, box(0.14, 0.04, 0.3), C.sandal, 0, -0.46, 0.05); // suela
      add(knee, box(0.12, 0.02, 0.06), C.sandal, 0, -0.375, 0.06); // tira
      leg.add(knee);
      this.body.add(leg);
    }

    // Torso: camisa blanca + faja.
    add(this.body, box(0.38, 0.5, 0.2), C.white, 0, 1.15, 0);
    add(this.body, box(0.4, 0.1, 0.22), C.sash, 0, 0.95, 0);

    // Brazos (pivote en el hombro y en el codo): manga corta + antebrazo moreno + mano.
    for (const [arm, elbow, side] of [[this.armL, this.elbowL, -1], [this.armR, this.elbowR, 1]] as const) {
      arm.position.set(side * 0.25, 1.35, 0);
      add(arm, cyl(0.065, 0.06, 0.2), C.white, 0, -0.1, 0);
      elbow.position.set(0, -0.2, 0);
      add(elbow, cyl(0.05, 0.045, 0.25), C.skin, 0, -0.125, 0);
      add(elbow, new THREE.SphereGeometry(0.055, 6, 5), C.skin, 0, -0.27, 0);
      arm.add(elbow);
      this.body.add(arm);
    }
    add(this.vaso, cyl(0.038, 0.03, 0.09), C.white, 0, 0, 0);
    add(this.vaso, cyl(0.04, 0.038, 0.025), C.hatBand, 0, 0.005, 0); // banda del vasito
    const masa = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), new THREE.MeshLambertMaterial({ color: '#e0a23f' }));
    masa.scale.set(1.25, 0.8, 0.8); this.salteña.add(masa); this.salteña.visible = false;
    // somó: vaso alto con la bebida cremosa; raspadillo: vasito con un montículo de hielo de colores
    add(this.somo, cyl(0.045, 0.035, 0.12), '#f3ead0', 0, 0.01, 0);
    add(this.somo, cyl(0.047, 0.047, 0.012), C.white, 0, 0.07, 0);
    add(this.raspa, cyl(0.04, 0.028, 0.07), C.white, 0, -0.005, 0);
    const hielo = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.09, 7), new THREE.MeshLambertMaterial({ color: '#e0394f', flatShading: true }));
    hielo.position.set(0, 0.07, 0); this.raspa.add(hielo);
    this.somo.visible = this.raspa.visible = false;
    this.cup.add(this.vaso, this.salteña, this.somo, this.raspa);
    this.cup.position.set(0, -0.3, 0.05);
    this.cup.visible = false;
    this.elbowR.add(this.cup);

    // Cuello y cabeza.
    add(this.body, cyl(0.05, 0.05, 0.08), C.skin, 0, 1.44, 0);
    add(this.body, new THREE.SphereGeometry(0.12, 8, 6), C.skin, 0, 1.57, 0);
    add(this.body, box(0.025, 0.02, 0.02), C.eye, -0.045, 1.59, 0.11);
    add(this.body, box(0.025, 0.02, 0.02), C.eye, 0.045, 1.59, 0.11);

    // Sombrero de saó: ala ancha, copa y cinta.
    this.hat.position.set(0, 1.66, 0);
    add(this.hat, cyl(0.34, 0.34, 0.025), C.straw, 0, 0, 0);
    add(this.hat, cyl(0.135, 0.155, 0.14), C.straw, 0, 0.075, 0);
    add(this.hat, cyl(0.16, 0.16, 0.035), C.hatBand, 0, 0.025, 0);
    this.body.add(this.hat);

    this.root.add(this.body);
  }

  /**
   * Postura sobre el monopatín eléctrico: de pie mirando hacia adelante, rodillas algo flexionadas, torso inclinado
   * y las dos manos en los puños del manubrio (los brazos se calculan para llegar a ellos).
   * @param speed velocidad con signo (m/s),
   * @param gripH altura de los puños sobre la plataforma (m), @param gripDz distancia hacia adelante desde donde se para (m)
   */
  setRiding(on: boolean, speed = 0, gripH = 0.9, gripDz = 0.35): void {
    this.rideTarget = on ? 1 : 0;
    this.rideSpeed = speed; this.gripH = gripH; this.gripDz = gripDz;
  }

  /** Sentado (piernas a 90°) sobre un asiento a `seatY` metros del suelo. */
  setSitting(on: boolean, seatY = this.seatY, piernas = true): void {
    this.sitTarget = on ? 1 : 0; this.seatY = seatY;
    this.legL.visible = this.legR.visible = piernas || !on; // dentro de un auto quedan tapadas por la carrocería
  }

  /** Vaso (o salteña) en la mano; `sip` 0..1 lo lleva a la boca. */
  setCup(visible: boolean, sip = 0, tipo: string = 'café'): void {
    this.cup.visible = visible; this.sip = sip;
    this.vaso.visible = tipo === 'café' || tipo === 'jugo'; this.salteña.visible = tipo === 'salteña'; this.somo.visible = tipo === 'somó'; this.raspa.visible = tipo === 'raspadillo';
  }

  get riding(): boolean { return this.rideTarget === 1; }

  /** @param speed0to1 0 = quieto, 1 = velocidad máxima. @param running correr = ciclo más rápido y más amplio. */
  update(dt: number, speed0to1: number, running: boolean): void {
    this.ridePose += (this.rideTarget - this.ridePose) * Math.min(1, dt * 12);
    this.sitPose += (this.sitTarget - this.sitPose) * Math.min(1, dt * 9);
    this.kneeL.rotation.x = this.kneeR.rotation.x = this.elbowL.rotation.x = this.elbowR.rotation.x = 0;
    if (this.sitPose > 0.01) { this.updateSit(); return; }
    if (this.ridePose > 0.01) { this.updateRide(dt); return; }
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
    this.hat.rotation.set(0, 0, 0);
    this.armL.rotation.z = this.armR.rotation.z = 0;
    this.legL.rotation.z = this.legR.rotation.z = 0;
    if (this.cup.visible) this.holdCup();
  }

  /** El brazo derecho sostiene el vaso a la altura del pecho y lo sube a la boca al sorber. */
  private holdCup(): void {
    this.armR.rotation.set(-0.25 - 0.55 * this.sip, 0, 0);
    this.elbowR.rotation.x = -1.3 - 0.95 * this.sip;
  }

  private updateSit(): void {
    const k = this.sitPose;
    this.body.position.y = (this.seatY + 0.08 - 0.9) * k;
    this.body.rotation.set(0, 0, 0);
    this.hat.rotation.set(0, 0, 0);
    this.legL.rotation.set((-Math.PI / 2) * k, 0, 0);
    this.legR.rotation.set((-Math.PI / 2) * k, 0, 0);
    this.kneeL.rotation.x = this.kneeR.rotation.x = (Math.PI / 2) * k;
    this.armL.rotation.set(-0.35 * k, 0, 0);
    this.armR.rotation.set(-0.35 * k, 0, 0);
    this.elbowL.rotation.x = this.elbowR.rotation.x = -0.9 * k;
    if (this.cup.visible) this.holdCup();
  }

  private updateRide(dt: number): void {
    const k = this.ridePose, t = performance.now() / 1000;
    const wobble = Math.sin(t * 7) * 0.02 * Math.min(1, Math.abs(this.rideSpeed) / 6);
    // piernas: cadera adelante y rodilla atrás, para bajar el cuerpo sin mover los pies
    const crouch = 0.04 * k, lean = 0.06 * k;
    this.legL.rotation.set(-0.2 * k, 0, -0.04 * k);
    this.legR.rotation.set(-0.2 * k, 0, 0.04 * k);
    this.kneeL.rotation.x = this.kneeR.rotation.x = 0.4 * k;
    this.body.position.y = -crouch;
    this.body.rotation.set(lean, 0, 0);
    // brazos: se resuelve el alcance hasta los puños (dos segmentos: brazo 0.2 y antebrazo 0.27)
    const L1 = 0.2, L2 = 0.27;
    const dz = this.gripDz - 1.35 * Math.sin(lean), dy = this.gripH - (-crouch + 1.35 * Math.cos(lean));
    const dist = Math.min(Math.hypot(dz, dy), L1 + L2 - 0.005), phi = Math.atan2(dz, -dy);
    const alpha = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist))));
    const beta = Math.PI - Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + L2 * L2 - dist * dist) / (2 * L1 * L2))));
    for (const [arm, elbow] of [[this.armL, this.elbowL], [this.armR, this.elbowR]] as const) {
      arm.rotation.set(k * (-(phi - alpha) - lean + wobble), 0, 0);
      elbow.rotation.x = -beta * k;
    }
    // Sombrero: el viento lo echa hacia atrás (opuesto al avance) y lo hace bambolear.
    const wind = Math.min(1, Math.abs(this.rideSpeed) / 12);
    this.hat.rotation.set(0, 0, 0);
    this.hat.rotation.x = -(wind * 0.22 + Math.sin(t * 9) * 0.03 * wind) * k * Math.sign(this.rideSpeed || 1);
    void dt;
  }
}
