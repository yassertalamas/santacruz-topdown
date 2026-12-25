import * as THREE from 'three';
import { PATINETA as C } from '../config/patineta';
import { CollisionWorld } from '../physics/CollisionWorld';
import { CambaModel } from '../player/CambaModel';
import { CameraRig, RideInput, Rideable, VehicleHud } from './Rideable';
import { createSkateboardModel, SkateboardParts } from './SkateboardModel';
import { Surface } from './Surface';

const GRAVITY_HOP = 22;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Monopatín eléctrico: física arcade (inercia, giro dependiente de la velocidad), colisiones, bordillos y batería. */
export class Skateboard implements Rideable {
  readonly id = 'patineta';
  readonly name = 'monopatín';
  readonly object = new THREE.Group();
  readonly seat = new THREE.Object3D();
  /** El conductor va de pie mirando hacia adelante. */
  readonly seatYaw = 0;
  readonly interactRadius = C.interactRadius;
  readonly prompts = { mount: 'Subir al monopatín', dismount: 'Bajar' };

  x: number;
  z: number;
  heading: number;
  speed = 0;
  battery: number = C.battery.start;
  lean = 0;
  ridden = false;
  /** Contadores de depuración/pruebas. */
  stats = { hardCrashes: 0, softBounces: 0, curbClimbs: 0, curbBounces: 0, lastImpact: 0 };

  private readonly parts: SkateboardParts;
  private hopY = 0;
  private hopV = 0;
  private bounceCd = 0;
  private wheelAngle = 0;
  private pendingCrash: { vx: number; vz: number } | null = null;
  private lastInput: RideInput = { throttle: 0, brake: 0, steer: 0, turbo: false };

  constructor(private readonly world: CollisionWorld, private readonly surface: Surface, x: number, z: number, heading: number) {
    this.x = x; this.z = z; this.heading = heading;
    this.parts = createSkateboardModel();
    this.object.add(this.parts.tilt);
    this.seat.position.set(0, this.parts.deckTop, this.parts.standZ);
    this.parts.tilt.add(this.seat);
    this.syncObject();
  }

  canMount(px: number, pz: number): boolean {
    return !this.ridden && Math.abs(this.speed) < 1.5 && Math.hypot(px - this.x, pz - this.z) <= this.interactRadius;
  }
  mount(): void { this.ridden = true; this.speed = 0; this.lean = 0; }
  dismount(): void { this.ridden = false; }
  consumeCrash(): { vx: number; vz: number } | null { const c = this.pendingCrash; this.pendingCrash = null; return c; }

  posarConductor(model: CambaModel): void { model.setRiding(true, this.speed, this.parts.grips.y - this.parts.deckTop, this.parts.grips.z - this.parts.standZ); }

