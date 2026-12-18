import * as THREE from 'three';
import { CollisionWorld } from '../physics/CollisionWorld';
import { CambaModel } from './CambaModel';

export const PLAYER_RADIUS = 0.4;
const WALK_SPEED = 4.5; // m/s
const RUN_SPEED = 9;
const EYE_HEIGHT = 1.5;

/** Camba controlable (WASD/flechas, Shift) con cámara en tercera persona (ratón con pointer lock, Q/E, rueda). */
export class PlayerController {
  readonly model = new CambaModel();
  x: number;
  z: number;
  speed = 0;
  running = false;
  /** Lo pone `Game` según la energía: false = no deja correr. */
  puedeCorrer = true;

  /** Mientras es true, otro sistema (vehículo) mueve al camba; aquí solo se maneja la cámara. */
  externalControl = false;
  /** Dev: la cámara la maneja un script (capturas), no el jugador. */
  freeCamera = false;
  /** La tecla E es contextual (subir/bajar de un vehículo) y no gira la cámara. */
  eReserved = false;
  /** Objetivo de la cámara extra (vehículo): distancia/elevación extra, fov y rumbo a seguir. */
  rig = { extraDist: 0, extraPitch: 0, fov: 60, followHeading: null as number | null, response: 4 };
  heading = 0; // yaw del modelo
  private camYaw = 0; // dirección hacia donde mira la cámara (0 = norte, -z)
  private camPitch = 0.55; // elevación sobre el horizonte
  private camDist = 9;
  private readonly smoothTarget = new THREE.Vector3();
  readonly keys = new Set<string>();
  private curExtraDist = 0;
  private curExtraPitch = 0;

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly canvas: HTMLCanvasElement,
    private readonly world: CollisionWorld,
    x: number, z: number,
  ) {
    this.x = x; this.z = z;
    this.smoothTarget.set(x, EYE_HEIGHT, z);

    window.addEventListener('keydown', (e) => { this.keys.add(e.code); });
    window.addEventListener('keyup', (e) => { this.keys.delete(e.code); });
    window.addEventListener('blur', () => this.keys.clear());
    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== this.canvas) return;
      this.girarCamara(e.movementX, e.movementY);
    });
    canvas.addEventListener('wheel', (e) => {
      this.acercar(Math.sign(e.deltaY) * 0.8);
      e.preventDefault();
    }, { passive: false });
  }

  /** Gira la cámara según lo que se movió el ratón o el dedo (px). */
  girarCamara(dx: number, dy: number): void {
    this.camYaw -= dx * 0.0025;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0025, 0.05, 1.3);
  }

  /** Aleja (positivo) o acerca la cámara, en metros. */
  acercar(d: number): void { this.camDist = THREE.MathUtils.clamp(this.camDist + d, 3, 18); }

  /** Dirección hacia la que mira la cámara (0 = norte). */
  get viewYaw(): number { return this.camYaw; }

  private down(...codes: string[]): number { return codes.some((c) => this.keys.has(c)) ? 1 : 0; }

  update(dtRaw: number): void {
    const dt = Math.min(dtRaw, 0.05); // limita picos de lag; la colisión además usa subpasos
    // Cámara con teclado (útil sin ratón capturado).
    this.camYaw += (this.down('KeyQ') - (this.eReserved ? 0 : this.down('KeyE'))) * 1.8 * dt;

    if (this.externalControl) { this.updateCamera(dt); return; }
    const ix = this.down('KeyD', 'ArrowRight') - this.down('KeyA', 'ArrowLeft');
    const iy = this.down('KeyW', 'ArrowUp') - this.down('KeyS', 'ArrowDown');
    this.running = this.puedeCorrer && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));

    // Dirección relativa a la cámara: adelante = (-sin yaw, -cos yaw), derecha = (cos yaw, -sin yaw).
    const fx = -Math.sin(this.camYaw), fz = -Math.cos(this.camYaw);
    const rx = Math.cos(this.camYaw), rz = -Math.sin(this.camYaw);
    let dx = fx * iy + rx * ix, dz = fz * iy + rz * ix;
    const len = Math.hypot(dx, dz);

    if (len > 0) {
      dx /= len; dz /= len;
      const v = this.running ? RUN_SPEED : WALK_SPEED;
      const p = this.world.move(this.x, this.z, dx * v * dt, dz * v * dt, PLAYER_RADIUS);
      this.speed = Math.hypot(p.x - this.x, p.z - this.z) / dt;
      this.x = p.x; this.z = p.z;
      // Rotar suavemente hacia donde camina (camino más corto).
      const target = Math.atan2(dx, dz);
      let d = target - this.heading;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.heading += d * Math.min(1, dt * 14);
    } else {
      this.speed = 0;
    }

    this.model.root.position.set(this.x, 0, this.z);
    this.model.root.rotation.y = this.heading;
    this.model.update(dt, this.speed / RUN_SPEED * (this.running ? 1 : 1.6), this.running);

    this.updateCamera(dt);
  }

  private updateCamera(dt: number): void {
    // Seguimiento suave del punto de mira; el giro con el ratón es inmediato.
    const k = 1 - Math.exp(-dt * 12);
    this.smoothTarget.x += (this.x - this.smoothTarget.x) * k;
    this.smoothTarget.z += (this.z - this.smoothTarget.z) * k;
    this.smoothTarget.y = EYE_HEIGHT;

    // Cámara de vehículo: se aleja/sube con la velocidad y se coloca detrás del rumbo; al bajar vuelve suave.
    const rk = 1 - Math.exp(-dt * this.rig.response);
    this.curExtraDist += (this.rig.extraDist - this.curExtraDist) * rk;
    this.curExtraPitch += (this.rig.extraPitch - this.curExtraPitch) * rk;
    if (Math.abs(this.camera.fov - this.rig.fov) > 0.01) {
      this.camera.fov += (this.rig.fov - this.camera.fov) * rk;
      this.camera.updateProjectionMatrix();
    }
    if (this.rig.followHeading !== null) {
      const d = wrapAngle(this.rig.followHeading + Math.PI - this.camYaw);
      this.camYaw += d * Math.min(1, dt * 1.6);
    }
    const dist = this.camDist + this.curExtraDist;
    const pitch = Math.min(1.3, this.camPitch + this.curExtraPitch);
    const cp = Math.cos(pitch);
    const ox = Math.sin(this.camYaw) * cp * dist;
    const oy = Math.sin(pitch) * dist;
    const oz = Math.cos(this.camYaw) * cp * dist;

    // Si algo (un edificio más alto que la cámara) se interpone, acercar la cámara al personaje.
    let t = 1;
    for (let s = 1; s <= 10; s++) {
      const f = s / 10;
      if (this.world.insideBuildingAbove(this.smoothTarget.x + ox * f, this.smoothTarget.z + oz * f, EYE_HEIGHT + oy * f)) {
        t = Math.max(0.12, (s - 1) / 10);
        break;
      }
    }
    if (this.freeCamera) return;
    this.camera.position.set(this.smoothTarget.x + ox * t, this.smoothTarget.y + oy * t, this.smoothTarget.z + oz * t);
    this.camera.lookAt(this.smoothTarget);
  }
}

function wrapAngle(a: number): number { return Math.atan2(Math.sin(a), Math.cos(a)); }
