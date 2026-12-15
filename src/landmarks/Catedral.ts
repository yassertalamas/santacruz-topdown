import * as THREE from 'three';
import { Building } from '../map/MapData';
import { Landmark, lambert, mergeByMaterial } from './kit';
import { loadAsset, loadFacade } from './textures';

/**
 * Catedral Metropolitana Basílica Menor de San Lorenzo (OSM way 302935722), sur de la plaza.
 *
 * Modelada con las fotos `images/catedral1..3` (ver ASSETS.md): dos torres iguales de cuatro cuerpos
 * (base, dos cuerpos de campanario, cuerpo del reloj/óvalos) con cúpula, linterna y cruz; cuerpo central
 * retranqueado con tres portadas, frontón y remate barroco; nave larga con techo de teja y capillas bajas.
 * Las caras son recortes de las fotos con la perspectiva corregida; el resto, ladrillo/teja tileable.
 *
 * Todo se construye en un marco local girado como la fachada de OSM (≈4.9° respecto al eje x):
 *   +x = hacia el este (a la izquierda de quien mira la fachada desde la plaza), +z = hacia el sur (adentro), y = arriba.
 *   Origen = esquina noroeste de la torre oeste. Las medidas salen de la huella de OSM:
 *   torre oeste x∈[-0.1, 10.5] z∈[0, 13.6]; torre este x∈[28.9, 39.4] z∈[0, 14.2]; cuerpo central x∈[10.5, 28.9] con el frente en z=10.6.
 */
const ID = 302935722;
const ORIGIN = { x: 905.4, z: 1196.0 };
const ROT = 0.0855;
const M = 2.5; // metros por repetición de las texturas tileables

// ── alturas (m) ──
const T = { base: 8.7, mid: 16.7, shaft: 24.9, top: 29.8, dome: 34.1, lantern: 38.0, cross: 40.5 };
const CENTER_CORNICE = 21;
const CENTER_TEX_H = 32.8; // altura que cubre la foto de la fachada central (de 0 al remate)
const BODY_H = 10.5; // naves laterales / capillas
const NAVE_WALL = 16.5;
const NAVE_RISE = 5;

type Face = '-z' | '+z' | '-x' | '+x';

