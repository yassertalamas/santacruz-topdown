import * as THREE from 'three';

let textura: THREE.CanvasTexture | null = null;
/** Degradado radial generado por código (no es una foto): el brillo suave alrededor de una luz. */
function texturaHalo(): THREE.CanvasTexture | null {
  if (textura) return textura;
  if (typeof document === 'undefined') return null; // pruebas sin navegador: sin textura
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  textura = new THREE.CanvasTexture(c);
  return textura;
}

/** Halos de luz: un solo `Points` aditivo (una draw call) con tantas luces como se quiera, sin luces reales. */
export class Halos {
  readonly points: THREE.Points;
  private readonly pos: Float32Array;
  private readonly geo = new THREE.BufferGeometry();
  private readonly mat: THREE.PointsMaterial;
  private n = 0;
  private readonly max: number;

  constructor(max: number, tamaño: number, color: string) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setDrawRange(0, 0);
    this.mat = new THREE.PointsMaterial({ map: texturaHalo() ?? undefined, size: tamaño, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color, opacity: 0 });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false; this.points.renderOrder = 5; this.points.visible = false;
  }

  get cantidad(): number { return this.n; }
  vaciar(): void { this.n = 0; }
  añadir(x: number, y: number, z: number): void { if (this.n < this.max) { const k = this.n++ * 3; this.pos[k] = x; this.pos[k + 1] = y; this.pos[k + 2] = z; } }
  /** Aplica lo añadido; `nivel` 0..1 es la intensidad (0 = invisible y sin coste). */
  aplicar(nivel: number): void {
    this.geo.setDrawRange(0, this.n); this.geo.attributes.position.needsUpdate = true;
    this.mat.opacity = Math.min(1, nivel) * 0.85;
    this.points.visible = nivel > 0.01 && this.n > 0;
  }
}
