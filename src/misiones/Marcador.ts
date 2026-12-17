import * as THREE from 'three';

const OFERTA = '#ffd23f', ENTREGA = '#46e06a';

/** Rombo low-poly que flota y gira sobre la cabeza del vendedor con encargo o del cliente. */
export class Marcador {
  private readonly material = new THREE.MeshBasicMaterial({ color: OFERTA, fog: false });
  readonly mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.28), this.material);
  private t = 0;

  constructor() { this.mesh.scale.y = 1.5; this.mesh.visible = false; }

  update(dt: number, objetivo: { x: number; z: number; entrega: boolean } | null): void {
    this.mesh.visible = !!objetivo;
    if (!objetivo) return;
    this.t += dt;
    this.material.color.set(objetivo.entrega ? ENTREGA : OFERTA);
    this.mesh.position.set(objetivo.x, 2.7 + Math.sin(this.t * 3) * 0.15, objetivo.z);
    this.mesh.rotation.y = this.t * 1.8;
  }
}
