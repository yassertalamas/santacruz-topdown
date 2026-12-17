import * as THREE from 'three';
import { AUTO as C } from '../config/auto';
import { CollisionWorld, Dinamico } from '../physics/CollisionWorld';
import { CambaModel } from '../player/CambaModel';
import { Peatonal } from '../plaza/layout';
import { modeloGeo, ruedaGeo } from '../traffic/modelos';
import { CameraRig, RideInput, Rideable, VehicleHud } from './Rideable';
import { Surface } from './Surface';

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** La carrocería se aproxima con tres círculos a lo largo del eje. */
const RADIO = C.ancho / 2;
const CIRCULOS = [-(C.largo / 2 - RADIO), 0, C.largo / 2 - RADIO];
const PASO = 0.25;
const DESVIOS = [0.05, -0.05, 0.1, -0.1, 0.17, -0.17];

/** Centros de los círculos de un auto en (x, z) con rumbo `h`. */
export function circulosAuto(x: number, z: number, h: number): [number, number][] {
  return CIRCULOS.map((o) => [x + Math.sin(h) * o, z + Math.cos(h) * o]);
}
export const RADIO_AUTO = RADIO;

/** ¿(x, z) está en una calle peatonal? */
export function enPeatonal(peatonales: readonly Peatonal[], x: number, z: number, margen = 0): boolean {
  for (const p of peatonales) {
    for (let i = 1; i < p.pts.length; i++) {
      const [ax, az] = p.pts[i - 1], [bx, bz] = p.pts[i];
      const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(ax + dx * t - x, az + dz * t - z) < p.ancho / 2 + margen) return true;
    }
  }
  return false;
}

/**
 * Sedán conducible: modelo de bicicleta (gira según avanza), solo circula por calzada no peatonal, choca con edificios,
 * bolardos y vehículos, y frena solo ante las personas (no atropella).
 */
export class Auto implements Rideable {
  readonly id = 'auto';
  readonly name = 'auto';
  readonly object = new THREE.Group();
  readonly seat = new THREE.Object3D();
  readonly seatYaw = 0;
  readonly interactRadius = C.interactRadius;
  readonly prompts = { mount: 'Subir al auto', dismount: 'Bajar del auto' };

  x: number;
  z: number;
  heading: number;
  speed = 0;
  ridden = false;
  /** Frenando por una persona delante (para el HUD de depuración y las pruebas). */
  cediendo = false;
  stats = { choques: 0 };
  /** Personas a las que no se puede arrollar. */
  gente: () => Iterable<{ x: number; z: number }> = () => [];

  private steer = 0;
  private braking = false;
  private rueda = 0;
  private readonly ruedas: THREE.Object3D[] = [];
  private readonly delanteras: THREE.Object3D[] = [];
  private readonly luces: THREE.MeshBasicMaterial;
  private readonly rect: Dinamico = { x: 0, z: 0, yaw: 0, hw: RADIO, hl: C.largo / 2 };

