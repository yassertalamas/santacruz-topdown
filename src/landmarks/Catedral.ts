import * as THREE from 'three';
import { Building } from '../map/MapData';
import { Landmark, lambert, mergeByMaterial } from './kit';

/**
 * Catedral Metropolitana Basílica Menor de San Lorenzo (OSM way 302935722), sur de la plaza.
 *
 * Estilo videojuego: solo geometría low-poly y colores planos (sin fotos), en la misma línea que el resto del mapa.
 * La forma sale de las fotos de referencia: dos torres iguales de cuatro cuerpos (base con paneles, dos cuerpos de campanario
 * con arcos, cuerpo del reloj/óvalos) con cúpula, linterna y cruz; cuerpo central retranqueado con tres portadas, columnas,
 * frontón y remate barroco; nave con techo de teja y capillas bajas.
 *
 * Todo se construye en un marco local girado como la fachada de OSM (≈4.9° respecto al eje x):
 *   +x = hacia el este (a la izquierda de quien mira la fachada desde la plaza), +z = hacia el sur (adentro), y = arriba.
 *   Origen = esquina noroeste de la torre oeste. Medidas de la huella de OSM:
 *   torre oeste x∈[-0.1, 10.5] z∈[0, 13.6]; torre este x∈[28.9, 39.4] z∈[0, 14.2]; cuerpo central x∈[10.5, 28.9] con el frente en z=10.6.
 */
const ID = 302935722;
const ORIGIN = { x: 905.4, z: 1196.0 };
const ROT = 0.0855;

// ── alturas (m) ──
/** Torres en coordenadas del mundo (centro de cada una), para las campanas. La oeste lleva el reloj. */
export function torresCatedral(): { x: number; z: number; reloj: boolean }[] {
  const c = Math.cos(ROT), sn = Math.sin(ROT);
  return ([[5.2, 6.8, true], [34.15, 7.1, false]] as const).map(([lx, lz, reloj]) => ({ x: ORIGIN.x + lx * c + lz * sn, z: ORIGIN.z - lx * sn + lz * c, reloj }));
}

const T = { base: 8.7, mid: 16.7, shaft: 24.9, top: 29.8, dome: 34.1, lantern: 38.0, cross: 40.5 };
const CENTER_CORNICE = 21;
const BODY_H = 10.5; // naves laterales / capillas
const NAVE_WALL = 16.5;
const NAVE_RISE = 5;

// ── paleta (colores planos) ──
const C = {
  brick: '#c9784c', brickDark: '#ad6240', trim: '#ebc39b', dark: '#2c1c16', dome: '#b86a52', roof: '#b8492c',
  stone: '#34373c', iron: '#2c2926', clock: '#f4f0e4',
};

type Face = '-z' | '+z' | '-x' | '+x';
const archCache = new Map<string, THREE.ShapeGeometry>();
/** Arco de medio punto: ancho w, alto h total, centrado en x, apoyado en y=0. */
function archGeo(w: number, h: number): THREE.ShapeGeometry {
  const key = `${w.toFixed(2)}|${h.toFixed(2)}`;
  const hit = archCache.get(key); if (hit) return hit;
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w / 2); s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false); s.lineTo(-w / 2, 0);
  const g = new THREE.ShapeGeometry(s, 8); archCache.set(key, g); return g;
}