  update(dtRaw: number, input: RideInput | null): void {
    const dt = Math.min(dtRaw, 0.05);
    if (dt <= 0) { this.syncObject(); return; }
    const B = C.battery;
    const inp = input ?? { throttle: 0, brake: 0, steer: 0, turbo: false };
    this.lastInput = inp;
    this.bounceCd = Math.max(0, this.bounceCd - dt);

    // ── batería ──
    if (this.ridden) {
      const drain = inp.throttle > 0 && inp.brake === 0 ? (inp.turbo ? B.drainTurbo : B.drainThrottle) * inp.throttle : B.drainIdle;
      this.battery = Math.max(0, this.battery - drain * dt);
    } else {
      this.battery = Math.min(100, this.battery + B.rechargeOnFoot * dt);
    }
    const empty = this.battery <= 0;

    // ── velocidad longitudinal ──
    const cap = empty ? C.limpSpeed : inp.turbo ? C.turboSpeed : C.maxSpeed;
    if (!this.ridden) {
      this.speed = approach(this.speed, 0, C.coastDecel * 3 * dt);
    } else if (inp.brake > 0) {
      if (this.speed > 0.3) this.speed = Math.max(0, this.speed - C.brakeDecel * inp.brake * dt);
      else this.speed = Math.max(-C.reverseSpeed, this.speed - C.reverseAccel * dt);
    } else if (inp.throttle > 0) {
      const a = (empty ? C.accel * 0.4 : inp.turbo ? C.turboAccel : C.accel) * inp.throttle;
      this.speed = this.speed < cap ? Math.min(cap, this.speed + a * dt) : Math.max(cap, this.speed - C.overSpeedDecel * dt);
    } else {
      this.speed = approach(this.speed, 0, C.coastDecel * dt);
      if (empty && this.speed > C.limpSpeed) this.speed = Math.max(C.limpSpeed, this.speed - C.overSpeedDecel * dt);
    }

    // ── giro: radio = base + k·velocidad (a más velocidad, giro más abierto) ──
    if (this.ridden && inp.steer !== 0) {
      const v = Math.abs(this.speed);
      const radius = C.turnRadiusMin + C.turnRadiusPerSpeed * v;
      const authority = 0.4 + 0.6 * Math.min(1, v / 1.5);
      const rate = (Math.max(v, 1.2) / radius) * authority;
      this.heading = wrap(this.heading - inp.steer * rate * (this.speed < -0.1 ? -1 : 1) * dt);
    }
    const leanTarget = this.ridden ? inp.steer * Math.min(1, Math.abs(this.speed) / C.leanFullSpeed) * C.leanMax : 0;
    this.lean += (leanTarget - this.lean) * (1 - Math.exp(-C.leanResponse * dt));

    this.move(dt);

    // ── animación ──
    this.hopV -= GRAVITY_HOP * dt;
    this.hopY += this.hopV * dt;
    if (this.hopY < 0) { this.hopY = 0; this.hopV = 0; }
    this.wheelAngle += (this.speed / C.wheelRadius) * dt;
    for (const w of this.parts.wheels) w.rotation.x = this.wheelAngle;
    (this.parts.rearLed.material as THREE.MeshBasicMaterial).color.set(inp.brake > 0 && this.ridden ? '#ff9a9a' : '#ff2a2a');
    this.syncObject();
  }

  /** Mueve con colisión contra edificios y bordillos; maneja rebotes y choque fuerte. */
  private move(dt: number): void {
    if (Math.abs(this.speed) < 1e-4) return;
    const hx = Math.sin(this.heading), hz = Math.cos(this.heading);
    const dx = hx * this.speed * dt, dz = hz * this.speed * dt;
    const p = this.world.move(this.x, this.z, dx, dz, C.radius);

    // Parte del avance que la pared impidió (≈ componente normal).
    const bx = dx - (p.x - this.x), bz = dz - (p.z - this.z);
    const bl = Math.hypot(bx, bz);
    if (bl / dt > 0.5 && this.bounceCd === 0) {
      this.x = p.x; this.z = p.z;
      const nx = -bx / bl, nz = -bz / bl;
      // Velocidad real contra la pared (la parte bloqueada de un solo paso subestimaría el golpe).
      this.impact(nx, nz, Math.abs(this.speed * (hx * nx + hz * nz)), true);
      return;
    }

    // Bordillo: cambio calzada ↔ acera entre la posición anterior y la nueva.
    const was = this.surface.isRoad(this.x, this.z), now = this.surface.isRoad(p.x, p.z);
    if (was !== now) {
      const n = this.surface.normalToward(p.x, p.z, was) ?? [-hx * Math.sign(this.speed || 1), -hz * Math.sign(this.speed || 1)];
      const normalSpeed = Math.abs(this.speed * (hx * n[0] + hz * n[1]));
      if (this.ridden && normalSpeed > C.curbMaxNormalSpeed && this.bounceCd === 0) {
        this.stats.curbBounces++;
        this.impact(n[0], n[1], normalSpeed, false); // se queda en su sitio y rebota
        return;
      }
      this.stats.curbClimbs++;
      this.speed *= C.curbSpeedLoss;
      this.hopV = C.curbHop;
    }
    this.x = p.x; this.z = p.z;
  }

