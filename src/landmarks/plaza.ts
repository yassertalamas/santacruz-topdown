import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MapData } from '../map/MapData';
import { lambert, mergeByMaterial } from './kit';
import { PLAZA, enZonaVistaCatedral } from '../config/plaza';
import { setPlazaLayout } from '../plaza/layout';

/**
 * Plaza 24 de Septiembre: pavimento central con diseño geométrico, monumento al Coronel Ignacio Warnes
 * (nodo OSM 1773713892), árboles de sombra, jacarandás y palmeras, banderas, farolas, bancas y arbustos.
 * Basado en las fotos de Commons (ver ASSETS.md); todo con primitivas, sin texturas externas.
 */
const MONUMENT: [number, number] = [890.6, 1135.2]; // OSM node 1773713892, proyectado en metros

function mulberry32(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function inPoly(x: number, z: number, p: number[]): boolean {
  let ins = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) ins = !ins;
  return ins;
}
function distSeg(x: number, z: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
  return Math.hypot(ax + t * dx - x, az + t * dz - z);
}

function pavingMaterial(): THREE.MeshLambertMaterial {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ddd3bb'; g.fillRect(0, 0, S, S);
  g.strokeStyle = '#6a6256'; g.lineWidth = 14;
  for (const o of [-S, 0, S]) { g.beginPath(); g.moveTo(o, 0); g.lineTo(o + S, S); g.stroke(); g.beginPath(); g.moveTo(o + S, 0); g.lineTo(o, S); g.stroke(); }
  g.strokeStyle = '#efe6cf'; g.lineWidth = 4;
  g.strokeRect(2, 2, S - 4, S - 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  t.repeat.set(6, 6);
  return new THREE.MeshLambertMaterial({ map: t });
}

function flagTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 96; c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1f8a3c'; g.fillRect(0, 0, 96, 64); g.fillStyle = '#ffffff'; g.fillRect(0, 21, 96, 22);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Posiciones (x, z) de las farolas de la plaza, para ponerles halo de noche. Se llena al construir la plaza. */
export const FAROLAS_PLAZA: [number, number][] = [];

export function createPlaza(map: MapData): THREE.Group {
  const root = new THREE.Group();
  const plaza = map.plaza;
  const [mx, mz] = MONUMENT;
  const rnd = mulberry32(24091810);

  // ── pavimento central ──
  const paved = new THREE.Mesh(new THREE.CircleGeometry(17, 40), pavingMaterial());
  paved.rotation.x = -Math.PI / 2; paved.position.set(mx, 0.045, mz); paved.receiveShadow = true;
  root.add(paved);
  const ring = new THREE.Mesh(new THREE.RingGeometry(17, 18.2, 40), lambert('#8d8574'));
  ring.rotation.x = -Math.PI / 2; ring.position.set(mx, 0.046, mz); ring.receiveShadow = true;
  root.add(ring);

  // ── monumento a Warnes ──
  const stone = lambert('#b9b3a6'), black = lambert('#16161a'), gold = lambert('#c9a24a'), bronze = lambert('#4a5b4e', { flatShading: true });
  const mono = new THREE.Group();
  const box = (w: number, h: number, d: number, m: THREE.Material, y: number) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.y = y + h / 2; mono.add(b); return b; };
  box(8, 0.25, 8, stone, 0); box(6.4, 0.25, 6.4, stone, 0.25); box(5, 0.3, 5, stone, 0.5);
  box(2.2, 5.0, 2.2, black, 0.8); box(2.7, 0.35, 2.7, black, 5.8); box(2.4, 0.3, 2.4, black, 0.8);
  for (const [dx, dz, ry] of [[0, 1.12, 0], [0, -1.12, Math.PI], [1.12, 0, Math.PI / 2], [-1.12, 0, -Math.PI / 2]] as const) {
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.3), gold); pl.position.set(dx, 3.6, dz); pl.rotation.y = ry; mono.add(pl);
  }
  // estatua: piernas/capa, torso, cabeza con sombrero y brazo en alto señalando
  const part = (geo: THREE.BufferGeometry, x: number, y: number, z: number) => { const m = new THREE.Mesh(geo, bronze); m.position.set(x, y, z); mono.add(m); return m; };
  part(new THREE.CylinderGeometry(0.38, 0.5, 1.5, 8), 0, 7.0, 0);
  part(new THREE.CylinderGeometry(0.42, 0.38, 1.1, 8), 0, 8.1, 0);
  part(new THREE.SphereGeometry(0.28, 8, 6), 0, 8.9, 0);
  part(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 8), 0, 9.12, 0);
  part(new THREE.CylinderGeometry(0.22, 0.22, 0.28, 8), 0, 9.28, 0);
  const arm = part(new THREE.CylinderGeometry(0.1, 0.1, 1.5, 6), 0.55, 8.7, 0.35); arm.rotation.set(0.5, 0, -0.7);
  const arm2 = part(new THREE.CylinderGeometry(0.1, 0.1, 1.0, 6), -0.5, 8.2, 0.1); arm2.rotation.z = 0.2;
  mono.position.set(mx, 0.05, mz);
  mono.traverse((o) => { if ((o as THREE.Mesh).isMesh) { (o as THREE.Mesh).castShadow = true; (o as THREE.Mesh).receiveShadow = true; } });
  root.add(mono);

  // ── banderas (verde-blanco-verde) ──
  const flagMat = new THREE.MeshBasicMaterial({ map: flagTexture(), side: THREE.DoubleSide });
  for (let i = 0; i < 3; i++) {
    const a = -0.9 + i * 0.9, fx = mx + Math.cos(a) * 9.5, fz = mz + 7 + Math.sin(a) * 2.5;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 6.5, 6), lambert('#c9ccd0')); pole.position.set(fx, 3.3, fz); root.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.25), flagMat); flag.position.set(fx + 1.0, 5.7, fz); root.add(flag);
  }

  // ── caminos de OSM dentro de la plaza (para evitarlos con árboles y colocar bancas/farolas) ──
  const segs: number[][] = [];
  const pathPts: [number, number][] = [];
  for (const r of map.roads) {
    if (!['footway', 'path', 'pedestrian', 'cycleway'].includes(r.highway)) continue;
    let inside = false;
    for (let i = 0; i < r.pts.length; i += 2) if (inPoly(r.pts[i], r.pts[i + 1], plaza.pts)) { inside = true; break; }
    if (!inside) continue;
    for (let i = 0; i < r.pts.length; i += 2) {
      if (inPoly(r.pts[i], r.pts[i + 1], plaza.pts)) pathPts.push([r.pts[i], r.pts[i + 1]]);
      if (i >= 2) segs.push([r.pts[i - 2], r.pts[i - 1], r.pts[i], r.pts[i + 1]]);
    }
  }
  const nearPath = (x: number, z: number) => segs.some((s) => distSeg(x, z, s[0], s[1], s[2], s[3]) < 2.6);

  // ── árboles (InstancedMesh) ──
  type T = { x: number; z: number; kind: 'shade' | 'jacaranda' | 'palm'; s: number };
  const trees: T[] = [];
  for (let x = plaza.minX + 3; x < plaza.maxX; x += 7.5) for (let z = plaza.minY + 3; z < plaza.maxY; z += 7.5) {
    const px = x + (rnd() - 0.5) * 4, pz = z + (rnd() - 0.5) * 4;
    if (!inPoly(px, pz, plaza.pts) || nearPath(px, pz) || Math.hypot(px - mx, pz - mz) < 19) continue;
    const k = rnd(), sz = 0.8 + rnd() * 0.5; // se sortea igual aunque se descarte: el resto de la arboleda no cambia
    if (enZonaVistaCatedral(px, pz)) continue; // corredor despejado hacia la Catedral (config/plaza.ts)
    trees.push({ x: px, z: pz, kind: k < 0.5 ? 'shade' : k < 0.7 ? 'jacaranda' : 'palm', s: sz });
  }
  // palmeras alineadas junto a la calle (como en las fotos)
  for (let t = 0; t < 1; t += 0.1) for (const [x, z] of [[plaza.minX + 4, plaza.minY + 4 + t * (plaza.maxY - plaza.minY - 8)], [plaza.maxX - 4, plaza.minY + 4 + t * (plaza.maxY - plaza.minY - 8)]]) {
    if (inPoly(x, z, plaza.pts) && !nearPath(x, z) && !enZonaVistaCatedral(x, z)) trees.push({ x, z, kind: 'palm', s: 1 + rnd() * 0.3 });
  }
  setPlazaLayout({
    trees: trees.map((t) => ({ x: t.x, z: t.z, kind: t.kind, r: (t.kind === 'palm' ? 0.28 : 0.5) * t.s })),
    segs,
    inPlaza: (x, z) => inPoly(x, z, plaza.pts),
  });
  const trunkGeo = new THREE.CylinderGeometry(0.7, 1, 1, 6); trunkGeo.translate(0, 0.5, 0);
  const canopyGeo = new THREE.IcosahedronGeometry(1, 1);
  const frondParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 8; i++) {
    const f = new THREE.ConeGeometry(0.45, 5, 4); f.translate(0, 2.5, 0); f.rotateZ(1.15 + (i % 2) * 0.25); f.rotateY((i / 8) * Math.PI * 2); frondParts.push(f);
  }
  const crownGeo = mergeGeometries(frondParts, false)!;
  const nShade = trees.filter((t) => t.kind !== 'palm').length, nPalm = trees.length - nShade;
  const trunks = new THREE.InstancedMesh(trunkGeo, lambert('#6b4a32'), trees.length);
  const canopies = new THREE.InstancedMesh(canopyGeo, lambert('#ffffff', { flatShading: true }), nShade);
  const crowns = new THREE.InstancedMesh(crownGeo, lambert('#ffffff', { flatShading: true, side: THREE.DoubleSide }), nPalm);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3(), col = new THREE.Color();
  let ci = 0, pi = 0;
  trees.forEach((t, i) => {
    const h = t.kind === 'palm' ? 9 * t.s : 5.5 * t.s, r = t.kind === 'palm' ? 0.28 * t.s : 0.5 * t.s;
    q.setFromEuler(new THREE.Euler(0, rnd() * 6.28, 0));
    trunks.setMatrixAt(i, m4.compose(pos.set(t.x, 0, t.z), q, sc.set(r, h, r)));
    if (t.kind === 'palm') {
      crowns.setMatrixAt(pi, m4.compose(pos.set(t.x, h, t.z), q, sc.set(t.s, t.s, t.s)));
      crowns.setColorAt(pi++, col.setHSL(0.27 + rnd() * 0.04, 0.55, 0.3 + rnd() * 0.08));
    } else {
      const cr = (t.kind === 'shade' ? 6.2 : 4.6) * t.s;
      canopies.setMatrixAt(ci, m4.compose(pos.set(t.x, h + cr * 0.45, t.z), q, sc.set(cr, cr * 0.62, cr)));
      if (t.kind === 'shade') canopies.setColorAt(ci++, col.setHSL(0.28 + rnd() * 0.05, 0.5, 0.26 + rnd() * 0.08));
      else canopies.setColorAt(ci++, col.setHSL(0.8 + rnd() * 0.05, 0.45, 0.62 + rnd() * 0.08)); // jacarandá en flor
    }
  });
  for (const m of [trunks, canopies, crowns]) { m.userData.arbol = true; m.castShadow = true; m.receiveShadow = true; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; root.add(m); }

  // ── canteros de pasto: islas redondas lejos de los caminos; el resto del piso de la plaza es pavimento ──
  {
    const C = PLAZA.cesped, v = PLAZA.vista;
    const dSeg = (x: number, z: number, ax: number, az: number, bx: number, bz: number) => distSeg(x, z, ax, az, bx, bz);
    const dBorde = (x: number, z: number) => { let b = 1e9; for (let i = 0; i < plaza.pts.length; i += 2) { const j = (i + 2) % plaza.pts.length; b = Math.min(b, dSeg(x, z, plaza.pts[i], plaza.pts[i + 1], plaza.pts[j], plaza.pts[j + 1])); } return b; };
    const cand: { x: number; z: number; r: number }[] = [];
    for (let x = plaza.minX; x < plaza.maxX; x += 2) for (let z = plaza.minY; z < plaza.maxY; z += 2) {
      if (!inPoly(x, z, plaza.pts)) continue;
      let dc = 1e9; for (const s of segs) dc = Math.min(dc, distSeg(x, z, s[0], s[1], s[2], s[3]));
      const dv = dSeg(x, z, v.from[0], v.from[1], v.to[0], v.to[1]);
      const atrio = x > v.atrio[0] - 4 && x < v.atrio[2] + 4 && z > v.atrio[1] - 4 && z < v.atrio[3] + 4;
      const r = Math.min(dc - C.margenCamino, dBorde(x, z) - C.margenBorde, Math.hypot(x - mx, z - mz) - 21, dv - (v.halfWidth - 1), C.radioMax);
      if (!atrio && r >= C.radioMin) cand.push({ x, z, r });
    }
    cand.sort((a, b) => b.r - a.r);
    const islas: { x: number; z: number; r: number }[] = [];
    for (const c of cand) if (islas.every((o) => Math.hypot(o.x - c.x, o.z - c.z) > o.r + c.r * 0.9)) islas.push(c);
    const pos: number[] = [];
    islas.forEach((c, k) => {
      const N = 22, ring: [number, number][] = [];
      for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, rr = c.r * (0.9 + 0.1 * Math.sin(a * 3 + k)); ring.push([c.x + Math.cos(a) * rr, c.z + Math.sin(a) * rr]); }
      for (let i = 0; i < N; i++) { const a = ring[i], b = ring[(i + 1) % N]; pos.push(c.x, 0.04, c.z, b[0], 0.04, b[1], a[0], 0.04, a[1]); }
    });
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gg.computeVertexNormals();
    const cesped = new THREE.Mesh(gg, new THREE.MeshLambertMaterial({ color: C.color, side: THREE.DoubleSide })); cesped.receiveShadow = true;
    root.add(cesped);
  }

  // ── arbustos alrededor del pavimento ──
  const shrubs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.9, 0), lambert('#ffffff', { flatShading: true }), 18);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + 0.1;
    shrubs.setMatrixAt(i, m4.compose(pos.set(mx + Math.cos(a) * 19.6, 0.7, mz + Math.sin(a) * 19.6), q.identity(), sc.set(1.2, 0.8, 1.2)));
    shrubs.setColorAt(i, col.setHSL(i % 3 === 0 ? 0.92 : 0.3, 0.5, i % 3 === 0 ? 0.55 : 0.3));
  }
  shrubs.castShadow = true; root.add(shrubs);

  // ── setos bajos con flores a los lados del corredor hacia la Catedral (como en las fotos: el frente queda abierto) ──
  {
    const v = PLAZA.vista, dx = v.to[0] - v.from[0], dz = v.to[1] - v.from[1], len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
    const hedge: [number, number, number][] = [];
    for (let d = 22; d < len - 2; d += 4.5) for (const side of [-1, 1]) {
      hedge.push([v.from[0] + ux * d - uz * side * (v.halfWidth + 0.6), v.from[1] + uz * d + ux * side * (v.halfWidth + 0.6), (d / 4.5 + side) % 3]);
    }
    const hs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.8, 0), lambert('#ffffff', { flatShading: true }), hedge.length);
    hedge.forEach(([x, z, k], i) => {
      hs.setMatrixAt(i, m4.compose(pos.set(x, 0.45, z), q.identity(), sc.set(1.5, 0.6, 1.5)));
      hs.setColorAt(i, col.setHSL(k < 1 ? 0.97 : 0.3, 0.55, k < 1 ? 0.5 : 0.3)); // alterna flores rojas y seto verde
    });
    hs.castShadow = true; root.add(hs);
  }

  // ── farolas y bancas junto a los senderos ──
  const lamps = new THREE.Group();
  FAROLAS_PLAZA.length = 0;
  const iron = lambert('#2c2f33'), glow = new THREE.MeshBasicMaterial({ color: '#fff0b8' });
  pathPts.filter((_, i) => i % 6 === 0).forEach(([x, z]) => {
    if (Math.hypot(x - mx, z - mz) < 18) return;
    const lx = x + 1.5, lz = z + 1.5;
    FAROLAS_PLAZA.push([lx, lz]);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 4.2, 6), iron); pole.position.set(lx, 2.1, lz); lamps.add(pole);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), glow); globe.position.set(lx, 4.4, lz); lamps.add(globe);
  });
  root.add(lamps);

  return mergeByMaterialKeepInstanced(root);
}

/** Fusiona solo las mallas normales; los InstancedMesh se conservan tal cual. */
function mergeByMaterialKeepInstanced(root: THREE.Group): THREE.Group {
  const keep: THREE.Object3D[] = [], plain = new THREE.Group();
  for (const c of [...root.children]) { if ((c as THREE.InstancedMesh).isInstancedMesh) keep.push(c); else plain.add(c); }
  const out = new THREE.Group();
  out.add(mergeByMaterial(plain), ...keep);
  return out;
}