export const catedral: Landmark = {
  id: ID,
  name: 'Catedral Basílica Menor de San Lorenzo',
  height: T.cross,
  build(b: Building): THREE.Object3D {
    void b; // la forma sale de la huella de OSM (en marco local), ver arriba
    const root = new THREE.Group();
    root.position.set(ORIGIN.x, 0, ORIGIN.z);
    root.rotation.y = ROT;

    const mBrick = lambert(C.brick, { flatShading: true }), mBrickDark = lambert(C.brickDark, { flatShading: true });
    const mTrim = lambert(C.trim), mDark = lambert(C.dark), mDome = lambert(C.dome, { flatShading: true });
    const mRoof = lambert(C.roof, { flatShading: true }), mStone = lambert(C.stone), mIron = lambert(C.iron);
    const mClock = lambert(C.clock);

    // ── utilidades en el marco local ──
    const add = (o: THREE.Object3D) => { root.add(o); return o; };
    const put = (m: THREE.Mesh, x: number, y: number, z: number) => { m.position.set(x, y, z); root.add(m); return m; };
    const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mat: THREE.Material) =>
      put(new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    const sgn = (f: Face) => (f === '-z' || f === '-x' ? -1 : 1);
    /** Coloca una malla 2D (en el plano XY, mirando a +z) pegada a una cara; `along` = x (caras ±z) o z (caras ±x). */
    const onFace = (m: THREE.Mesh, f: Face, fixed: number, along: number, y: number, off: number) => {
      const d = fixed + sgn(f) * off;
      if (f === '-z') { m.rotation.y = Math.PI; m.position.set(along, y, d); }
      else if (f === '+z') { m.position.set(along, y, d); }
      else if (f === '-x') { m.rotation.y = -Math.PI / 2; m.position.set(d, y, along); }
      else { m.rotation.y = Math.PI / 2; m.position.set(d, y, along); }
      return add(m);
    };
    /** Vano en arco: marco claro con el hueco oscuro dentro. */
    const opening = (f: Face, fixed: number, along: number, y0: number, w: number, h: number, frame = 0.22) => {
      onFace(new THREE.Mesh(archGeo(w + 2 * frame, h + frame), mTrim), f, fixed, along, y0 - 0.0, 0.05);
      onFace(new THREE.Mesh(archGeo(w, h), mDark), f, fixed, along, y0, 0.1);
    };
    const disc = (f: Face, fixed: number, along: number, y: number, r: number, mat: THREE.Material, off: number) =>
      onFace(new THREE.Mesh(new THREE.CircleGeometry(r, 14), mat), f, fixed, along, y, off);
    const rect = (f: Face, fixed: number, along: number, y: number, w: number, h: number, mat: THREE.Material, off: number) =>
      onFace(new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat), f, fixed, along, y, off);
    /** Pilastra (caja delgada) pegada a una cara. */
    const pilaster = (f: Face, fixed: number, along: number, y0: number, y1: number, w = 0.5, d = 0.16, mat: THREE.Material = mTrim) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(f === '-z' || f === '+z' ? w : d, y1 - y0, f === '-z' || f === '+z' ? d : w), mat);
      const c = fixed + sgn(f) * d / 2;
      return put(m, f === '-z' || f === '+z' ? along : c, (y0 + y1) / 2, f === '-z' || f === '+z' ? c : along);
    };

    // ── torres (idénticas en altura) ──
    const tower = (x0b: number, x1b: number, z1b: number, clock: boolean) => {
      const cx = (x0b + x1b) / 2, cz = z1b / 2;
      const stages = [
        { y0: 0, y1: T.base, inset: [0, 0, 0], key: 'base' },
        { y0: T.base, y1: T.shaft, inset: [0.8, 0.3, 0.8], key: 'shaft' },
        { y0: T.shaft, y1: T.top, inset: [1.2, 0.6, 1.2], key: 'top' },
      ] as const;
      for (const st of stages) {
        const [ix, iz, ib] = st.inset;
        const x0 = x0b + ix, x1 = x1b - ix, zf = iz, zb = z1b - ib;
        box(x0, x1, st.y0, st.y1, zf, zb, mBrick);
        const faces: [Face, number, number, number][] = [ // cara, plano fijo, centro a lo largo, ancho
          ['-z', zf, (x0 + x1) / 2, x1 - x0], ['+z', zb, (x0 + x1) / 2, x1 - x0],
          ['-x', x0, (zf + zb) / 2, zb - zf], ['+x', x1, (zf + zb) / 2, zb - zf],
        ];
        for (const [f, fixed, c, w] of faces) {
          if (st.key === 'base') {
            for (const k of [-1, 1]) { // paneles con marco claro y tronera (como en las fotos)
              const a = c + k * w * 0.24;
              rect(f, fixed, a, 4.6, 2.9, 3.9, mTrim, 0.04);
              rect(f, fixed, a, 4.6, 2.5, 3.5, mBrickDark, 0.07);
              rect(f, fixed, a, 5.0, 0.35, 1.3, mDark, 0.1);
            }
          } else if (st.key === 'shaft') {
            for (const k of [-1, 1]) {
              const a = c + k * w * 0.22;
              opening(f, fixed, a, T.base + 1.0, 1.5, 5.0);
              opening(f, fixed, a, T.mid + 0.9, 1.5, 5.0);
            }
            pilaster(f, fixed, c, st.y0, st.y1, 0.45, 0.14);
          } else { // cuerpo del reloj (torre oeste) o de los óvalos (torre este)
            const yc = (st.y0 + st.y1) / 2 + 0.2;
            if (clock) {
              disc(f, fixed, c, yc, 1.55, mTrim, 0.05); disc(f, fixed, c, yc, 1.3, mClock, 0.09);
              rect(f, fixed, c, yc + 0.35, 0.12, 0.8, mDark, 0.12); rect(f, fixed, c + (f === '-z' || f === '-x' ? -0.2 : 0.2), yc, 0.55, 0.12, mDark, 0.12);
            } else {
              disc(f, fixed, c, yc, 1.5, mTrim, 0.05); disc(f, fixed, c, yc, 1.2, mDark, 0.09);
            }
          }
        }
        // pilastras de esquina
        for (const [px, pz] of [[x0, zf], [x1, zf], [x0, zb], [x1, zb]] as const) {
          box(px - 0.3, px + 0.3, st.y0, st.y1, pz - 0.3, pz + 0.3, mTrim);
        }
      }
      // cornisas entre cuerpos (con voladizo)
      for (const [y, grow] of [[T.base, 0.4], [T.mid, 0.2], [T.shaft, 0.35], [T.top, 0.35]] as const) {
        const i0 = y === T.base ? 0 : y === T.top ? 1.2 : 0.8;
        box(x0b + i0 - grow, x1b - i0 + grow, y - 0.28, y + 0.12, (y === T.base ? 0 : 0.3) - grow, z1b - (y === T.base ? 0 : 0.8) + grow, mTrim);
      }
      // cúpula (elipsoide algo apuntado, pocas caras) con lucarnas y moldura en la base
      const rTop = (x1b - x0b - 2.4) / 2;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(rTop * 0.97, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), mDome);
      dome.scale.y = (T.dome - T.top) / (rTop * 0.97);
      put(dome, cx, T.top + 0.05, cz);
      box(cx - rTop - 0.1, cx + rTop + 0.1, T.top, T.top + 0.3, cz - rTop - 0.1, cz + rTop + 0.1, mTrim);
      const dh = rTop * 0.78;
      for (const [dx, dz, f] of [[0, -dh, '-z'], [0, dh, '+z'], [-dh, 0, '-x'], [dh, 0, '+x']] as const) {
        const fixed = f === '-z' || f === '+z' ? cz + dz : cx + dx, along = f === '-z' || f === '+z' ? cx : cz;
        opening(f, fixed, along, T.top + 0.5, 1.0, 1.7, 0.2);
      }
      // linterna: base, ocho columnillas con núcleo oscuro, cupulita y cruz de hierro
      const Ly = T.dome - 0.2, lr = 1.35, colH = T.lantern - Ly - 1.1;
      put(new THREE.Mesh(new THREE.CylinderGeometry(lr + 0.25, lr + 0.4, 0.9, 8), mTrim), cx, Ly + 0.4, cz);
      put(new THREE.Mesh(new THREE.CylinderGeometry(lr - 0.15, lr - 0.15, colH, 8), mDark), cx, Ly + 0.9 + colH / 2, cz);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        put(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, colH, 5), mBrick), cx + Math.cos(a) * lr, Ly + 0.9 + colH / 2, cz + Math.sin(a) * lr);
      }
      put(new THREE.Mesh(new THREE.CylinderGeometry(lr + 0.2, lr + 0.2, 0.35, 8), mTrim), cx, T.lantern - 0.1, cz);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(lr + 0.1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), mDome);
      cap.scale.y = 0.75; put(cap, cx, T.lantern + 0.05, cz);
      put(new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.3, 0.14), mIron), cx, T.lantern + 1.9, cz);
      put(new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.14, 0.14), mIron), cx, T.lantern + 2.5, cz);
    };
    tower(28.9, 39.4, 14.2, false); // este (a la izquierda desde la plaza): óvalos
    tower(-0.1, 10.5, 13.6, true); // oeste: reloj

    // ── cuerpo central: tres portadas, columnas, ventana con cartela, frontón y remate ──
    const cx0 = 10.5, cx1 = 28.9, CF = 10.6, mid = (cx0 + cx1) / 2;
    box(cx0, cx1, 0, CENTER_CORNICE, CF, 30, mBrick);
    box(cx0 - 0.2, cx1 + 0.2, 0, 0.5, CF - 0.5, CF + 1, mTrim); // zócalo
    // portadas: central grande y dos laterales
    opening('-z', CF, mid, 0.5, 3.4, 6.6, 0.35);
    for (const x of [mid - 5.9, mid + 5.9]) opening('-z', CF, x, 0.5, 2.0, 4.6, 0.25);
    // columnas pareadas junto a la portada central y pilastras de los extremos
    for (const k of [-1, 1]) for (const dx of [2.7, 3.7]) {
      put(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 8.4, 8), mTrim), mid + k * dx, 4.7, CF - 0.35);
    }
    for (const x of [mid - 8.4, mid + 8.4]) pilaster('-z', CF, x, 0.5, CENTER_CORNICE, 0.9, 0.35);
    for (const x of [mid - 4.9, mid + 4.9]) pilaster('-z', CF, x, 8.6, CENTER_CORNICE, 0.8, 0.3);
    box(cx0 - 0.1, cx1 + 0.1, 8.7, 9.3, CF - 0.55, CF + 1, mTrim); // entablamento sobre las portadas
    // nivel alto: ventana de arco con dos hojas, cartela de escudo y volutas
    opening('-z', CF, mid, 11.2, 3.2, 5.4, 0.35);
    for (const k of [-1, 1]) onFace(new THREE.Mesh(archGeo(1.05, 3.6), mBrickDark), '-z', CF, mid + k * 0.65, 11.4, 0.14);
    const shield = new THREE.Shape(); shield.moveTo(-0.9, 0); shield.lineTo(0.9, 0); shield.lineTo(0.9, 1.4); shield.quadraticCurveTo(0, 2.4, -0.9, 1.4); shield.lineTo(-0.9, 0);
    onFace(new THREE.Mesh(new THREE.ShapeGeometry(shield), mTrim), '-z', CF, mid, 17.4, 0.08);
    for (const k of [-1, 1]) for (const [r, y] of [[1.5, 14.6]] as const) { // volutas en S a los lados del nivel alto
      const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.28, 5, 12), mTrim);
      onFace(t, '-z', CF, mid + k * 7.9, y, 0.15);
    }
    // cornisa, frontón y remate barroco
    box(cx0 - 0.2, cx1 + 0.2, CENTER_CORNICE - 0.4, CENTER_CORNICE + 0.2, CF - 0.6, CF + 1, mTrim);
    const pedShape = new THREE.Shape([new THREE.Vector2(-8.4, 0), new THREE.Vector2(8.4, 0), new THREE.Vector2(0, 5.6)]);
    const ped = new THREE.Mesh(new THREE.ExtrudeGeometry(pedShape, { depth: 1.0, bevelEnabled: false }), mTrim);
    put(ped, mid, CENTER_CORNICE + 0.2, CF - 0.6);
    const tymp = new THREE.Shape([new THREE.Vector2(-7.2, 0), new THREE.Vector2(7.2, 0), new THREE.Vector2(0, 4.7)]);
    const tm = new THREE.Mesh(new THREE.ShapeGeometry(tymp), mBrick); // tímpano de ladrillo
    tm.rotation.y = Math.PI; put(tm, mid, CENTER_CORNICE + 0.3, CF - 0.62);
    put(new THREE.Mesh(new THREE.ExtrudeGeometry(pedShape, { depth: 5, bevelEnabled: false }), mBrick), mid, CENTER_CORNICE + 0.2, CF + 0.4); // volumen tras el frontón
    put(new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.7, 5.2, 4), mBrickDark), mid, CENTER_CORNICE + 5.6 + 2.4, CF + 1.5); // remate escalonado
    put(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.0, 2.0, 4), mTrim), mid, CENTER_CORNICE + 5.6 + 5.9, CF + 1.5);
    onFace(new THREE.Mesh(new THREE.CircleGeometry(0.55, 8), mTrim), '-z', CF + 0.6, mid - 0.9, CENTER_CORNICE + 7.4, 0.1);
    onFace(new THREE.Mesh(new THREE.CircleGeometry(0.55, 8), mTrim), '-z', CF + 0.6, mid + 0.9, CENTER_CORNICE + 7.4, 0.1);
    put(new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.4, 0.14), mIron), mid, CENTER_CORNICE + 5.6 + 7.9, CF + 1.5);
    put(new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.14, 0.14), mIron), mid, CENTER_CORNICE + 5.6 + 8.5, CF + 1.5);
    for (const x of [mid - 7.9, mid + 7.9]) { // pináculos a los lados del frontón
      put(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 2.6, 6), mTrim), x, CENTER_CORNICE + 1.5, CF + 0.3);
      put(new THREE.Mesh(new THREE.SphereGeometry(0.7, 7, 5), mTrim), x, CENTER_CORNICE + 3.2, CF + 0.3);
      put(new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.0, 6), mTrim), x, CENTER_CORNICE + 4.2, CF + 0.3);
    }
    // escalinata de piedra oscura y atrio frente a la portada
    for (let i = 0; i < 5; i++) box(13, 26.4, 0, 0.14 * (i + 1), CF - 0.9 * (i + 1) + 0.5, CF - 0.9 * i + 0.5, mStone);
    const atrium = new THREE.Mesh(new THREE.PlaneGeometry(cx1 - cx0 + 0.4, CF + 2), lambert('#3d4045'));
    atrium.rotation.x = -Math.PI / 2; put(atrium, mid, 0.13, (CF - 2) / 2 - 0.2);

    // ── cuerpo bajo (naves laterales y capillas), con la huella real de OSM ──
    const poly: [number, number][] = [[10.5, 10.6], [28.9, 10.6], [28.9, 14.2], [31.7, 14.2], [32.1, 45.3], [37.2, 45.5], [37.9, 89.6], [-2.6, 89.1], [-2.2, 46.5], [5.1, 46.5], [5.5, 13.7], [10.5, 13.6]];
    const shape = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)));
    const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: BODY_H, bevelEnabled: false });
    bodyGeo.rotateX(-Math.PI / 2);
    for (const grp of bodyGeo.groups) { // grupo 0: tapas (techo); 1: paredes. Se separan para fusionar por material.
      const part = new THREE.BufferGeometry();
      for (const name of ['position', 'normal']) {
        const a = bodyGeo.attributes[name], n = a.itemSize;
        part.setAttribute(name, new THREE.BufferAttribute((a.array as Float32Array).slice(grp.start * n, (grp.start + grp.count) * n), n));
      }
      add(new THREE.Mesh(part, grp.materialIndex === 0 ? mRoof : mBrick));
    }
    for (let i = 0; i < 12; i++) { // cornisa corrida (sin el frente, que es el cuerpo central)
      const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % 12];
      const len = Math.hypot(bx - ax, bz - az); if (len < 0.5 || Math.max(az, bz) < 14.5) continue;
      const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.4, 0.5), mTrim);
      m.position.set((ax + bx) / 2, BODY_H - 0.1, (az + bz) / 2); m.rotation.y = -Math.atan2(bz - az, bx - ax); add(m);
    }

    // ── nave principal alta con techo de teja a dos aguas ──
    const nx0 = 8.5, nx1 = 29.0, nz0 = 14.2, nz1 = 88.5;
    box(nx0, nx1, BODY_H - 0.2, NAVE_WALL, nz0, nz1, mBrick);
    const ridge = NAVE_WALL + NAVE_RISE, nmid = (nx0 + nx1) / 2, hw = (nx1 - nx0) / 2 + 0.4;
    const pos: number[] = [];
    for (const s of [-1, 1]) { // dos faldones
      const xe = nmid + s * hw, ye = NAVE_WALL - 0.1;
      const q = [[xe, ye, nz0 - 0.2], [nmid, ridge, nz0 - 0.2], [nmid, ridge, nz1 + 0.2], [xe, ye, nz1 + 0.2]];
      for (const k of s < 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) pos.push(...q[k]);
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.computeVertexNormals();
    add(new THREE.Mesh(rg, new THREE.MeshLambertMaterial({ color: C.roof, flatShading: true, side: THREE.DoubleSide })));
    for (const z of [nz0 - 0.1, nz1 + 0.1]) { // frontones de los extremos
      const tri = new THREE.Shape([new THREE.Vector2(-hw + 0.4, 0), new THREE.Vector2(hw - 0.4, 0), new THREE.Vector2(0, NAVE_RISE)]);
      const t = new THREE.Mesh(new THREE.ShapeGeometry(tri), mBrick); t.position.set(nmid, NAVE_WALL - 0.1, z); t.rotation.y = z < 50 ? Math.PI : 0; add(t);
    }
    box(nmid - 0.15, nmid + 0.15, ridge - 0.1, ridge + 0.3, nz0, nz1, mTrim); // cumbrera

    // ── ventanas de arco en los muros largos ──
    const wall = (f: '+x' | '-x', x: number, zA: number, zB: number, y: number, step: number) => {
      for (let z = zA; z <= zB; z += step) opening(f, x, z, y, 1.3, 3.4, 0.18);
    };
    wall('+x', 37.5, 50, 87, 3.2, 4.4); wall('-x', -2.45, 50, 87, 3.2, 4.4);
    wall('+x', 31.95, 17.5, 44, 3.2, 4.4); wall('-x', 5.25, 17.5, 44, 3.2, 4.4);
    for (const [f, x] of [['-x', nx0], ['+x', nx1]] as const) for (let z = 18; z <= 86; z += 4.4) opening(f, x, z, NAVE_WALL - 6.2, 1.2, 3.4, 0.18);

    return mergeByMaterial(root);
  },
};