export const catedral: Landmark = {
  id: ID,
  name: 'Catedral Basílica Menor de San Lorenzo',
  height: T.cross,
  build(b: Building): THREE.Object3D {
    void b; // la forma sale de la huella de OSM (en marco local), ver arriba
    const root = new THREE.Group();
    root.position.set(ORIGIN.x, 0, ORIGIN.z);
    root.rotation.y = ROT;

    // ── materiales ──
    const brick = lambert('#ffffff', { map: loadAsset('catedral/tile_brick.webp', M) });
    const brickDark = lambert('#d9b7a0', { map: loadAsset('catedral/tile_brick.webp', M) });
    const roofTile = lambert('#c9946f', { map: loadAsset('catedral/tile_roof.webp', 2.2) }); // teja envejecida: más parda que la del vecino
    const domeTex = loadAsset('catedral/tile_dome.webp', 3);
    // Cúpula: gris-malva envejecido con manchas de musgo y terracota (como en las fotos); mezcla emisiva para que no quede casi negra.
    const domeMat = new THREE.MeshLambertMaterial({ map: domeTex, color: 0x706868, emissive: 0xffffff, emissiveMap: domeTex, emissiveIntensity: 0.42 });
    const dark = lambert('#241812');
    const iron = lambert('#2b2724');
    const stone = lambert('#2a2c30');
    const photoCache = new Map<string, THREE.Material>();
    const photo = (path: string, alpha = false): THREE.Material => {
      const hit = photoCache.get(path); if (hit) return hit;
      const t = path.startsWith('facades/') ? loadFacade(ID) : loadAsset(path);
      // Foto casi sin iluminar (emisiva) + un poco de luz de escena: conserva el aspecto de la foto pero las caras se distinguen.
      const m = new THREE.MeshLambertMaterial({ map: t, color: 0x707070, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.75, alphaTest: alpha ? 0.5 : 0, side: alpha ? THREE.DoubleSide : THREE.FrontSide });
      photoCache.set(path, m); return m;
    };

    // ── utilidades en el marco local ──
    const add = (o: THREE.Object3D) => { root.add(o); return o; };
    const put = (m: THREE.Mesh, x: number, y: number, z: number) => { m.position.set(x, y, z); m.castShadow = true; root.add(m); return m; };
    const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mat: THREE.Material) => {
      const w = x1 - x0, h = y1 - y0, d = z1 - z0;
      const g = new THREE.BoxGeometry(w, h, d);
      const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; // +x −x +y −y +z −z → UV en metros
      const uv = g.attributes.uv;
      for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) { const i = f * 4 + v; uv.setXY(i, uv.getX(i) * dims[f][0] / M, uv.getY(i) * dims[f][1] / M); }
      const m = new THREE.Mesh(g, mat); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      add(m); return m;
    };
    /** Plano vertical con foto. `a..b` es el tramo horizontal (x para caras ±z, z para ±x), de menor a mayor. */
    const plane = (face: Face, a: number, b2: number, fixed: number, y0: number, y1: number, mat: THREE.Material, uv: [number, number, number, number] = [0, 1, 0, 1]) => {
      const g = new THREE.PlaneGeometry(b2 - a, y1 - y0);
      const p = g.attributes.uv; const [u0, u1, v0, v1] = uv;
      for (let i = 0; i < p.count; i++) p.setXY(i, u0 + p.getX(i) * (u1 - u0), v0 + p.getY(i) * (v1 - v0));
      const m = new THREE.Mesh(g, mat);
      const c = (a + b2) / 2, cy = (y0 + y1) / 2;
      if (face === '-z') { m.rotation.y = Math.PI; m.position.set(c, cy, fixed); }
      else if (face === '+z') { m.position.set(c, cy, fixed); }
      else if (face === '-x') { m.rotation.y = -Math.PI / 2; m.position.set(fixed, cy, c); }
      else { m.rotation.y = Math.PI / 2; m.position.set(fixed, cy, c); }
      add(m); return m;
    };

    // ── torres (idénticas en altura) ──
    interface TowerSpec {
      x0: number; x1: number; z1: number;
      front: { base: string; shaft: string; top: string };
      inner: { base?: string; shaft: string; top: string }; // cara hacia el cuerpo central
      outer: { base?: string; shaft: string; top: string }; // cara exterior
      back: { shaft: string; top: string };
      clock: boolean;
      innerFace: Face; outerFace: Face;
    }
    const tower = (s: TowerSpec) => {
      const cx = (s.x0 + s.x1) / 2, cz = s.z1 / 2;
      // cuerpos (caja de ladrillo + fotos encima). inset = retranqueo respecto a la base.
      const stages = [
        { y0: 0, y1: T.base, inset: [0, 0, 0], key: 'base' as const },
        { y0: T.base, y1: T.shaft, inset: [0.8, 0.3, 0.8], key: 'shaft' as const },
        { y0: T.shaft, y1: T.top, inset: [1.2, 0.6, 1.2], key: 'top' as const },
      ];
      for (const st of stages) {
        const ix = st.inset[0], iz = st.inset[1], ib = st.inset[2];
        const x0 = s.x0 + ix, x1 = s.x1 - ix, zf = iz, zb = s.z1 - ib;
        box(x0, x1, st.y0, st.y1, zf, zb, brick);
        const e = 0.04;
        // frente (−z), dorso (+z), interior y exterior
        plane('-z', x0, x1, zf - e, st.y0, st.y1, photo(`catedral/${s.front[st.key]}`));
        if (st.key !== 'base') plane('+z', x0, x1, zb + e, st.y0, st.y1, photo(`catedral/${s.back[st.key]}`));
        const innerX = s.innerFace === '-x' ? x0 - e : x1 + e, outerX = s.outerFace === '-x' ? x0 - e : x1 + e;
        const innerTex = s.inner[st.key], outerTex = s.outer[st.key];
        const depthEnd = st.key === 'base' ? 10.6 : zb; // la base queda tapada por el cuerpo central pasado z=10.6
        if (innerTex) plane(s.innerFace, zf, depthEnd, innerX, st.y0, st.y1, photo(`catedral/${innerTex}`));
        if (outerTex) plane(s.outerFace, zf, zb, outerX, st.y0, st.y1, photo(`catedral/${outerTex}`));
      }
      // cornisas entre cuerpos (con voladizo)
      for (const [y, grow] of [[T.base, 0.4], [T.mid, 0.2], [T.shaft, 0.35], [T.top, 0.35]] as const) {
        const i0 = y === T.base ? 0 : y === T.top ? 1.2 : 0.8;
        box(s.x0 + i0 - grow, s.x1 - i0 + grow, y - 0.28, y + 0.12, (y === T.base ? 0 : 0.3) - grow, s.z1 - (y === T.base ? 0 : 0.8) + grow, brickDark);
      }
      // cúpula (elipsoide algo apuntado) con ventanas-lucarna en los cuatro lados y moldura en la base
      const rTop = (s.x1 - s.x0 - 2.4) / 2; // radio ≈ medio ancho del cuerpo superior
      const dome = new THREE.Mesh(new THREE.SphereGeometry(rTop * 0.97, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
      dome.scale.y = (T.dome - T.top) / (rTop * 0.97);
      dome.position.set(cx, T.top + 0.05, cz); dome.castShadow = true; add(dome);
      box(cx - rTop - 0.1, cx + rTop + 0.1, T.top, T.top + 0.3, cz - rTop - 0.1, cz + rTop + 0.1, brickDark);
      const dh = rTop * 0.8;
      for (const [dx, dz, ry] of [[0, -dh, Math.PI], [0, dh, 0], [-dh, 0, -Math.PI / 2], [dh, 0, Math.PI / 2]] as const) {
        const g = new THREE.Group();
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.9, 0.7), brickDark); frame.position.y = 0.95;
        const hole = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.4, 0.8), dark); hole.position.set(0, 0.85, 0.05);
        const arch = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.62, 10, 1, false, 0, Math.PI), dark); arch.rotation.set(Math.PI / 2, 0, Math.PI / 2); arch.position.set(0, 1.55, 0.05);
        g.add(frame, hole, arch);
        g.position.set(cx + dx * 0.96, T.top + 0.7, cz + dz * 0.96); g.rotation.y = ry; add(g);
      }
      // linterna: base, ocho columnillas con núcleo oscuro, cupulita y cruz de hierro
      const Ly = T.dome - 0.2, lr = 1.35;
      put(new THREE.Mesh(new THREE.CylinderGeometry(lr + 0.25, lr + 0.4, 0.9, 8), brickDark), cx, Ly + 0.4, cz);
      put(new THREE.Mesh(new THREE.CylinderGeometry(lr - 0.15, lr - 0.15, T.lantern - Ly - 1.1, 8), dark), cx, (Ly + 0.9 + T.lantern - 0.2) / 2, cz);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        put(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, T.lantern - Ly - 1.1, 6), brick), cx + Math.cos(a) * lr, (Ly + 0.9 + T.lantern - 0.2) / 2, cz + Math.sin(a) * lr);
      }
      put(new THREE.Mesh(new THREE.CylinderGeometry(lr + 0.2, lr + 0.2, 0.35, 8), brickDark), cx, T.lantern - 0.1, cz);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(lr + 0.1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
      cap.scale.y = 0.75; cap.position.set(cx, T.lantern + 0.05, cz); add(cap);
      put(new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.3, 0.14), iron), cx, T.lantern + 1.9, cz);
      put(new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.14, 0.14), iron), cx, T.lantern + 2.5, cz);
    };

    tower({
      x0: 28.9, x1: 39.4, z1: 14.2, clock: false, innerFace: '-x', outerFace: '+x',
      front: { base: 'Ef_base.webp', shaft: 'Ef_shaft.webp', top: 'Ef_top.webp' },
      inner: { base: 'Ei_base.webp', shaft: 'Ei_shaft.webp', top: 'Ei_top.webp' },
      outer: { shaft: 'Ef_shaft.webp', top: 'Ef_top.webp' },
      back: { shaft: 'Ei_shaft.webp', top: 'Ei_top.webp' },
    });
    tower({
      x0: -0.1, x1: 10.5, z1: 13.6, clock: true, innerFace: '+x', outerFace: '-x',
      front: { base: 'Ef_base.webp', shaft: 'Wf_shaft.webp', top: 'Wf_top.webp' },
      inner: { base: 'Ei_base.webp', shaft: 'Wo_shaft.webp', top: 'Wo_top.webp' },
      outer: { base: 'Ei_base.webp', shaft: 'Wo_shaft.webp', top: 'Wo_top.webp' },
      back: { shaft: 'Wf_shaft.webp', top: 'Wf_top.webp' },
    });

    // ── cuerpo central: fachada de foto con silueta (portadas, frontón, remate) ──
    const cx0 = 10.5, cx1 = 28.9, CF = 10.6;
    // Volumen tras la fachada: más bajo en la franja de la voluta izquierda (la foto es transparente ahí por encima de ~14 m).
    box(cx0, cx1, 0, 14, CF, 30, brick);
    box(cx0, 25.0, 14, CENTER_CORNICE, CF, 30, brick);
    plane('-z', cx0, cx1, CF - 0.06, 0, CENTER_TEX_H, photo('facades/302935722.webp', true));
    box(cx0 - 0.2, 26.0, CENTER_CORNICE - 0.35, CENTER_CORNICE + 0.15, CF - 0.55, CF + 1, brickDark); // cornisa bajo el frontón (solo donde la foto tiene frontón)
    box(cx0 - 0.2, cx1 + 0.2, 0, 0.5, CF - 0.5, CF + 1, brickDark); // zócalo
    // volumen tras el frontón (para que no sea un cartón visto de lado)
    const gableShape = new THREE.Shape([new THREE.Vector2(-8.2, 0), new THREE.Vector2(8.2, 0), new THREE.Vector2(0, 5.7)]);
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 5, bevelEnabled: false });
    const gable = new THREE.Mesh(gableGeo, brickDark); gable.position.set((cx0 + cx1) / 2, CENTER_CORNICE, CF + 0.2); add(gable);
    // escalinata de piedra oscura y atrio de granito frente a la portada (como en las fotos)
    for (let i = 0; i < 5; i++) box(13, 26.4, 0, 0.14 * (i + 1), CF - 0.9 * (i + 1) - 0.4 + 0.9, CF - 0.9 * i - 0.4 + 0.9, stone);
    const atrium = new THREE.Mesh(new THREE.PlaneGeometry(cx1 - cx0 + 0.4, CF + 2), lambert('#34373c'));
    atrium.rotation.x = -Math.PI / 2; atrium.position.set((cx0 + cx1) / 2, 0.13, (CF - 2) / 2 - 0.2); atrium.receiveShadow = true; add(atrium);

    // ── cuerpo bajo (naves laterales y capillas), con la huella real de OSM ──
    const poly: [number, number][] = [[10.5, 10.6], [28.9, 10.6], [28.9, 14.2], [31.7, 14.2], [32.1, 45.3], [37.2, 45.5], [37.9, 89.6], [-2.6, 89.1], [-2.2, 46.5], [5.1, 46.5], [5.5, 13.7], [10.5, 13.6]];
    const shape = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)));
    const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: BODY_H, bevelEnabled: false });
    bodyGeo.rotateX(-Math.PI / 2);
    // grupo 0: tapas (techo de teja); grupo 1: paredes (ladrillo). Se separan para poder fusionar por material.
    for (const grp of bodyGeo.groups) {
      const part = new THREE.BufferGeometry();
      for (const name of ['position', 'normal', 'uv']) {
        const a = bodyGeo.attributes[name], n = a.itemSize;
        part.setAttribute(name, new THREE.BufferAttribute((a.array as Float32Array).slice(grp.start * n, (grp.start + grp.count) * n), n));
      }
      add(new THREE.Mesh(part, grp.materialIndex === 0 ? roofTile : brick));
    }
    for (let i = 0; i < 12; i++) { // cornisa corrida alrededor del cuerpo bajo
      const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % 12];
      const len = Math.hypot(bx - ax, bz - az); if (len < 0.5 || Math.max(az, bz) < 14.5) continue; // sin cornisa en el frente (ahí está la foto)
      const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.4, 0.5), brickDark);
      m.position.set((ax + bx) / 2, BODY_H - 0.1, (az + bz) / 2); m.rotation.y = -Math.atan2(bz - az, bx - ax); add(m);
    }

    // ── nave principal alta con techo de teja a dos aguas ──
    const nx0 = 8.5, nx1 = 29.0, nz0 = 14.2, nz1 = 88.5;
    box(nx0, nx1, BODY_H - 0.2, NAVE_WALL, nz0, nz1, brick);
    const ridge = NAVE_WALL + NAVE_RISE, mid = (nx0 + nx1) / 2, hw = (nx1 - nx0) / 2 + 0.4, len = nz1 - nz0 + 0.4;
    const pos: number[] = [], uvs: number[] = [];
    const slope = Math.hypot(hw, NAVE_RISE);
    for (const sgn of [-1, 1]) { // dos faldones
      const xe = mid + sgn * hw, xr = mid, ye = NAVE_WALL - 0.1;
      const q = [[xe, ye, nz0 - 0.2], [xr, ridge, nz0 - 0.2], [xr, ridge, nz1 + 0.2], [xe, ye, nz1 + 0.2]];
      const idx = sgn < 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
      const uvq = [[0, 0], [slope / 2.2, 0], [slope / 2.2, len / 2.2], [0, len / 2.2]];
      for (const k of idx) { pos.push(...q[k]); uvs.push(...uvq[k]); }
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); rg.computeVertexNormals();
    const roofMesh = new THREE.Mesh(rg, new THREE.MeshLambertMaterial({ map: roofTile.map, color: roofTile.color, side: THREE.DoubleSide }));
    roofMesh.castShadow = roofMesh.receiveShadow = true; add(roofMesh);
    for (const z of [nz0 - 0.1, nz1 + 0.1]) { // frontones de los extremos
      const tri = new THREE.Shape([new THREE.Vector2(-hw + 0.4, 0), new THREE.Vector2(hw - 0.4, 0), new THREE.Vector2(0, NAVE_RISE)]);
      const tm = new THREE.Mesh(new THREE.ShapeGeometry(tri), brick); tm.position.set(mid, NAVE_WALL - 0.1, z); tm.rotation.y = z < 50 ? Math.PI : 0; add(tm);
    }
    box(mid - 0.15, mid + 0.15, ridge - 0.1, ridge + 0.3, nz0, nz1, brickDark); // cumbrera

    // ── ventanas de arco en los muros largos (planas, oscuras) ──
    const win = new THREE.Shape();
    win.moveTo(-0.7, 0); win.lineTo(0.7, 0); win.lineTo(0.7, 2.2); win.absarc(0, 2.2, 0.7, 0, Math.PI, false); win.lineTo(-0.7, 0);
    const winGeo = new THREE.ShapeGeometry(win);
    const wall = (face: '+x' | '-x', x: number, zA: number, zB: number, y: number, step: number) => {
      for (let z = zA; z <= zB; z += step) {
        const w = new THREE.Mesh(winGeo, dark);
        w.position.set(x + (face === '+x' ? 0.05 : -0.05), y, z); w.rotation.y = face === '+x' ? Math.PI / 2 : -Math.PI / 2; add(w);
      }
    };
    wall('+x', 37.5, 50, 87, 3.2, 4.4); wall('-x', -2.45, 50, 87, 3.2, 4.4);
    wall('+x', 31.95, 17.5, 44, 3.2, 4.4); wall('-x', 5.25, 17.5, 44, 3.2, 4.4);
    for (const x of [nx0 - 0.04, nx1 + 0.04]) { // ventanas altas (claristorio) de la nave
      for (let z = 18; z <= 86; z += 4.4) {
        const w = new THREE.Mesh(winGeo, dark); w.scale.set(1, 0.9, 1);
        w.position.set(x, NAVE_WALL - 5.2, z); w.rotation.y = x < mid ? -Math.PI / 2 : Math.PI / 2; add(w);
      }
    }
    // puertas bajas en los laterales (como en la foto aérea)
    wall('+x', 37.5, 44, 44, 0.05, 1);

    const merged = mergeByMaterial(root);
    return merged;
  },
};
