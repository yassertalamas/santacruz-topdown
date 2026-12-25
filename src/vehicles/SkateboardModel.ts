import * as THREE from 'three';
import { PATINETA as C } from '../config/patineta';

const lambert = (color: string) => new THREE.MeshLambertMaterial({ color, flatShading: true });
const basic = (color: string) => new THREE.MeshBasicMaterial({ color });

/**
 * Monopatín eléctrico moderno (low-poly, colores planos): plataforma baja con grip y batería, rueda delantera y
 * trasera con guardabarros, horquilla, poste con bisagra y manubrio con puños, pantallita y freno, luz blanca
 * delante y roja detrás. +Z es el frente; el origen está en el suelo. El conductor va de pie sobre la plataforma.
 */
export interface SkateboardParts {
  /** Todo lo que se inclina/rebota (el monopatín completo). */
  tilt: THREE.Group;
  wheels: THREE.Group[];
  rearLed: THREE.Mesh;
  frontLed: THREE.Mesh;
  /** Altura de la superficie donde se paran los pies. */
  deckTop: number;
  /** Dónde se para el conductor sobre la plataforma (z) y dónde quedan los puños del manubrio. */
  standZ: number;
  grips: { y: number; z: number; x: number };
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
  const R = C.wheelRadius, L = C.deckLength, W = C.deckWidth;
  const rearZ = -L / 2 + R + 0.02, frontZ = L / 2 - R - 0.02;
  const body = lambert('#2c3036'), accent = lambert('#17b8a6'), metal = lambert('#c3c8ce'), black = lambert('#17181b');

  // Plataforma: base oscura con la batería, grip negro encima y cantos de color.
  const deckY = R + 0.035, deckT = 0.06;
  const deckLen = frontZ - rearZ - 0.34;
  const deckZ = (frontZ + rearZ) / 2 - 0.02;
  add(new THREE.BoxGeometry(W, deckT, deckLen), body, 0, deckY, deckZ);
  add(new THREE.BoxGeometry(W - 0.03, 0.008, deckLen - 0.04), black, 0, deckY + deckT / 2 + 0.004, deckZ);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.014, 0.03, deckLen), accent, s * (W / 2), deckY, deckZ);
  const deckTop = deckY + deckT / 2 + 0.008;
  add(new THREE.BoxGeometry(0.1, 0.012, 0.012), basic('#35e07a'), 0, deckY + 0.005, deckZ - deckLen / 2 - 0.004); // luz de estado

  // Ruedas (grupos que giran en X) y guardabarros.
  const wheels: THREE.Group[] = [];
  for (const z of [rearZ, frontZ]) {
    const g = new THREE.Group();
    g.position.set(0, R, z);
    const tire = add(new THREE.CylinderGeometry(R, R, 0.06, 14), black, 0, 0, 0, g);
    tire.rotation.z = Math.PI / 2;
    const rim = add(new THREE.CylinderGeometry(R * 0.62, R * 0.62, 0.064, 8), accent, 0, 0, 0, g);
    rim.rotation.z = Math.PI / 2;
    add(new THREE.BoxGeometry(0.068, R * 0.3, 0.02), metal, 0, 0, 0, g); // radio: se nota que gira
    tilt.add(g);
    wheels.push(g);
  }
  add(new THREE.BoxGeometry(0.1, 0.014, 0.3), body, 0, R * 2 + 0.02, rearZ - 0.02); // guardabarros trasero
  add(new THREE.BoxGeometry(0.1, 0.014, 0.2), body, 0, R * 2 + 0.02, frontZ + 0.02); // delantero
  add(new THREE.BoxGeometry(0.12, 0.012, 0.012), basic('#ff2a2a'), 0, R * 2 + 0.03, rearZ - 0.17); // luz roja
  const rearLed = add(new THREE.BoxGeometry(0.1, 0.02, 0.012), basic('#ff2a2a'), 0, R * 2 + 0.008, rearZ - 0.175);

  // Horquilla, bisagra y poste inclinado hacia atrás.
  const baseZ = frontZ - 0.07, baseY = deckY + 0.05;
  const topZ = baseZ - 0.12, topY = 1.06;
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.022, 0.2, 0.03), metal, s * 0.05, R + 0.1, frontZ + 0.01);
  add(new THREE.BoxGeometry(0.14, 0.05, 0.07), accent, 0, baseY + 0.05, baseZ); // bisagra
  const len = Math.hypot(topY - baseY, topZ - baseZ), ang = Math.atan2(topZ - baseZ, topY - baseY);
  const stem = add(new THREE.CylinderGeometry(0.019, 0.023, len, 8), metal, 0, (baseY + topY) / 2, (baseZ + topZ) / 2);
  stem.rotation.x = ang;
  const frontLed = add(new THREE.BoxGeometry(0.09, 0.05, 0.02), basic('#fffbe0'), 0, baseY + 0.23, baseZ + 0.03); // faro
  frontLed.castShadow = false;

  // Manubrio: barra, puños, pantallita y palancas de freno.
  const gripX = 0.2;
  const bar = add(new THREE.CylinderGeometry(0.014, 0.014, gripX * 2 + 0.06, 8), metal, 0, topY, topZ);
  bar.rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) {
    const grip = add(new THREE.CylinderGeometry(0.021, 0.021, 0.11, 8), black, s * gripX, topY, topZ);
    grip.rotation.z = Math.PI / 2;
    add(new THREE.BoxGeometry(0.012, 0.012, 0.09), accent, s * (gripX - 0.075), topY - 0.015, topZ + 0.045); // palanca de freno
  }
  add(new THREE.BoxGeometry(0.1, 0.03, 0.06), black, 0, topY + 0.03, topZ); // pantalla
  add(new THREE.BoxGeometry(0.06, 0.004, 0.03), basic('#35e07a'), 0, topY + 0.047, topZ);

  return { tilt, wheels, rearLed, frontLed, deckTop, standZ: deckZ - 0.02, grips: { x: gripX, y: topY, z: topZ } };
}
