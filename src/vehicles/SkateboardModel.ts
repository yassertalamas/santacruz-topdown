import * as THREE from 'three';
import { PATINETA as C } from '../config/patineta';

const lambert = (color: string) => new THREE.MeshLambertMaterial({ color, flatShading: true });
const basic = (color: string) => new THREE.MeshBasicMaterial({ color });

/**
 * Longboard eléctrico low-poly con primitivas: tabla de bambú con grip, 4 ruedas con eje, dos cajas de
 * batería y un motor bajo la tabla, LED blanco delante y rojo detrás. +Z es el frente; el origen está en el suelo.
 */
export interface SkateboardParts {
  /** Todo lo que se inclina/rebota (la tabla completa). */
  tilt: THREE.Group;
  wheels: THREE.Group[];
  rearLed: THREE.Mesh;
  frontLed: THREE.Mesh;
  /** Altura de la superficie donde se paran los pies. */
  deckTop: number;
}

export function createSkateboardModel(): SkateboardParts {
  const tilt = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = tilt) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  const L = C.deckLength, W = C.deckWidth;
  const deckY = 0.125, deckT = 0.025;

  // Tabla + puntas levantadas + grip.
  add(new THREE.BoxGeometry(W, deckT, L - 0.2), lambert('#d9a35a'), 0, deckY, 0);
  for (const s of [-1, 1]) {
    const tip = add(new THREE.BoxGeometry(W, deckT, 0.14), lambert('#d9a35a'), 0, deckY + 0.012, s * (L / 2 - 0.1));
    tip.rotation.x = -s * 0.22;
  }
  add(new THREE.BoxGeometry(W - 0.02, 0.004, L - 0.3), lambert('#1e1f22'), 0, deckY + deckT / 2 + 0.002, 0);
  const deckTop = deckY + deckT / 2 + 0.004;

  // Batería (dos cajas) y motor bajo la tabla.
  const dark = lambert('#26292d');
  add(new THREE.BoxGeometry(0.17, 0.045, 0.38), dark, 0, deckY - deckT / 2 - 0.0225, 0.06);
  add(new THREE.BoxGeometry(0.17, 0.045, 0.2), dark, 0, deckY - deckT / 2 - 0.0225, -0.2);
  add(new THREE.BoxGeometry(0.012, 0.012, 0.3), basic('#35e07a'), 0.087, deckY - deckT / 2 - 0.022, 0.06); // tira de estado
  const motor = add(new THREE.CylinderGeometry(0.03, 0.03, 0.1, 8), lambert('#55595e'), 0, 0.05, -0.34);
  motor.rotation.z = Math.PI / 2;

  // Ejes (trucks) y ruedas.
  const metal = lambert('#9aa0a6');
  const wheels: THREE.Group[] = [];
  for (const z of [-0.34, 0.34]) {
    add(new THREE.BoxGeometry(0.1, 0.03, 0.06), metal, 0, deckY - deckT / 2 - 0.015 - 0.0, z);
    const axle = add(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 6), metal, 0, C.wheelRadius, z);
    axle.rotation.z = Math.PI / 2;
    for (const x of [-0.16, 0.16]) {
      const g = new THREE.Group();
      g.position.set(x, C.wheelRadius, z);
      const tire = add(new THREE.CylinderGeometry(C.wheelRadius, C.wheelRadius, 0.055, 12), lambert('#efe7d2'), 0, 0, 0, g);
      tire.rotation.z = Math.PI / 2;
      add(new THREE.BoxGeometry(0.058, 0.016, 0.075), lambert('#3a3d42'), 0, 0, 0, g); // «radio»: se nota que gira
      tilt.add(g);
      wheels.push(g);
    }
  }

  // LED delantero (blanco) y trasero (rojo).
  const frontLed = add(new THREE.BoxGeometry(0.14, 0.022, 0.012), basic('#fffbe0'), 0, deckY + 0.012, L / 2 + 0.005);
  const rearLed = add(new THREE.BoxGeometry(0.14, 0.022, 0.012), basic('#ff2a2a'), 0, deckY + 0.012, -L / 2 - 0.005);
  frontLed.castShadow = rearLed.castShadow = false;

  return { tilt, wheels, rearLed, frontLed, deckTop };
}
