import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Building, Polygon } from '../map/MapData';
import { Solid } from '../physics/CollisionWorld';
import type { Propio } from '../world/fachadas/generar';

export interface Ctx { plaza: Polygon; plazaCenter: [number, number] }
export interface Landmark {
  id: number;
  name: string;
  /** Altura (m) que se usa para la cámara/colisión de cámara. */
  height: number;
  build(b: Building, ctx: Ctx): THREE.Object3D;
  /** Colisión extra (muros, etc.) que no forma parte de la huella OSM. */
  solids?(b: Building): Solid[];
  /** Qué caras ya tienen fachada propia; el generador viste las demás. Sin esto, se da por vestido entero. */
  propio?(b: Building, ctx: Ctx): Propio;
}

export const lambert = (color: THREE.ColorRepresentation, extra: THREE.MeshLambertMaterialParameters = {}) =>
  new THREE.MeshLambertMaterial({ color, ...extra });

/** Cara vertical de un edificio mirada desde fuera. u va de izquierda a derecha del observador. */
export interface Face {
  cx: number; cz: number; // punto medio
  len: number;
  nx: number; nz: number; // normal exterior
  rx: number; rz: number; // derecha del observador (dirección de u creciente)
}

/** Cara definida por un segmento y un punto hacia el que debe mirar (p. ej. el centro de la plaza). */
export function faceFromEdge(x0: number, z0: number, x1: number, z1: number, towardX: number, towardZ: number): Face {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const len = Math.hypot(x1 - x0, z1 - z0);
  let nx = -(z1 - z0) / len, nz = (x1 - x0) / len;
  if (nx * (towardX - cx) + nz * (towardZ - cz) < 0) { nx = -nx; nz = -nz; }
  // observador mira en dirección -n; su derecha = (nz, -nx)
  return { cx, cz, len, nx, nz, rx: nz, rz: -nx };
}

/** Punto sobre la cara en u ∈ [0,1] (izq→der) desplazado `off` m a lo largo de la normal. */
export function facePoint(f: Face, u: number, off = 0): [number, number] {
  const t = (u - 0.5) * f.len;
  return [f.cx + f.rx * t + f.nx * off, f.cz + f.rz * t + f.nz * off];
}

/** La arista de la huella más adecuada como "frente a la plaza": normal hacia el centro, larga y cercana. */
export function plazaFace(b: Building, ctx: Ctx, minLen = 6): Face {
  const p = b.pts; let best: { s: number; e: number } | null = null; let bestScore = -Infinity;
  const [tx, tz] = ctx.plazaCenter;
  for (let i = 0; i < p.length - 2; i += 2) {
    const len = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
    if (len < minLen) continue;
    const f = faceFromEdge(p[i], p[i + 1], p[i + 2], p[i + 3], tx, tz);
    const toX = tx - f.cx, toZ = tz - f.cz, d = Math.hypot(toX, toZ);
    const facing = (f.nx * toX + f.nz * toZ) / d; // 1 = mira directo a la plaza
    // la huella da "hacia fuera" si el punto un poco hacia la normal queda fuera del polígono
    const score = facing * 100 + len - d * 0.3;
    if (facing > 0.3 && score > bestScore) { bestScore = score; best = { s: i, e: i + 2 }; }
  }
  if (!best) best = { s: 0, e: 2 };
  return faceFromEdge(p[best.s], p[best.s + 1], p[best.e], p[best.e + 1], tx, tz);
}

const ring = (pts: number[]) => {
  const out: THREE.Vector2[] = [];
  for (let i = 0; i < pts.length; i += 2) out.push(new THREE.Vector2(pts[i], -pts[i + 1]));
  return out;
};

