import * as THREE from 'three';

/**
 * Pedazos que salen volando cuando algo se rompe (los kioscos de la feria): cajitas de colores planos con
 * gravedad, rebote y giro, en UN solo InstancedMesh. Duran unos segundos y se encogen hasta desaparecer.
 */
const MAX = 220, VIDA = 9, G = 9.8;
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

interface Pieza { x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; rz: number; wx: number; wy: number; wz: number; sx: number; sy: number; sz: number; t: number; viva: boolean }

export class Escombros {
  readonly mesh: THREE.InstancedMesh;
  private readonly piezas: Pieza[] = [];
  private sig = 0;
  private readonly M = new THREE.Matrix4(); private readonly Q = new THREE.Quaternion(); private readonly E = new THREE.Euler(); private readonly P = new THREE.Vector3(); private readonly S = new THREE.Vector3();
  private readonly color = new THREE.Color();

  constructor() {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ flatShading: true }), MAX);
    this.mesh.castShadow = true; this.mesh.frustumCulled = false;
    for (let i = 0; i < MAX; i++) {
      this.mesh.setMatrixAt(i, ZERO); this.mesh.setColorAt(i, this.color.set('#ffffff'));
      this.piezas.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0, sx: 0, sy: 0, sz: 0, t: 0, viva: false });
    }
  }

  /** Revienta algo en (x, z) con `n` pedazos de esos colores; la fuerza principal va hacia (dx, dz) con rapidez `v`. */
  romper(x: number, z: number, colores: string[], n: number, dx: number, dz: number, v: number, alto = 1.2, radio = 1.2): void {
    const rnd = Math.random;
    for (let k = 0; k < n; k++) {
      const i = this.sig; this.sig = (this.sig + 1) % MAX;
      const p = this.piezas[i], a = rnd() * Math.PI * 2, r = rnd() * radio;
      p.x = x + Math.cos(a) * r; p.z = z + Math.sin(a) * r; p.y = 0.2 + rnd() * alto;
      const f = 0.5 + rnd() * 0.8;
      p.vx = dx * v * f + (rnd() - 0.5) * 4; p.vz = dz * v * f + (rnd() - 0.5) * 4; p.vy = 2 + rnd() * 4 + v * 0.15;
      p.rx = rnd() * 3; p.ry = rnd() * 3; p.rz = rnd() * 3; p.wx = (rnd() - 0.5) * 14; p.wy = (rnd() - 0.5) * 14; p.wz = (rnd() - 0.5) * 14;
      const big = rnd() < 0.25;
      p.sx = big ? 0.35 + rnd() * 0.5 : 0.08 + rnd() * 0.2; p.sy = 0.05 + rnd() * 0.15; p.sz = big ? 0.12 + rnd() * 0.15 : 0.08 + rnd() * 0.2;
      p.t = 0; p.viva = true;
      this.mesh.setColorAt(i, this.color.set(colores[Math.floor(rnd() * colores.length)]));
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number): void {
    let hay = false;
    for (let i = 0; i < MAX; i++) {
      const p = this.piezas[i];
      if (!p.viva) continue;
      hay = true;
      p.t += dt;
      if (p.t > VIDA) { p.viva = false; this.mesh.setMatrixAt(i, ZERO); continue; }
      p.vy -= G * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const piso = p.sy / 2;
      if (p.y < piso) {
        p.y = piso;
        if (p.vy < -1) p.vy *= -0.3; else p.vy = 0;
        const f = Math.max(0, 1 - dt * 5); p.vx *= f; p.vz *= f; p.wx *= f; p.wy *= f; p.wz *= f;
      }
      p.rx += p.wx * dt; p.ry += p.wy * dt; p.rz += p.wz * dt;
      const e = p.t > VIDA - 1.5 ? (VIDA - p.t) / 1.5 : 1; // se encoge al final
      this.E.set(p.rx, p.ry, p.rz); this.Q.setFromEuler(this.E);
      this.M.compose(this.P.set(p.x, p.y, p.z), this.Q, this.S.set(p.sx * e, p.sy * e, p.sz * e));
      this.mesh.setMatrixAt(i, this.M);
    }
    if (hay) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
