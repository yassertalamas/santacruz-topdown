import * as THREE from 'three';
import { PATINETA as C } from '../config/patineta';
import { CollisionWorld } from '../physics/CollisionWorld';
import { PLAYER_RADIUS, PlayerController } from '../player/PlayerController';
import { pickDismountSpot } from './dismount';
import { RideInput, Rideable } from './Rideable';
import { VehicleHudView } from './VehicleHud';

type State = 'foot' | 'riding' | 'braking' | 'falling';
const BLEND = 0.25; // s: transición del camba entre el suelo y el asiento

/**
 * Sistema genérico de vehículos montables: tecla E contextual (subir si hay uno a < interactRadius y voy a pie;
 * bajar si voy montado), frenado automático al bajar rápido, caída por choque fuerte, cámara y HUD.
 * Los vehículos solo implementan `Rideable`; este gestor no sabe nada de patinetas.
 */
export class VehicleManager {
  state: State = 'foot';
  active: Rideable | null = null;
  nearby: Rideable | null = null;
  /** false mientras otra interacción (sentado, comprando) tiene al camba: no se puede subir a nada. */
  enabled = true;
  /**
   * Vehículos que no están en esta lista (los del tráfico): el juego dice cuál hay al alcance de (x, z) y qué hacer con E.
   * El botón de subir aparece igual que con un vehículo propio, solo cuando hay uno cerca.
   */
  externo: ((x: number, z: number) => { label: string } | null) | null = null;
  alTomarExterno: (() => void) | null = null;
  cercaExterno: { label: string } | null = null;
  private readonly hud = new VehicleHudView();
  private readonly zone: THREE.LineLoop;
  private brakeT = 0;
  private blendT = 1;
  private blendFrom = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
  private blendTo: { pos: THREE.Vector3; quat: THREE.Quaternion; world: boolean } | null = null;
  private fall = { t: 0, x: 0, z: 0, vx: 0, vz: 0, yaw: 0 };
  private onFinishBlend: (() => void) | null = null;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly player: PlayerController,
    private readonly world: CollisionWorld,
    readonly vehicles: Rideable[],
  ) {
    for (const v of vehicles) scene.add(v.object);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < 48; i++) pts.push(new THREE.Vector3(Math.cos((i / 48) * Math.PI * 2), 0, Math.sin((i / 48) * Math.PI * 2)));
    this.zone = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffe14d, depthTest: false }));
    this.zone.renderOrder = 12; this.zone.visible = false;
    scene.add(this.zone);
    if (vehicles[0]) this.hud.setLabels(vehicles[0].prompts.mount, vehicles[0].prompts.dismount);

    window.addEventListener('keydown', (e) => {
      if (e.code !== 'KeyE' || e.repeat) return;
      if (this.state === 'foot' && this.nearby) this.mount(this.nearby);
      else if (this.state === 'foot' && this.cercaExterno && this.enabled) this.alTomarExterno?.();
      else if (this.state === 'riding') this.requestDismount();
    });
  }

  /** Añade un vehículo creado después del gestor. */
  añadir(v: Rideable): void { this.vehicles.push(v); this.scene.add(v.object); }

  private down(...codes: string[]): number { return codes.some((c) => this.player.keys.has(c)) ? 1 : 0; }

  update(dt: number, debugOn = false): void {
    // Vehículos sin conductor (o con él): física propia.
    for (const v of this.vehicles) {
      if (v === this.active && (this.state === 'riding' || this.state === 'braking')) continue;
      v.update(dt, null);
    }

    switch (this.state) {
      case 'foot': this.updateFoot(); break;
      case 'riding': this.updateRiding(dt, this.readInput()); break;
      case 'braking': this.updateBraking(dt); break;
      case 'falling': this.updateFalling(dt); break;
    }
    this.stepBlend(dt);
    this.updateHud(debugOn);
  }

  // ── a pie: ¿hay un vehículo al alcance? ──
  private updateFoot(): void {
    let best: Rideable | null = null, bd = Infinity;
    for (const v of this.enabled ? this.vehicles : []) {
      const d = Math.hypot(this.player.x - v.x, this.player.z - v.z);
      if (v.canMount(this.player.x, this.player.z) && d < bd) { best = v; bd = d; }
    }
    this.nearby = best;
    this.cercaExterno = !best && this.enabled && this.externo ? this.externo(this.player.x, this.player.z) : null;
    this.player.eReserved = best !== null || this.cercaExterno !== null;
    this.player.rig.extraDist = 0; this.player.rig.extraPitch = 0; this.player.rig.fov = 60; this.player.rig.followHeading = null;
  }

  private readInput(): RideInput {
    return {
      throttle: this.down('KeyW', 'ArrowUp'),
      brake: this.down('KeyS', 'ArrowDown'),
      steer: this.down('KeyD', 'ArrowRight') - this.down('KeyA', 'ArrowLeft'),
      turbo: this.player.keys.has('ShiftLeft') || this.player.keys.has('ShiftRight'),
    };
  }

  // ── subir ──
  /** Sube al camba a un vehículo (también los que se suman después, como los del tráfico). */
  subir(v: Rideable): void { this.mount(v); }

  /** ¿Hay algún vehículo al alcance para subir (propio o del tráfico)? */
  get hayCerca(): boolean { return this.nearby !== null || this.cercaExterno !== null; }

  /** Quita un vehículo del juego (por ejemplo, el más viejo de los dejados en la calle). */
  quitar(v: Rideable): void {
    const i = this.vehicles.indexOf(v);
    if (i >= 0 && v !== this.active) { this.vehicles.splice(i, 1); this.scene.remove(v.object); }
  }

  private mount(v: Rideable): void {
    this.active = v; this.state = 'riding'; this.nearby = null;
    v.mount();
    const root = this.player.model.root;
    v.seat.attach(root); // conserva la posición del mundo; luego se desliza al asiento
    this.beginBlend(new THREE.Vector3(0, 0, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, v.seatYaw, 0)), false);
    this.player.externalControl = true;
    this.player.eReserved = true;
    this.hud.setLabels(v.prompts.mount, v.prompts.dismount);
  }

  private updateRiding(dt: number, input: RideInput): void {
    const v = this.active!;
    v.update(dt, input);
    this.followVehicle(v);
    v.posarConductor(this.player.model);
    this.player.model.update(dt, 0, false);
    this.player.speed = Math.abs(v.speed);
    Object.assign(this.player.rig, v.cameraRig(), { response: C.camera.response });
    const crash = v.consumeCrash();
    if (crash) this.startFall(v, crash);
  }

  private followVehicle(v: Rideable): void {
    this.player.x = v.x; this.player.z = v.z; this.player.heading = v.heading;
  }

  // ── bajar ──
  private requestDismount(): void {
    const v = this.active!;
    if (Math.abs(v.speed) > C.dismountSafeSpeed) { this.state = 'braking'; this.brakeT = 0; }
    else this.finishDismount();
  }

  private updateBraking(dt: number): void {
    const v = this.active!;
    this.brakeT += dt;
    this.updateRiding(dt, { throttle: 0, brake: C.autoBrakeDecel / C.brakeDecel, steer: 0, turbo: false });
    if (this.state !== 'braking') return; // se cayó mientras frenaba
    if (Math.abs(v.speed) <= 1.0 || this.brakeT > C.autoBrakeMaxTime) this.finishDismount();
  }

  private finishDismount(): void {
    const v = this.active!;
    const spot = pickDismountSpot(this.world, v.dismountCandidates(), v.x, v.z, PLAYER_RADIUS + 0.15);
    v.dismount();
    const root = this.player.model.root;
    this.scene.attach(root); // conserva la pose del mundo y desliza a la acera/lado libre
    this.player.model.setRiding(false);
    this.player.model.setSitting(false);
    this.player.x = spot[0]; this.player.z = spot[1]; this.player.heading = v.heading;
    this.beginBlend(new THREE.Vector3(spot[0], 0, spot[1]), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, v.heading, 0)), true, () => {
      this.player.externalControl = false;
      this.state = 'foot';
      this.active = null;
    });
    this.state = 'foot'; // ya a pie lógicamente; la transición visual termina enseguida
    this.player.externalControl = true;
    this.active = null;
  }

  // ── caída ──
  private startFall(v: Rideable, crash: { vx: number; vz: number }): void {
    this.state = 'falling';
    const sp = Math.hypot(crash.vx, crash.vz) || 1;
    const dx = crash.vx / sp, dz = crash.vz / sp;
    const root = this.player.model.root;
    this.scene.attach(root);
    this.player.model.setRiding(false);
    this.player.model.setSitting(false);
    this.blendTo = null; this.blendT = 1;
    let x = v.x + dx * 0.7, z = v.z + dz * 0.7;
    if (this.world.collides(x, z, PLAYER_RADIUS)) { const r = this.world.resolve(x, z, PLAYER_RADIUS) ?? this.world.resolve(v.x, v.z, PLAYER_RADIUS); x = r?.x ?? v.x; z = r?.z ?? v.z; }
    this.fall = { t: 0, x, z, vx: crash.vx * C.fallSlideFactor, vz: crash.vz * C.fallSlideFactor, yaw: Math.atan2(dx, dz) };
    v.dismount();
    this.active = null;
    this.player.rig.extraDist = 0; this.player.rig.extraPitch = 0; this.player.rig.fov = 60; this.player.rig.followHeading = null;
  }

  private updateFalling(dt: number): void {
    const f = this.fall, K = C;
    f.t += dt;
    // El camba resbala un poco y se frena por fricción.
    const sp = Math.hypot(f.vx, f.vz);
    if (sp > 0.05) {
      const ns = Math.max(0, sp - K.fallSlideFriction * dt) / sp;
      f.vx *= ns; f.vz *= ns;
      const p = this.world.move(f.x, f.z, f.vx * dt, f.vz * dt, PLAYER_RADIUS);
      f.x = p.x; f.z = p.z;
    }
    const total = K.fallTime + K.lyingTime + K.riseTime;
    let tilt: number;
    if (f.t < K.fallTime) tilt = (f.t / K.fallTime) ** 1.5;
    else if (f.t < K.fallTime + K.lyingTime) tilt = 1;
    else tilt = Math.max(0, 1 - (f.t - K.fallTime - K.lyingTime) / K.riseTime);
    const root = this.player.model.root;
    root.position.set(f.x, 0.16 * Math.sin(tilt * Math.PI / 2), f.z);
    root.rotation.set(tilt * (Math.PI / 2), f.yaw, 0, 'YXZ');
    this.player.x = f.x; this.player.z = f.z; this.player.heading = f.yaw; this.player.speed = sp;
    this.player.model.update(dt, 0, false);
    if (f.t >= total) {
      root.rotation.set(0, f.yaw, 0); root.position.set(f.x, 0, f.z);
      this.state = 'foot';
      this.player.externalControl = false;
    }
  }

  // ── transición suave del camba (subir/bajar) ──
  private beginBlend(toPos: THREE.Vector3, toQuat: THREE.Quaternion, world: boolean, done?: () => void): void {
    const root = this.player.model.root;
    this.blendFrom.pos.copy(root.position); this.blendFrom.quat.copy(root.quaternion);
    this.blendTo = { pos: toPos, quat: toQuat, world };
    this.blendT = 0;
    this.onFinishBlend = done ?? null;
  }

  private stepBlend(dt: number): void {
    if (!this.blendTo || this.blendT >= 1) return;
    this.blendT = Math.min(1, this.blendT + dt / BLEND);
    const k = this.blendT * this.blendT * (3 - 2 * this.blendT);
    const root = this.player.model.root;
    root.position.lerpVectors(this.blendFrom.pos, this.blendTo.pos, k);
    root.quaternion.slerpQuaternions(this.blendFrom.quat, this.blendTo.quat, k);
    if (this.blendT >= 1) {
      this.blendTo = null;
      const cb = this.onFinishBlend; this.onFinishBlend = null;
      cb?.();
    }
  }

  // ── HUD y depuración ──
  private updateHud(debugOn: boolean): void {
    const v = this.active ?? this.nearby ?? this.vehicles[0];
    if (v) this.hud.setLabels(this.cercaExterno && !this.nearby && !this.active ? this.cercaExterno.label : v.prompts.mount, v.prompts.dismount);
    const riding = this.state === 'riding' || this.state === 'braking';
    this.hud.setActive(this.state === 'foot' && this.hayCerca, this.state === 'riding');
    this.hud.show(riding, riding ? this.active!.hud() : undefined);
    this.hud.message(this.state === 'falling' ? '¡Te caíste!' : this.state === 'braking' ? 'Frenando para bajar…' : null);
    this.zone.visible = debugOn;
    if (debugOn && this.vehicles[0]) {
      const z = this.vehicles[0];
      this.zone.position.set(z.x, 0.25, z.z);
      this.zone.scale.setScalar(z.interactRadius);
      (this.zone.material as THREE.LineBasicMaterial).color.set(this.nearby ? 0x44ff66 : 0xffe14d);
    }
  }

  debugText(): string {
    const v = this.active ?? this.vehicles[0];
    const estado = { foot: 'a pie', riding: 'montado', braking: 'frenando para bajar', falling: 'caído' }[this.state];
    const near = this.nearby ? `SÍ (${Math.hypot(this.player.x - this.nearby.x, this.player.z - this.nearby.z).toFixed(1)} m)` : 'no';
    const dist = v ? Math.hypot(this.player.x - v.x, this.player.z - v.z).toFixed(1) : '-';
    return `estado: ${estado} · zona de interacción ≤ ${v?.interactRadius} m: ${near} (dist ${dist} m)\n${v?.debugText() ?? ''}`;
  }

  /** Posiciones de los vehículos, para el minimapa. */
  markers(): { x: number; z: number }[] { return this.vehicles.map((v) => ({ x: v.x, z: v.z })); }
}