  constructor(private readonly world: CollisionWorld, private readonly surface: Surface, private readonly peatonales: readonly Peatonal[], x: number, z: number, heading: number) {
    this.x = x; this.z = z; this.heading = heading;
    const g = modeloGeo(C.modelo);
    const lambert = (o: THREE.MeshLambertMaterialParameters = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, ...o });
    const malla = (geo: THREE.BufferGeometry, m: THREE.Material, sombra = true) => { const x2 = new THREE.Mesh(geo, m); x2.castShadow = sombra; x2.receiveShadow = sombra; this.object.add(x2); return x2; };
    this.luces = new THREE.MeshBasicMaterial({ vertexColors: true });
    malla(g.pintura, lambert({ color: C.color }));
    malla(g.detalles, lambert());
    if (g.vidrio) malla(g.vidrio, lambert({ transparent: true, opacity: 0.38, depthWrite: false }), false).renderOrder = 2;
    malla(g.luces, this.luces, false);
    malla(g.faros, new THREE.MeshBasicMaterial({ vertexColors: true }), false);
    const neumatico = ruedaGeo(), matRueda = lambert();
    for (const [rx, rz] of g.ruedas) {
      const giro = new THREE.Group(), rueda = new THREE.Mesh(neumatico, matRueda);
      giro.position.set(rx, g.radioRueda, rz);
      rueda.scale.set(g.anchoRueda, g.radioRueda, g.radioRueda);
      rueda.castShadow = true;
      giro.add(rueda); this.object.add(giro);
      this.ruedas.push(rueda);
      if (rz > 0) this.delanteras.push(giro);
    }
    const [cx, , cz] = g.conductor!;
    this.seat.position.set(cx, 0, cz - 0.15);
    this.object.add(this.seat);
    this.syncObject();
  }

  /** Rectángulo sólido para que ni el jugador, ni los NPCs, ni la patineta lo atraviesen. */
  solido(): Dinamico { const r = this.rect; r.x = this.x; r.z = this.z; r.yaw = this.heading; return r; }

  canMount(px: number, pz: number): boolean {
    return !this.ridden && Math.abs(this.speed) < 1.5 && Math.hypot(px - this.x, pz - this.z) <= this.interactRadius;
  }
  mount(): void { this.ridden = true; this.speed = 0; }
  dismount(): void { this.ridden = false; this.steer = 0; }
  consumeCrash(): null { return null; }
  posarConductor(model: CambaModel): void { model.setSitting(true, 0.38, false); }

  update(dtRaw: number, input: RideInput | null): void {
    const dt = Math.min(dtRaw, 0.05);
    if (dt <= 0) return;
    const inp = input ?? { throttle: 0, brake: 0, steer: 0, turbo: false };
    this.braking = this.ridden && inp.brake > 0;

    if (!this.ridden) this.speed = acercar(this.speed, 0, C.brakeDecel * dt);
    else if (inp.brake > 0) {
      if (this.speed > 0.3) this.speed = Math.max(0, this.speed - C.brakeDecel * inp.brake * dt);
      else this.speed = Math.max(-C.reverseSpeed, this.speed - C.reverseAccel * dt);
    } else if (inp.throttle > 0) {
      const cap = inp.turbo ? C.turboSpeed : C.maxSpeed, a = (inp.turbo ? C.turboAccel : C.accel) * inp.throttle;
      this.speed = this.speed < cap ? Math.min(cap, this.speed + a * dt) : Math.max(cap, this.speed - C.coastDecel * 2 * dt);
    } else this.speed = acercar(this.speed, 0, C.coastDecel * dt);

    this.steer += (inp.steer - this.steer) * Math.min(1, dt * 8);
    this.mover(dt);

    this.rueda += (this.speed / 0.31) * dt;
    for (const w of this.ruedas) w.rotation.x = this.rueda;
    for (const d of this.delanteras) d.rotation.y = -this.steer * this.anguloMax();
    this.luces.color.set(this.braking || this.cediendo ? '#ff3322' : '#5a1612');
    this.syncObject();
  }

  private anguloMax(): number { return C.giroMax / (1 + C.giroPorVelocidad * Math.abs(this.speed)); }

  /** Hueco (m) hasta la persona más próxima en la dirección de la marcha. */
  private huecoPersona(dir: number): number {
    const fx = Math.sin(this.heading) * dir, fz = Math.cos(this.heading) * dir;
    let hueco = Infinity;
    for (const p of this.gente()) {
      const dx = p.x - this.x, dz = p.z - this.z, delante = dx * fx + dz * fz;
      if (delante <= 0 || delante > 30 || Math.abs(dx * fz - dz * fx) > RADIO + 0.45) continue;
      hueco = Math.min(hueco, delante - C.largo / 2 - 0.35);
    }
    return hueco;
  }

  private mover(dt: number): void {
    this.cediendo = false;
    if (Math.abs(this.speed) < 1e-4) return;
    const dir = Math.sign(this.speed), hueco = this.huecoPersona(dir);
    let avance = Math.abs(this.speed) * dt;
    if (hueco < Infinity) {
      const vmax = Math.sqrt(2 * C.frenoPersona * Math.max(0, hueco - C.holguraPersona));
      if (Math.abs(this.speed) > vmax) { this.speed = dir * vmax; this.cediendo = true; }
      avance = Math.min(Math.abs(this.speed) * dt, Math.max(0, hueco - 0.25));
    }
    if (avance <= 0) return;
    const giro = -(Math.tan(this.steer * this.anguloMax()) / C.batalla) * dir; // rad por metro avanzado
    const n = Math.ceil(avance / PASO), ds = avance / n;
    this.world.sinExtra(() => {
      for (let i = 0; i < n; i++) {
        const h = wrap(this.heading + giro * ds);
        const antes = this.estorbos(this.x, this.z, this.heading);
        // si girando no cabe, prueba recto y luego se endereza un poco a cada lado (se desliza junto al bordillo o la pared)
        let h2: number | null = null;
        for (const c of [h, this.heading, ...DESVIOS.map((d) => wrap(this.heading + d))]) if (this.cabe(c, ds * dir, antes)) { h2 = c; break; }
        if (h2 === null) {
          if (Math.abs(this.speed) > 2) this.stats.choques++;
          this.speed = 0;
          return;
        }
        if (h2 !== h && h2 !== this.heading) this.speed *= 0.985; // rozando pierde velocidad
        this.heading = h2;
        this.x += Math.sin(h2) * ds * dir; this.z += Math.cos(h2) * ds * dir;
      }
    });
  }

  private cabe(h: number, ds: number, antes: number): boolean {
    const n = this.estorbos(this.x + Math.sin(h) * ds, this.z + Math.cos(h) * ds, h);
    return n === 0 || (antes > 0 && n <= antes); // si ya estaba atascado, puede salir
  }

  /** Cuántas cosas estorban en esa pose: círculos que tocan algo, más salirse de la calzada o entrar a una peatonal. */
  estorbos(x: number, z: number, h: number): number {
    let n = 0;
    for (const [cx, cz] of circulosAuto(x, z, h)) if (this.world.collides(cx, cz, RADIO)) n++;
    if (!this.surface.isRoad(x, z) || enPeatonal(this.peatonales, x, z, 0.5)) n++;
    return n;
  }

  private syncObject(): void {
    this.object.position.set(this.x, 0, this.z);
    this.object.rotation.y = this.heading;
  }

  dismountCandidates(): [number, number][] {
    const lx = Math.cos(this.heading), lz = -Math.sin(this.heading); // izquierda: lado del conductor
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const out: [number, number][] = [];
    for (const d of [1.6, 2.1, 2.8, 3.6]) out.push([this.x + lx * d, this.z + lz * d], [this.x - lx * d, this.z - lz * d], [this.x + fx * (d + 1.4), this.z + fz * (d + 1.4)], [this.x - fx * (d + 1.4), this.z - fz * (d + 1.4)]);
    return out;
  }

  cameraRig(): CameraRig {
    const v = Math.abs(this.speed), K = C.camara;
    return { extraDist: K.extraDist + K.distPorVelocidad * v, extraPitch: K.extraPitch, fov: 60 + K.fovPorVelocidad * v, followHeading: this.speed > 1 ? this.heading : null };
  }
  hud(): VehicleHud { return { speedKmh: Math.abs(this.speed) * 3.6 }; }
  get pose(): { lean: number; speed: number } { return { lean: 0, speed: this.speed }; }
  debugText(): string { return `auto: ${(this.speed * 3.6).toFixed(1)} km/h · choques ${this.stats.choques}${this.cediendo ? ' · cediendo el paso' : ''}`; }
}

function acercar(v: number, meta: number, paso: number): number { return v > meta ? Math.max(meta, v - paso) : Math.min(meta, v + paso); }
