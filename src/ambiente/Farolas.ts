import * as THREE from 'three';
import { AMBIENTE } from '../config/ambiente';
import { MapData } from '../map/MapData';
import { Halos } from './Halos';

/** Puntos donde van las farolas de las calles: a intervalos a lo largo de cada vía, a un lado y otro alternando (OSM no trae `street_lamp`). */
export function puntosFarolas(map: MapData, centro: [number, number], libre: (x: number, z: number) => boolean): [number, number][] {
  const F = AMBIENTE.farolas, out: [number, number][] = [];
  let lado = 1;
  for (const r of map.roads) {
    if (!F.vias.includes(r.highway)) continue;
    let acum = F.separacion * 0.5;
    for (let i = 0; i + 3 < r.pts.length; i += 2) {
      const x0 = r.pts[i], z0 = r.pts[i + 1], x1 = r.pts[i + 2], z1 = r.pts[i + 3];
      const l = Math.hypot(x1 - x0, z1 - z0);
      if (l < 1e-6) continue;
      const tx = (x1 - x0) / l, tz = (z1 - z0) / l, nx = -tz, nz = tx;
      while (acum <= l) {
        const x = x0 + tx * acum, z = z0 + tz * acum, d = r.width / 2 + F.lateral;
        acum += F.separacion;
        if (Math.hypot(x - centro[0], z - centro[1]) > F.alcance) continue;
        lado = -lado;
        for (const s of [lado, -lado]) { // si ese lado está ocupado (edificio) prueba el otro
          const px = x + nx * d * s, pz = z + nz * d * s;
          if (libre(px, pz)) { out.push([px, pz]); break; }
        }
      }
      acum -= l;
    }
  }
  return out;
}

/** Farolas de las calles (postes y cabezas instanciados) y halos. De día la cabeza es un gris apagado; de noche, luz cálida. */
export class Farolas {
  readonly group = new THREE.Group();
  private readonly cabezaMat = new THREE.MeshBasicMaterial({ color: '#8a8a84' });
  private readonly halos: Halos;
  private readonly apagado = new THREE.Color('#8a8a84');
  private readonly encendido = new THREE.Color(AMBIENTE.farolas.color);
  readonly total: number;

  /** `extra`: farolas ya existentes (las de la plaza) que solo reciben halo. */
  constructor(calles: [number, number][], extra: [number, number][]) {
    const F = AMBIENTE.farolas, n = calles.length;
    this.total = n + extra.length;
    const poste = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.09, F.altura, 6).translate(0, F.altura / 2, 0), new THREE.MeshLambertMaterial({ color: '#2c2f33' }), Math.max(1, n));
    const cabeza = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.16, 0.5).translate(0, F.altura + 0.05, 0), this.cabezaMat, Math.max(1, n));
    this.halos = new Halos(this.total + 8, AMBIENTE.farolas.tamañoHalo, F.color);
    const m = new THREE.Matrix4();
    calles.forEach(([x, z], i) => { m.makeTranslation(x, 0, z); poste.setMatrixAt(i, m); cabeza.setMatrixAt(i, m); this.halos.añadir(x, F.altura, z); });
    for (const [x, z] of extra) this.halos.añadir(x, 4.4, z);
    poste.count = cabeza.count = n;
    for (const im of [poste, cabeza]) { im.frustumCulled = false; this.group.add(im); }
    this.group.add(this.halos.points);
  }

  update(luces: number): void {
    this.cabezaMat.color.copy(this.apagado).lerp(this.encendido, luces);
    this.halos.aplicar(luces);
  }
}
