import * as THREE from 'three';
import { PLAZA } from '../config/plaza';
import { TRAFICO } from '../config/trafico';
import { MapData } from '../map/MapData';
import { Solid } from '../physics/CollisionWorld';
import { discSolid, rectSolid } from '../plaza/mobiliario';
import { Peatonal } from '../plaza/layout';
import { PALETTE } from '../world/colors';
import { RedTrafico } from './Carril';
import { Cruce } from './Cruces';

export interface CallesPeatonales {
  group: THREE.Group;
  solids: Solid[];
  cruces: Cruce[];
  peatonales: Peatonal[];
}

const PISO_Y = 0.06;
const CRUCE_Y = 0.088;

/** Cinta plana de ancho `ancho` a lo largo de una polilínea (con discos en los vértices para que las curvas no dejen huecos). */
function cinta(pts: [number, number][], ancho: number, y: number, out: number[]): void {
  const hw = ancho / 2;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz);
    if (l < 1e-6) continue;
    const nx = (-dz / l) * hw, nz = (dx / l) * hw;
    const q = [ax + nx, az + nz, ax - nx, az - nz, bx - nx, bz - nz, bx + nx, bz + nz];
    for (const [a, b, c] of [[0, 2, 1], [0, 3, 2]] as const) for (const k of [a, b, c]) out.push(q[k * 2], y, q[k * 2 + 1]);
  }
  for (const [cx, cz] of pts) for (let i = 0; i < 10; i++) {
    const a0 = (i / 10) * Math.PI * 2, a1 = ((i + 1) / 10) * Math.PI * 2;
    out.push(cx, y, cz, cx + Math.cos(a1) * hw, y, cz + Math.sin(a1) * hw, cx + Math.cos(a0) * hw, y, cz + Math.sin(a0) * hw);
  }
}

/** Rectángulo plano centrado en (cx, cz), de `along` (dirección t) por `across` (dirección e). */
function rect(cx: number, cz: number, tx: number, tz: number, ex: number, ez: number, along: number, across: number, y: number, out: number[]): void {
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [cx + tx * a * along / 2 + ex * b * across / 2, cz + tz * a * along / 2 + ez * b * across / 2]);
  for (const [a, b, d] of [[0, 2, 1], [0, 3, 2]] as const) for (const k of [a, b, d]) out.push(c[k][0], y, c[k][1]);
}

function malla(pos: number[], color: string, offset = 0): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, polygonOffset: offset !== 0, polygonOffsetFactor: offset, polygonOffsetUnits: offset }));
  m.receiveShadow = true;
  return m;
}

/**
 * Las dos calles peatonales (piso de losetas como la plaza, sin líneas de carril) y, en cada esquina donde se encuentran
 * con una calle con tráfico: bolardos y macetones que cierran el paso a los autos y un cruce peatonal en la calle.
 */
