import * as THREE from 'three';
import { CambaModel } from '../player/CambaModel';

/** Entrada del conductor, ya normalizada. */
export interface RideInput {
  throttle: number; // 0..1 (W)
  brake: number; // 0..1 (S): frena y, parado, marcha atrás
  steer: number; // -1 (izquierda) .. 1 (derecha)
  turbo: boolean;
}

export interface CameraRig {
  /** Metros extra de distancia respecto a la cámara a pie. */
  extraDist: number;
  extraPitch: number;
  fov: number;
  /** Rumbo del vehículo (rad): la cámara se va colocando detrás de él. null = libre. */
  followHeading: number | null;
}

export interface VehicleHud {
  speedKmh: number;
  battery?: number; // 0..100 (los vehículos sin batería no la muestran)
}

/**
 * Vehículo montable (patineta hoy, auto mañana). El VehicleManager maneja el estado a pie/montado,
 * la tecla E y la cámara; cada vehículo implementa su física y su modelo.
 */
export interface Rideable {
  readonly id: string;
  readonly name: string;
  readonly object: THREE.Object3D;
  /** Punto del vehículo donde se coloca el conductor (en el espacio local de `object`). */
  readonly seat: THREE.Object3D;
  /** Giro del conductor respecto al vehículo (la patineta se monta de lado). */
  readonly seatYaw: number;
  /** Pone al conductor en su postura (cada frame mientras va montado). */
  posarConductor(model: CambaModel): void;
  readonly x: number;
  readonly z: number;
  readonly heading: number;
  /** Velocidad con signo a lo largo del rumbo (m/s). */
  readonly speed: number;
  /** Inclinación lateral (rad, + = derecha) y velocidad con signo, para posar al conductor. */
  readonly pose: { lean: number; speed: number };
  readonly interactRadius: number;
  readonly prompts: { mount: string; dismount: string };

  /** ¿Se puede subir desde (px, pz)? */
  canMount(px: number, pz: number): boolean;
  mount(): void;
  dismount(): void;
  /** Avanza la física. `input` es null cuando nadie lo conduce. */
  update(dt: number, input: RideInput | null): void;
  /** Si hubo un choque fuerte desde la última llamada, lo devuelve (y lo consume). */
  consumeCrash(): { vx: number; vz: number } | null;
  /** Posiciones candidatas para que el conductor aparezca al bajar, de la más a la menos preferida. */
  dismountCandidates(): [number, number][];
  cameraRig(): CameraRig;
  hud(): VehicleHud;
  debugText(): string;
}
