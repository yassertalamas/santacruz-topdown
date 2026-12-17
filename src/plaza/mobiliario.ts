import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PLAZA, enZonaVistaCatedral } from '../config/plaza';
import { Solid } from '../physics/CollisionWorld';
import { getPlazaLayout, Seat, SeatKind } from './layout';

/**
 * Mobiliario de la Plaza 24 (Fase 2): bancos de hierro, asientos de lustrabotas y mesas de ajedrez de piedra.
 * Estilo videojuego: geometría low-poly y colores planos (color por vértice → un solo InstancedMesh por tipo).
 * Cada mueble define también su colisión (polígono para `CollisionWorld`) y sus puntos de asiento (`Seat`).
 * Marco local de cada mueble: mira hacia +z; el yaw lo gira como `rotation.y` de three.js.
 */
export interface Mobiliario {
  group: THREE.Group;
  /** Sólidos extra para el mundo de colisión: troncos de árboles y muebles. */
  solids: Solid[];
  seats: Seat[];
}

const COL = {
  hierro: '#26282b', madera: '#5b3a26', verde: '#2f7a4a', verdeOsc: '#25613b', rojo: '#b8353c', metal: '#9aa0a6',
  granito: '#8c3a36', granitoOsc: '#74302d', claro: '#eadfc3', oscuro: '#2b2d31', marfil: '#efe6cf', negra: '#1d1d20', taburete: '#8f8b83', tierra: '#a58a62', loseta: '#cfc6ad',
};

// ── geometría por piezas con color por vértice ──
function piece(geo: THREE.BufferGeometry, color: string, x: number, y: number, z: number, ry = 0): THREE.BufferGeometry {
  const g = geo;
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(1, 1, 1)));
  const c = new THREE.Color(color), n = g.attributes.position.count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}
const bx = (w: number, h: number, d: number, color: string, x: number, y: number, z: number) => piece(new THREE.BoxGeometry(w, h, d), color, x, y, z);
const cyl = (r0: number, r1: number, h: number, seg: number, color: string, x: number, y: number, z: number) => piece(new THREE.CylinderGeometry(r0, r1, h, seg), color, x, y, z);
const merge = (parts: THREE.BufferGeometry[]) => {
  const geos = parts.map((p) => { const q = p.index ? p.toNonIndexed() : p; q.deleteAttribute('uv'); return q; });
  return mergeGeometries(geos, false)!;
};

function bancoGeo(): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [];
  for (const sx of [-0.85, 0.85]) {
    p.push(bx(0.07, 0.46, 0.5, COL.hierro, sx, 0.23, 0.0)); // pata
    p.push(bx(0.07, 0.07, 0.5, COL.hierro, sx, 0.64, 0.03)); // brazo
    p.push(bx(0.07, 0.55, 0.07, COL.hierro, sx, 0.72, -0.23)); // montante del respaldo
  }
  for (const z of [-0.17, 0, 0.17]) p.push(bx(1.8, 0.04, 0.13, COL.madera, 0, 0.47, z)); // asiento
  for (const y of [0.68, 0.8, 0.92]) p.push(bx(1.8, 0.1, 0.03, COL.madera, 0, y, -0.25)); // respaldo
  return merge(p);
}

function lustrarGeo(): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [];
  p.push(bx(2.2, 0.02, 3.0, COL.tierra, 0, 0.0, 0.55)); // parche de tierra apisonada bajo el sillón (como en las fotos)
  p.push(bx(0.85, 0.72, 0.75, COL.verde, 0, 0.36, 0)); // cajón/base del sillón
  p.push(bx(0.72, 0.12, 0.62, COL.rojo, 0, 0.78, 0.02)); // asiento acolchado
  p.push(bx(0.85, 1.0, 0.12, COL.verde, 0, 1.2, -0.32)); // respaldo
  p.push(bx(0.66, 0.6, 0.08, COL.rojo, 0, 1.25, -0.24)); // acolchado del respaldo
  for (const sx of [-0.45, 0.45]) p.push(bx(0.08, 0.28, 0.62, COL.verde, sx, 0.98, 0.0)); // brazos
  for (const sx of [-0.2, 0.2]) { // reposapiés metálicos
    p.push(bx(0.04, 0.55, 0.04, COL.metal, sx, 0.3, 0.55));
    p.push(bx(0.16, 0.04, 0.24, COL.metal, sx, 0.58, 0.62));
  }
  p.push(bx(0.5, 0.14, 0.34, COL.verdeOsc, 0, 0.07, 0.95)); // cajón de limpiar
  p.push(bx(0.42, 0.26, 0.32, COL.verde, 0, 0.13, 1.3)); // banquito del lustrabotas
  return merge(p);
}