export function crearPeatonales(map: MapData, red: RedTrafico, libre: (x: number, z: number, r: number) => boolean = () => true): CallesPeatonales {
  const T = TRAFICO, X = T.cruce;
  const group = new THREE.Group();
  const solids: Solid[] = [];
  const cruces: Cruce[] = [];
  const peatonales: Peatonal[] = [];
  const piso: number[] = [], juntas: number[] = [], cebra: number[] = [];
  const bolardos: { x: number; z: number }[] = [], macetas: { x: number; z: number; yaw: number }[] = [];
  const [mx, mz] = PLAZA.monumento;

  // eje de cada calle con tráfico: punto medio de sus carriles
  const eje = red.porCalle.map((cs) => Array.from({ length: cs[0].n }, (_, i) => {
    const ps = cs.map((c) => c.muestra(i));
    return { x: ps.reduce((a, p) => a + p.x, 0) / ps.length, z: ps.reduce((a, p) => a + p.z, 0) / ps.length, yaw: ps[0].yaw };
  }));

  for (const cfg of T.peatonales) {
    const r = map.roads.find((q) => q.id === cfg.via);
    if (!r) throw new Error(`Calles peatonales: no existe la vía OSM ${cfg.via}`);
    const pts: [number, number][] = [];
    for (let i = 0; i < r.pts.length; i += 2) pts.push([r.pts[i], r.pts[i + 1]]);
    peatonales.push({ nombre: cfg.nombre, pts, ancho: T.peatonalAncho });
    cinta(pts, T.peatonalAncho, PISO_Y, piso);
    // juntas de loseta cada 2.5 m, a lo ancho
    let acum = 0;
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l;
      for (let d = 2.5 - (acum % 2.5); d < l; d += 2.5) rect(ax + ux * d, az + uz * d, ux, uz, -uz, ux, 0.07, T.peatonalAncho, PISO_Y + 0.004, juntas);
      acum += l;
    }

    // extremos de la peatonal que tocan una calle con tráfico
    for (const fin of [0, 1]) {
      const P = fin === 0 ? pts[0] : pts[pts.length - 1];
      let ci = -1, ii = 0, mejor = 14;
      eje.forEach((e, c) => e.forEach((p, i) => { const d = Math.hypot(p.x - P[0], p.z - P[1]); if (d < mejor) { mejor = d; ci = c; ii = i; } }));
      if (ci < 0) continue;
      const e = eje[ci], paso = red.porCalle[ci][0].paso;
      // lado de la plaza: el que queda más cerca del monumento
      const k = Math.round(X.distancia / paso);
      const sentido = Math.hypot(e[Math.max(0, ii - k)].x - mx, e[Math.max(0, ii - k)].z - mz) < Math.hypot(e[Math.min(e.length - 1, ii + k)].x - mx, e[Math.min(e.length - 1, ii + k)].z - mz) ? -1 : 1;
      // el cruce se coloca hacia la plaza; si a un lado o al otro de la calzada no hay acera libre (un edificio pegado, un árbol),
      // se desplaza a lo largo de la calle hasta que ambos lados de espera sean transitables
      const dEsp = X.semiCalzada + X.espera;
      let c0 = e[Math.max(0, Math.min(e.length - 1, ii + sentido * k))], ex = 0, ez = 0, tx = 0, tz = 0, hallado = false;
      for (const dist of [X.distancia, 4.5, 8.5, 10.5, 12.5, 2.5, 14.5, -2.5, -4.5]) {
        const ic = Math.max(0, Math.min(e.length - 1, ii + sentido * Math.round(dist / paso)));
        const q = e[ic], qtx = Math.sin(q.yaw), qtz = Math.cos(q.yaw);
        let qex = qtz, qez = -qtx; // transversal; se orienta de A (plaza) a B
        if ((mx - q.x) * qex + (mz - q.z) * qez > 0) { qex = -qex; qez = -qez; }
        const buenos = [-dEsp, dEsp].every((d) => libre(q.x + qex * d, q.z + qez * d, 0.35) && libre(q.x + qex * d + qtx * 2.5, q.z + qez * d + qtz * 2.5, 0.3) && libre(q.x + qex * d - qtx * 2.5, q.z + qez * d - qtz * 2.5, 0.3));
        if (buenos) { c0 = q; tx = qtx; tz = qtz; ex = qex; ez = qez; hallado = true; break; }
      }
      if (!hallado) { console.warn(`[tráfico] ${T.calles[ci].nombre}: no hay acera libre para el cruce junto a ${cfg.nombre}; se omite`); continue; }
      cruces.push({
        id: cruces.length, calle: ci, nombre: `${T.calles[ci].nombre} × ${cfg.nombre}`, x: c0.x, z: c0.z, tx, tz, ex, ez,
        semiLargo: X.semiLargo, semiCalzada: X.semiCalzada,
        espera: [[c0.x - ex * dEsp, c0.z - ez * dEsp], [c0.x + ex * dEsp, c0.z + ez * dEsp]],
        s: red.porCalle[ci].map((c) => { let b = 0, bd = Infinity; for (let j = 0; j < c.n; j++) { const p = c.muestra(j); const d = Math.hypot(p.x - c0.x, p.z - c0.z); if (d < bd) { bd = d; b = j; } } return b * c.paso; }),
        reservas: 0, ocupado: false,
      });
      // cebra: franjas paralelas al sentido de la calle, repartidas a lo ancho de la calzada
      const n = Math.floor((2 * X.semiCalzada - 0.4) / 0.9);
      for (let j = 0; j < n; j++) { const off = (j - (n - 1) / 2) * 0.9; rect(c0.x + ex * off, c0.z + ez * off, tx, tz, ex, ez, X.semiLargo * 2, 0.45, CRUCE_Y, cebra); }

      // bolardos y macetones en la boca de la peatonal (borde de la calzada, lado de la plaza)
      const ci0 = e[ii], t2x = Math.sin(ci0.yaw), t2z = Math.cos(ci0.yaw);
      let n2x = t2z, n2z = -t2x;
      if ((mx - ci0.x) * n2x + (mz - ci0.z) * n2z < 0) { n2x = -n2x; n2z = -n2z; }
      const bx = ci0.x + n2x * (X.semiCalzada + 0.5), bz = ci0.z + n2z * (X.semiCalzada + 0.5);
      const B = T.bolardos, lejos = (x: number, z: number, r: number) => cruces.every((q) => q.espera.every((pt) => Math.hypot(pt[0] - x, pt[1] - z) > r));
      for (let j = 0; j < B.cantidad; j++) { const w = (j - (B.cantidad - 1) / 2) * B.separacion, bx2 = bx + t2x * w, bz2 = bz + t2z * w; if (lejos(bx2, bz2, 1.1)) bolardos.push({ x: bx2, z: bz2 }); }
      const ancho2 = T.peatonalAncho / 2 + 0.7;
      for (const lado of [-1, 1]) { const mx2 = bx + t2x * ancho2 * lado, mz2 = bz + t2z * ancho2 * lado; if (lejos(mx2, mz2, 1.5) && libre(mx2, mz2, 0.6)) macetas.push({ x: mx2, z: mz2, yaw: ci0.yaw }); }
    }
  }

  // piso y juntas
  group.add(malla(piso, PALETTE.plaza, -1));
  group.add(malla(juntas, '#c4bba3', -2));
  group.add(malla(cebra, '#f1eee4', -3));

  // bolardos: poste gris oscuro con banda amarilla reflectante
  const poste = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.14, 0.85, 8), new THREE.MeshLambertMaterial({ color: '#3a3e45', flatShading: true }), Math.max(1, bolardos.length));
  const banda = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.125, 0.125, 0.1, 8), new THREE.MeshLambertMaterial({ color: '#e6b422', flatShading: true }), Math.max(1, bolardos.length));
  const d = new THREE.Object3D();
  bolardos.forEach((b, i) => {
    d.position.set(b.x, PISO_Y + 0.425, b.z); d.updateMatrix(); poste.setMatrixAt(i, d.matrix);
    d.position.set(b.x, PISO_Y + 0.72, b.z); d.updateMatrix(); banda.setMatrixAt(i, d.matrix);
    solids.push(discSolid(b.x, b.z, 0.16, 0.9));
  });
  // macetones: cajón de hormigón con un arbusto encima
  const cajon = new THREE.InstancedMesh(new THREE.BoxGeometry(0.95, 0.65, 0.95), new THREE.MeshLambertMaterial({ color: '#a39b8b', flatShading: true }), Math.max(1, macetas.length));
  const arbusto = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.62, 0), new THREE.MeshLambertMaterial({ color: '#4f8f45', flatShading: true }), Math.max(1, macetas.length));
  macetas.forEach((m, i) => {
    d.position.set(m.x, PISO_Y + 0.325, m.z); d.rotation.set(0, m.yaw, 0); d.updateMatrix(); cajon.setMatrixAt(i, d.matrix);
    d.position.set(m.x, PISO_Y + 0.95, m.z); d.updateMatrix(); arbusto.setMatrixAt(i, d.matrix);
    solids.push(rectSolid(m.x, m.z, m.yaw, 0, 0, 0.95, 0.95, 1.4));
  });
  for (const im of [poste, banda, cajon, arbusto]) { im.count = im === poste || im === banda ? bolardos.length : macetas.length; im.castShadow = true; im.receiveShadow = true; im.instanceMatrix.needsUpdate = true; group.add(im); }

  return { group, solids, cruces, peatonales };
}