/** Prisma extruido de la huella real: paredes `wall`, tapa superior `roof`. */
export function footprintPrism(b: Building, height: number, wall: string, roof: string, y0 = 0, material?: THREE.Material): THREE.Mesh {
  const shape = new THREE.Shape(ring(b.pts));
  for (const h of b.holes ?? []) shape.holes.push(new THREE.Path(ring(h)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: height - y0, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y0, 0);
  if (material) {
    g.clearGroups();
    const m0 = new THREE.Mesh(g, material);
    m0.castShadow = m0.receiveShadow = true;
    return m0;
  }
  const cw = new THREE.Color(wall), cr = new THREE.Color(roof);
  const colors = new Float32Array(g.attributes.position.count * 3);
  for (const grp of g.groups) {
    const c = grp.materialIndex === 0 ? cr : cw;
    for (let v = grp.start; v < grp.start + grp.count; v++) c.toArray(colors, v * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.clearGroups(); g.deleteAttribute('uv');
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** Plano vertical sobre una cara, entre u0..u1 (a lo largo) e y0..y1 (altura). `uv` recorta la textura. */
export function facePlane(
  f: Face, u0: number, u1: number, y0: number, y1: number, mat: THREE.Material,
  off = 0.04, uv: [number, number, number, number] = [0, 1, 0, 1],
): THREE.Mesh {
  const w = (u1 - u0) * f.len, h = y1 - y0;
  const g = new THREE.PlaneGeometry(w, h);
  const a = g.attributes.uv;
  for (let i = 0; i < a.count; i++) {
    a.setXY(i, uv[0] + a.getX(i) * (uv[1] - uv[0]), uv[2] + a.getY(i) * (uv[3] - uv[2]));
  }
  const m = new THREE.Mesh(g, mat);
  const [px, pz] = facePoint(f, (u0 + u1) / 2, off);
  m.position.set(px, (y0 + y1) / 2, pz);
  m.rotation.y = Math.atan2(f.nx, f.nz);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

/** Caja alineada con una cara: centro en (u, off) sobre la cara, tamaño (ancho a lo largo, alto, fondo). */
export function faceBox(f: Face, u: number, off: number, y0: number, w: number, h: number, d: number, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  const [px, pz] = facePoint(f, u, off);
  m.position.set(px, y0 + h / 2, pz);
  m.rotation.y = Math.atan2(f.nx, f.nz);
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** Tejado a dos aguas (cumbrera a lo largo de x local) rotado `rotY`. Origen: centro de la base. */
export function gableRoof(cx: number, cz: number, w: number, d: number, y: number, rise: number, rotY: number, color: string, overhang = 0.6): THREE.Mesh {
  const hw = w / 2 + overhang, hd = d / 2 + overhang;
  const v = [
    -hw, 0, -hd, hw, 0, -hd, hw, 0, hd, -hw, 0, hd, // base
    -hw, rise, 0, hw, rise, 0, // cumbrera
  ];
  const idx = [0, 4, 5, 0, 5, 1, 3, 2, 5, 3, 5, 4, 0, 3, 4, 1, 5, 2];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, lambert(color, { side: THREE.DoubleSide }));
  m.position.set(cx, y, cz); m.rotation.y = rotY;
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** Tejado piramidal (cuatro aguas) sobre una base rectangular. */
export function hipRoof(cx: number, cz: number, w: number, d: number, y: number, rise: number, rotY: number, color: string, overhang = 0.5): THREE.Mesh {
  const g = new THREE.ConeGeometry(1, rise, 4, 1);
  g.rotateY(Math.PI / 4);
  g.scale((w / 2 + overhang) * Math.SQRT2, 1, (d / 2 + overhang) * Math.SQRT2);
  const m = new THREE.Mesh(g, lambert(color));
  m.position.set(cx, y + rise / 2, cz); m.rotation.y = rotY;
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** Arcada: columnas redondas con arcos sobre una cara, delante de un muro oscuro interior. */
export function arcade(f: Face, u0: number, u1: number, count: number, height: number, mat: THREE.Material, backMat: THREE.Material, off = -0.5, backOff = off - 1.4): THREE.Group {
  const g = new THREE.Group();
  const span = ((u1 - u0) * f.len) / count;
  const r = Math.min(0.32, span * 0.1);
  const archR = (span - r * 2) / 2;
  const colH = Math.max(1, height - archR - 0.3);
  for (let i = 0; i <= count; i++) {
    const u = u0 + (i / count) * (u1 - u0);
    const [px, pz] = facePoint(f, u, off);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.15, colH, 8), mat);
    c.position.set(px, colH / 2, pz); c.castShadow = true; g.add(c);
  }
  for (let i = 0; i < count; i++) {
    const u = u0 + ((i + 0.5) / count) * (u1 - u0);
    const [px, pz] = facePoint(f, u, off);
    const arch = new THREE.Mesh(new THREE.TorusGeometry(archR, r * 0.75, 5, 10, Math.PI), mat);
    arch.position.set(px, colH, pz);
    arch.rotation.y = Math.atan2(f.nx, f.nz); arch.castShadow = true; g.add(arch);
  }
  // viga/entablamento sobre los arcos y muro del fondo
  g.add(faceBox(f, (u0 + u1) / 2, off, colH + archR, (u1 - u0) * f.len, 0.45, r * 2.4, mat));
  g.add(faceBox(f, (u0 + u1) / 2, backOff, 0, (u1 - u0) * f.len, height, 0.2, backMat));
  return g;
}

/** Fusiona todas las mallas de un grupo por material (pocas draw calls). Aplica transformaciones del mundo. */
export function mergeByMaterial(root: THREE.Object3D): THREE.Group {
  root.updateMatrixWorld(true);
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const geo = m.geometry.clone();
    geo.applyMatrix4(m.matrixWorld);
    if (geo.index) { const ng = geo.toNonIndexed(); geo.dispose(); (buckets.get(m.material as THREE.Material) ?? buckets.set(m.material as THREE.Material, []).get(m.material as THREE.Material)!).push(ng); }
    else (buckets.get(m.material as THREE.Material) ?? buckets.set(m.material as THREE.Material, []).get(m.material as THREE.Material)!).push(geo);
  });
  const out = new THREE.Group();
  for (const [mat, geos] of buckets) {
    // los atributos deben coincidir entre geometrías del mismo material
    for (const g of geos) { for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(n)) g.deleteAttribute(n); }
    const hasUv = geos.every((g) => g.attributes.uv), hasCol = geos.every((g) => g.attributes.color);
    for (const g of geos) { if (!hasUv) g.deleteAttribute('uv'); if (!hasCol) g.deleteAttribute('color'); if (!g.attributes.normal) g.computeVertexNormals(); }
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = mesh.receiveShadow = true;
    out.add(mesh);
  }
  return out;
}

/** Caja con UV en metros (para texturas repetibles como el ladrillo: 1 tile = `tile` m). */
export function tiledBox(w: number, h: number, d: number, mat: THREE.Material, tile = 3): THREE.Mesh {
  const g = new THREE.BoxGeometry(w, h, d);
  const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  const uv = g.attributes.uv;
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
    const i = f * 4 + v; uv.setXY(i, uv.getX(i) * dims[f][0], uv.getY(i) * dims[f][1]);
  }
  void tile;
  const m = new THREE.Mesh(g, mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}