function ajedrezGeo(): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [];
  p.push(bx(2.6, 0.02, 3.2, COL.loseta, 0, 0.0, 0)); // losas claras bajo la mesa
  p.push(bx(1.2, 0.68, 0.62, COL.granitoOsc, 0, 0.34, 0)); // pedestal macizo
  p.push(bx(1.7, 0.1, 0.95, COL.granito, 0, 0.73, 0)); // tapa de granito rojo
  p.push(bx(0.66, 0.012, 0.66, COL.claro, 0, 0.786, 0)); // tablero (casillas claras)
  const sq = 0.66 / 8;
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    if ((i + j) % 2 === 0) continue;
    p.push(bx(sq, 0.014, sq, COL.oscuro, -0.33 + sq * (i + 0.5), 0.788, -0.33 + sq * (j + 0.5))); // casillas oscuras
  }
  // piezas simples: peones (fila 2) y piezas mayores (fila 1) de cada bando
  for (const [side, color] of [[1, COL.marfil], [-1, COL.negra]] as const) {
    for (let i = 0; i < 8; i++) {
      const x = -0.33 + sq * (i + 0.5);
      p.push(cyl(0.013, 0.018, 0.045, 5, color, x, 0.81, side * (0.33 - sq * 1.5)));
      const h = i === 3 || i === 4 ? 0.085 : 0.06;
      p.push(cyl(0.014, 0.02, h, 5, color, x, 0.793 + h / 2, side * (0.33 - sq * 0.5)));
    }
  }
  for (const sz of [-0.82, 0.82]) p.push(cyl(0.2, 0.22, 0.42, 6, COL.taburete, 0, 0.21, sz)); // taburetes de piedra
  return merge(p);
}

// ── colisión ──
function polySolid(pts: [number, number][], height: number): Solid {
  const flat = pts.flatMap(([x, z]) => [x, z]);
  const xs = pts.map((q) => q[0]), zs = pts.map((q) => q[1]);
  return { rings: [flat], minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs), height, stamp: 0 };
}
/** Rectángulo con centro local (lx, lz) respecto a (x, z), de w×d, girado `yaw`. */
export function rectSolid(x: number, z: number, yaw: number, lx: number, lz: number, w: number, d: number, height: number): Solid {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const pts: [number, number][] = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([ax, az]) => {
    const px = ax + lx, pz = az + lz; // local → mundo con rotation.y = yaw: dx = px·cos + pz·sin, dz = −px·sin + pz·cos
    return [x + px * c + pz * s, z - px * s + pz * c] as [number, number];
  });
  return polySolid(pts, height);
}
export function discSolid(x: number, z: number, r: number, height: number): Solid {
  const pts: [number, number][] = [];
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; pts.push([x + Math.cos(a) * r / Math.cos(Math.PI / 8), z + Math.sin(a) * r / Math.cos(Math.PI / 8)]);}
  return polySolid(pts, height);
}

function distSeg(x: number, z: number, s: number[]): number {
  const dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / l2));
  return Math.hypot(s[0] + t * dx - x, s[1] + t * dz - z);
}

