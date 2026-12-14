import * as THREE from 'three';
import { Building } from '../map/MapData';
import { Landmark, faceFromEdge, facePlane, footprintPrism, gableRoof, lambert, mergeByMaterial, tiledBox } from './kit';
import { brickMaterial, loadFacade } from './textures';

/**
 * Catedral Metropolitana Basílica Menor de San Lorenzo (OSM way 302935722), sur de la plaza.
 * Fachada: foto real rectificada y con cielo transparente (Wikimedia Commons, ver ASSETS.md).
 * La foto cubre desde el suelo hasta media altura de las torres (~23 m); lo que queda por encima
 * (campanarios, cúpulas, relojes) se modela. En la huella de OSM las torres sobresalen de la fachada
 * central, así que la foto se reparte en tres planos: torre este, cuerpo central, torre oeste.
 */
const ID = 302935722;
const BRICK = '#cc8a56';
const BRICK_DARK = '#a2623a';
const TILE = '#a9482a';

// Rectángulos de las torres según la huella OSM (metros del mundo).
const TOWER_E = { x0: 934.2, x1: 944.7, z0: 1193.1, z1: 1207.2, top: 34 };
const TOWER_W = { x0: 905.4, x1: 915.9, z0: 1195.6, z1: 1209.2, top: 41 }; // la del reloj
const FRONT_Z = 1205.2; // frente del cuerpo central retranqueado
const FACADE_H = 23.1; // = ancho 40.5 m / aspecto 1.753 de la foto

export const catedral: Landmark = {
  id: ID,
  name: 'Catedral Basílica Menor de San Lorenzo',
  height: 41,
  build(b: Building): THREE.Object3D {
    const g = new THREE.Group();
    const brick = brickMaterial(BRICK), dark = lambert(BRICK_DARK);
    g.add(footprintPrism(b, 16, BRICK, '#7c4a30', 0, brick));

    // Planos con la foto: este | centro | oeste (observador al norte: izquierda = este).
    const tex = loadFacade(ID);
    const mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, color: '#f0e8e0' }); // sin iluminación: conserva el aspecto de la foto
    const north = (x: number) => [x, -1e4] as const; // "hacia" el norte
    const mk = (xa: number, xb: number, z: number, uvA: number, uvB: number) => {
      const f = faceFromEdge(xa, z, xb, z, ...north(xa));
      g.add(facePlane(f, 0, 1, 0, FACADE_H, mat, 0.05, [uvA, uvB, 0, 1]));
    };
    mk(TOWER_E.x1, TOWER_E.x0, TOWER_E.z0 - 0.1, 0, 0.26);
    mk(TOWER_E.x0, TOWER_W.x1, FRONT_Z - 0.1, 0.26, 0.74);
    mk(TOWER_W.x1, TOWER_W.x0, TOWER_W.z0 - 0.1, 0.74, 1);

    // Torres: fuste de ladrillo hasta su altura, con cornisas y campanario.
    for (const [t, clock] of [[TOWER_E, false], [TOWER_W, true]] as const) {
      const w = t.x1 - t.x0, d = t.z1 - t.z0, cx = (t.x0 + t.x1) / 2, cz = (t.z0 + t.z1) / 2;
      const shaftTop = t.top - 5;
      const shaft = tiledBox(w, shaftTop - 16, d, brick);
      shaft.position.set(cx, 16 + (shaftTop - 16) / 2, cz); g.add(shaft);
      for (const y of [FACADE_H, shaftTop - 5.5, shaftTop]) {
        const ring = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 0.5, d + 0.7), dark);
        ring.position.set(cx, y, cz); g.add(ring);
      }
      // campanario: arcos oscuros en las cuatro caras
      const arch = lambert('#2a1b14');
      for (const [dx, dz, ry, span] of [[0, -d / 2 - 0.06, Math.PI, w], [0, d / 2 + 0.06, 0, w], [-w / 2 - 0.06, 0, -Math.PI / 2, d], [w / 2 + 0.06, 0, Math.PI / 2, d]] as const) {
        for (const k of [-0.22, 0.22]) {
          const a = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 3.4), arch);
          const off = k * span;
          a.position.set(cx + dx + (ry === 0 || ry === Math.PI ? off : 0), shaftTop - 3.3, cz + dz + (ry === 0 || ry === Math.PI ? 0 : off));
          a.rotation.y = ry; g.add(a);
        }
      }
      // cúpula, linterna y cruz
      const dome = new THREE.Mesh(new THREE.SphereGeometry(w * 0.55, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), lambert('#c8693b'));
      dome.position.set(cx, shaftTop + 0.25, cz); g.add(dome);
      const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 1.6, 8), brick);
      lantern.position.set(cx, shaftTop + w * 0.55 + 0.6, cz); g.add(lantern);
      const gold = lambert('#d8b04a');
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.8, 0.18), gold);
      crossV.position.set(cx, shaftTop + w * 0.55 + 2.3, cz); g.add(crossV);
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.18, 0.18), gold);
      crossH.position.set(cx, shaftTop + w * 0.55 + 2.7, cz); g.add(crossH);
      if (clock) {
        const face = lambert('#f4f0e2'), hand = lambert('#222');
        for (const [dx, dz, ry] of [[0, -d / 2 - 0.12, Math.PI], [-w / 2 - 0.12, 0, -Math.PI / 2], [w / 2 + 0.12, 0, Math.PI / 2]] as const) {
          const c = new THREE.Mesh(new THREE.CircleGeometry(1.6, 16), face);
          c.position.set(cx + dx, shaftTop - 7.5, cz + dz); c.rotation.y = ry; g.add(c);
          const h1 = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 1.2), hand);
          h1.position.set(cx + dx + (dx === 0 ? 0 : Math.sign(dx) * 0.02), shaftTop - 7.2, cz + dz + (dz === 0 ? 0 : Math.sign(dz) * 0.02));
          h1.rotation.y = ry; g.add(h1);
        }
      }
    }

    // Nave: techo de teja a dos aguas (cumbrera a lo largo de z) sobre el cuerpo trasero.
    const nx0 = 907, nx1 = 950.8, nz0 = 1209.6, nz1 = 1285;
    g.add(gableRoof((nx0 + nx1) / 2, (nz0 + nz1) / 2, nz1 - nz0, nx1 - nx0, 16, 6.5, Math.PI / 2, TILE, 0.2));
    return mergeByMaterial(g);
  },
};