  /** Choque con una superficie de normal (nx, nz) (apuntando hacia fuera de la pared). */
  private impact(nx: number, nz: number, normalSpeed: number, wall: boolean): void {
    this.stats.lastImpact = normalSpeed;
    this.bounceCd = C.bounceCooldown;
    const hx = Math.sin(this.heading), hz = Math.cos(this.heading);
    if (wall && this.ridden && normalSpeed > C.crashNormalSpeed) {
      this.stats.hardCrashes++;
      this.pendingCrash = { vx: hx * this.speed, vz: hz * this.speed };
      this.speed *= -0.25;
      return;
    }
    this.stats.softBounces++;
    this.hopV = 1.0;
    const sp = Math.abs(this.speed);
    const nfrac = sp > 1e-3 ? Math.min(1, normalSpeed / sp) : 1;
    if (this.speed < 0) { this.speed = -this.speed * 0.3; return; }
    if (nfrac > 0.75) {
      this.speed = -sp * C.bounceRestitution; // de frente: rebota hacia atrás
    } else {
      this.speed = sp * C.bounceKeep; // rozando: pierde velocidad y se endereza a lo largo de la pared
      const vdotn = hx * nx + hz * nz;
      const tx = hx - vdotn * nx, tz = hz - vdotn * nz;
      if (Math.hypot(tx, tz) > 1e-4) this.heading = wrap(this.heading + wrap(Math.atan2(tx, tz) - this.heading) * 0.6);
    }
  }

  private syncObject(): void {
    this.object.position.set(this.x, 0, this.z);
    this.object.rotation.y = this.heading;
    this.parts.tilt.rotation.z = this.lean;
    this.parts.tilt.position.y = this.hopY;
  }

  /** Posiciones donde puede aparecer el camba al bajar (izquierda, derecha, delante, detrás; cada vez más lejos). */
  dismountCandidates(): [number, number][] {
    const lx = Math.cos(this.heading), lz = -Math.sin(this.heading); // izquierda de la tabla
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const out: [number, number][] = [];
    for (const d of [1.0, 1.5, 2.2, 3.2]) {
      out.push([this.x + lx * d, this.z + lz * d], [this.x - lx * d, this.z - lz * d], [this.x + fx * d, this.z + fz * d], [this.x - fx * d, this.z - fz * d]);
    }
    return out;
  }

  cameraRig(): CameraRig {
    const v = Math.abs(this.speed), K = C.camera;
    return {
      extraDist: K.extraDist + K.distPerSpeed * v,
      extraPitch: K.extraPitchPerSpeed * v,
      fov: 60 + K.fovPerSpeed * v,
      followHeading: this.speed > K.followMinSpeed ? this.heading : null,
    };
  }

  hud(): VehicleHud { return { speedKmh: Math.abs(this.speed) * 3.6, battery: this.battery }; }

  get pose(): { lean: number; speed: number } { return { lean: this.lean, speed: this.speed }; }

  debugText(): string {
    const i = this.lastInput;
    return `monopatín: ${(Math.abs(this.speed) * 3.6).toFixed(0)} km/h · batería ${this.battery.toFixed(0)}% · rumbo ${((this.heading * 180) / Math.PI).toFixed(0)}°\n` +
      `entrada W${i.throttle} S${i.brake} dir${i.steer} turbo${i.turbo ? 1 : 0} · choques fuertes ${this.stats.hardCrashes} suaves ${this.stats.softBounces}\n` +
      `bordillos subidos ${this.stats.curbClimbs} rebotes ${this.stats.curbBounces} · último impacto ${this.stats.lastImpact.toFixed(1)} m/s`;
  }
}

function approach(v: number, target: number, step: number): number {
  return v < target ? Math.min(target, v + step) : Math.max(target, v - step);
}