export function createMobiliario(monumento: [number, number]): Mobiliario {
  const L = getPlazaLayout();
  const cfg = PLAZA.mobiliario;
  const group = new THREE.Group();
  const solids: Solid[] = [];
  const seats: Seat[] = [];
  const ALTURA: Record<SeatKind, number> = { banco: 0.52, lustrar: 0.9, lustrador: 0.36, ajedrez: 0.47 };
  /** `acceso` se da en el marco del mueble (desde el punto del asiento, medido en su propio giro `yaw` de mirada). */
  const addSeat = (kind: SeatKind, x: number, z: number, yaw: number, furniture: number, acc: [number, number]) =>
    seats.push({ id: seats.length, kind, x, z, yaw, y: ALTURA[kind], acceso: [x + acc[0], z + acc[1]], furniture, ocupadoPor: null });
  /** Posición local (lx, lz) de un mueble en (x, z) con giro yaw, en el mundo. */
  const toWorld = (x: number, z: number, yaw: number, lx: number, lz: number): [number, number] => [x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z - lx * Math.sin(yaw) + lz * Math.cos(yaw)];

  // ── troncos de árboles (la plaza antes no tenía colisión en ellos) ──
  for (const t of L.trees) solids.push(discSolid(t.x, t.z, t.r * 0.9, 9));

  const placed: { x: number; z: number }[] = []; // muebles ya colocados (para separarlos)
  const freeOf = (x: number, z: number, minTree: number, minPath: number, same: { x: number; z: number }[], minSame: number) =>
    L.inPlaza(x, z) &&
    Math.hypot(x - monumento[0], z - monumento[1]) > cfg.radioMonumento &&
    Math.hypot(x - cfg.despejado[0], z - cfg.despejado[1]) > cfg.despejado[2] &&
    !L.trees.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + minTree) &&
    !L.segs.some((s) => distSeg(x, z, s) < minPath) &&
    !same.some((o) => Math.hypot(o.x - x, o.z - z) < minSame) &&
    !placed.some((o) => Math.hypot(o.x - x, o.z - z) < 3.5); // nunca pegados a otro mueble
  const atrio = PLAZA.vista.atrio;
  const enAtrio = (x: number, z: number) => x > atrio[0] && x < atrio[2] && z > atrio[1] && z < atrio[3];

  // ── bancos: a lo largo de los caminos, de cara al camino ──
  const bancos: { x: number; z: number; yaw: number }[] = [];
  let flip = 1;
  for (const s of L.segs) {
    const len = Math.hypot(s[2] - s[0], s[3] - s[1]); if (len < 5) continue;
    const ux = (s[2] - s[0]) / len, uz = (s[3] - s[1]) / len;
    for (let d = cfg.bancos.separacion * 0.5; d < len; d += cfg.bancos.separacion) {
      if (bancos.length >= cfg.bancos.max) break;
      flip = -flip;
      const nx = -uz * flip, nz = ux * flip; // normal hacia el lado elegido
      const x = s[0] + ux * d + nx * cfg.bancos.lateral, z = s[1] + uz * d + nz * cfg.bancos.lateral;
      if (enAtrio(x, z) || !freeOf(x, z, 1.4, cfg.bancos.lateral - 0.5, bancos, 6)) continue;
      const yaw = Math.atan2(-nx, -nz); // mira hacia el camino
      bancos.push({ x, z, yaw }); placed.push({ x, z });
    }
  }
  // ── asientos de lustrabotas: bajo árboles de sombra, al borde de un camino ──
  const lustrar: { x: number; z: number; yaw: number }[] = [];
  const cand = L.trees.filter((t) => t.kind === 'shade' && !enZonaVistaCatedral(t.x, t.z, 4)).sort((a, b) => a.x - b.x || a.z - b.z);
  for (const t of cand) {
    if (lustrar.length >= cfg.lustrar.cantidad) break;
    let best: number[] | null = null, bd = 1e9;
    for (const s of L.segs) { const d = distSeg(t.x, t.z, s); if (d < bd) { bd = d; best = s; } }
    if (!best || bd < 3 || bd > 9) continue;
    // punto del camino más cercano → el sillón mira hacia allí
    const dx = best[2] - best[0], dz = best[3] - best[1], l2 = dx * dx + dz * dz;
    const k = Math.max(0, Math.min(1, ((t.x - best[0]) * dx + (t.z - best[1]) * dz) / l2));
    const px = best[0] + k * dx, pz = best[1] + k * dz, dd = Math.hypot(px - t.x, pz - t.z);
    const fx = (px - t.x) / dd, fz = (pz - t.z) / dd;
    const off = Math.max(t.r + 1.0, Math.min(t.r + 1.8, bd - 1.7)); // bajo la copa, sin pisar el camino
    const x = t.x + fx * off, z = t.z + fz * off;
    if (!freeOf(x, z, 0.55, 1.4, lustrar, cfg.lustrar.separacionMin)) continue;
    // la huella del conjunto (sillón + banquito) no debe pisar otro tronco
    const [ex, ez] = toWorld(x, z, Math.atan2(fx, fz), 0, 1.3);
    if (L.trees.some((o) => Math.hypot(o.x - ex, o.z - ez) < o.r + 0.6)) continue;
    lustrar.push({ x, z, yaw: Math.atan2(fx, fz) }); placed.push({ x, z });
  }
  // ── mesas de ajedrez de piedra: junto a los caminos, fuera del corredor de vista ──
  const mesas: { x: number; z: number; yaw: number }[] = [];
  for (const s of L.segs) {
    const len = Math.hypot(s[2] - s[0], s[3] - s[1]); if (len < 8) continue;
    const ux = (s[2] - s[0]) / len, uz = (s[3] - s[1]) / len;
    for (let d = len * 0.4; d < len && mesas.length < cfg.ajedrez.cantidad; d += len * 0.35) for (const side of [1, -1]) {
      if (mesas.length >= cfg.ajedrez.cantidad) break;
      const x = s[0] + ux * d - uz * side * cfg.ajedrez.lateral, z = s[1] + uz * d + ux * side * cfg.ajedrez.lateral;
      if (enZonaVistaCatedral(x, z) || !freeOf(x, z, 2.6, cfg.ajedrez.lateral - 1, mesas, cfg.ajedrez.separacionMin)) continue;
      mesas.push({ x, z, yaw: Math.atan2(ux, uz) + Math.PI / 2 }); placed.push({ x, z }); // los taburetes quedan a lo largo del camino
      break;
    }
  }

  // ── instancias, asientos y colisión ──
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const inst = (geo: THREE.BufferGeometry, list: { x: number; z: number; yaw: number }[]) => {
    const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    list.forEach((o, i) => im.setMatrixAt(i, m.compose(new THREE.Vector3(o.x, 0.05, o.z), q.setFromAxisAngle(up, o.yaw), new THREE.Vector3(1, 1, 1))));
    im.count = list.length; im.castShadow = true; im.receiveShadow = true; im.instanceMatrix.needsUpdate = true;
    group.add(im);
  };
  inst(bancoGeo(), bancos);
  bancos.forEach((b, i) => {
    for (const lx of [-0.55, 0, 0.55]) { const [sx, sz] = toWorld(b.x, b.z, b.yaw, lx, 0.05); addSeat('banco', sx, sz, b.yaw, i, [Math.sin(b.yaw) * 1.15, Math.cos(b.yaw) * 1.15]); }
    solids.push(rectSolid(b.x, b.z, b.yaw, 0, 0, 1.9, 0.6, 0.9));
  });
  inst(lustrarGeo(), lustrar);
  lustrar.forEach((c, i) => {
    const [cx, cz] = toWorld(c.x, c.z, c.yaw, 0, 0.0); addSeat('lustrar', cx, cz, c.yaw, i, [Math.cos(c.yaw) * 1.1 + Math.sin(c.yaw) * 0.2, -Math.sin(c.yaw) * 1.1 + Math.cos(c.yaw) * 0.2]);
    const [sx, sz] = toWorld(c.x, c.z, c.yaw, 0, 1.3); addSeat('lustrador', sx, sz, c.yaw + Math.PI, i, [Math.cos(c.yaw) * 0.95, -Math.sin(c.yaw) * 0.95]);
    solids.push(rectSolid(c.x, c.z, c.yaw, 0, 0.2, 0.95, 1.3, 1.3));
  });
  inst(ajedrezGeo(), mesas);
  mesas.forEach((t, i) => {
    for (const lz of [-0.82, 0.82]) { const [sx, sz] = toWorld(t.x, t.z, t.yaw, 0, lz); { const yy = t.yaw + (lz > 0 ? Math.PI : 0); addSeat('ajedrez', sx, sz, yy, i, [-Math.sin(yy) * 1.0, -Math.cos(yy) * 1.0]); } solids.push(rectSolid(t.x, t.z, t.yaw, 0, lz, 0.42, 0.42, 0.45)); }
    solids.push(rectSolid(t.x, t.z, t.yaw, 0, 0, 1.75, 1.0, 0.85));
  });
  return { group, solids, seats };
}
