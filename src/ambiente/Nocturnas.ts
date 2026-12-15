import * as THREE from 'three';
import { AMBIENTE } from '../config/ambiente';

/**
 * Las únicas luces reales de la escena (siempre 2, para que los shaders no se recompilen): un foco cálido sobre la
 * fachada de la Catedral (iluminación ornamental) y una luz tenue junto al jugador. De día están a 0.
 */
export class LucesReales {
  readonly catedral: THREE.PointLight;
  readonly jugador: THREE.PointLight;

  constructor(scene: THREE.Scene) {
    const C = AMBIENTE.luces.catedral, J = AMBIENTE.luces.jugador;
    this.catedral = new THREE.PointLight(C.color, 0, C.distancia, 1.6); this.catedral.position.set(C.x, C.y, C.z);
    this.jugador = new THREE.PointLight(J.color, 0, J.distancia, 1.6);
    scene.add(this.catedral, this.jugador);
  }

  update(luces: number, px: number, pz: number): void {
    const C = AMBIENTE.luces.catedral, J = AMBIENTE.luces.jugador;
    this.catedral.intensity = C.intensidad * luces;
    this.jugador.intensity = J.intensidad * luces;
    this.jugador.position.set(px, J.altura, pz);
  }

  /** Luces reales encendidas ahora (para F1). */
  get activas(): number { return (this.catedral.intensity > 0.01 ? 1 : 0) + (this.jugador.intensity > 0.01 ? 1 : 0); }
}
