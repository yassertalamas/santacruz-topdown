import * as THREE from 'three';
import { Npc } from './Npc';

/**
 * Dibuja todos los NPCs con UN solo InstancedMesh de cajas (color por instancia): cada NPC tiene una reserva fija de
 * piezas (torso, cabeza, pelo, sombrero, brazos, piernas, pies, taza…). Las poses se calculan a mano cada frame
 * (esqueleto de 2 segmentos por extremidad), así que no hay modelos ni animaciones externas.
 * Dimensiones en el marco de un NPC de 1.7 m; la raíz se escala uniformemente a su altura real.
 */
export const PIEZAS = 22;
const HIP_Y = 0.88, THIGH = 0.42, SHIN = 0.42, UPPER = 0.29, FORE = 0.27, TORSO_H = 0.56;

const M = new THREE.Matrix4(), R = new THREE.Matrix4(), T = new THREE.Matrix4(), S = new THREE.Matrix4(), TMP = new THREE.Matrix4();
// matrices de trabajo reutilizadas (sin asignar memoria por frame): tronco, cabeza, hombro/codo/muñeca, cadera/rodilla/tobillo
const RU = new THREE.Matrix4(), HEAD = new THREE.Matrix4(), J1 = new THREE.Matrix4(), J2 = new THREE.Matrix4(), J3 = new THREE.Matrix4();
const SC = new THREE.Vector3();
const Q = new THREE.Quaternion(), V = new THREE.Vector3(), E = new THREE.Euler();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

export class NpcRenderer {
  readonly mesh: THREE.InstancedMesh;
  private readonly capacidad: number;

  constructor(capacidad: number) {
    this.capacidad = capacidad;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ flatShading: true }), capacidad * PIEZAS);
    this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    for (let i = 0; i < capacidad * PIEZAS; i++) this.mesh.setMatrixAt(i, ZERO);
  }

  /** Reserva el hueco `slot` para el NPC y fija sus colores (una sola vez). */
  asignar(npc: Npc, slot: number): void {
    npc.slot = slot;
    const l = npc.look, c = new THREE.Color();
    const col = (k: number, hex: string) => this.mesh.setColorAt(slot * PIEZAS + k, c.set(hex));
    const manga = l.mangas === 'larga' ? l.colorTop : l.mangas === 'corta' ? l.colorTop : l.piel;
    const antebrazo = l.mangas === 'larga' ? l.colorTop : l.piel;
    const largoPierna = l.falda || l.corto ? l.piel : l.colorBajo;
    col(0, l.colorTop); col(1, l.piel); col(2, l.colorPelo);
    col(3, l.colorSombrero); col(4, l.colorSombrero); col(5, l.mochila ?? '#000000'); col(6, l.colorBajo);
    col(7, manga); col(8, manga); col(9, antebrazo); col(10, antebrazo); col(11, l.piel); col(12, l.piel);
    col(13, l.falda ? l.piel : l.corto ? l.piel : l.colorBajo); col(14, l.falda ? l.piel : l.corto ? l.piel : l.colorBajo);
    col(15, largoPierna); col(16, largoPierna);
    col(17, l.colorZapato); col(18, l.colorZapato); col(19, '#f4f4f4'); col(20, l.colorChaleco ?? l.colorTop); col(21, l.maletin ?? l.colorBajo);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.count = Math.max(this.mesh.count, (slot + 1) * PIEZAS);
  }

  /** Coloca una pieza: matriz = raíz · [pivote] · escala; `m` ya trae la raíz y el hueso padre. */
  private pieza(npc: Npc, k: number, parent: THREE.Matrix4, lx: number, ly: number, lz: number, w: number, h: number, d: number): void {
    TMP.copy(parent).multiply(T.makeTranslation(lx, ly, lz)).multiply(S.makeScale(w, h, d));
    this.mesh.setMatrixAt(npc.slot * PIEZAS + k, TMP);
  }
  private ocultar(npc: Npc, k: number): void { this.mesh.setMatrixAt(npc.slot * PIEZAS + k, ZERO); }

  escribir(npc: Npc): void {
    const l = npc.look, s = l.altura / 1.7, b = l.complexion;
    const sit = npc.sit;
    // raíz: posición, giro y escala; al sentarse la cadera baja hasta el asiento y se corre un poco atrás
    const seatY = npc.seat?.y ?? 0.5;
    const dy = sit * (seatY + 0.06 - HIP_Y * s), back = -0.1 * s * sit;
    V.set(npc.x + Math.sin(npc.yaw) * back, dy + npc.y, npc.z + Math.cos(npc.yaw) * back);
    E.set(npc.tumba, npc.yaw, 0, 'YXZ'); Q.setFromEuler(E); // tumba: giro hacia delante/atrás (lanzado por un vehículo)
    R.compose(V, Q, SC.set(s, s, s));

    // tronco hacia delante (lustrando): giro alrededor de la cadera
    RU.copy(R).multiply(T.makeTranslation(0, HIP_Y, 0)).multiply(M.makeRotationX(npc.inclina)).multiply(T.makeTranslation(0, -HIP_Y, 0));

    // ── marcha / postura ──
    const p = npc.fase, a = npc.amp * (1 - sit);
    const sw = [Math.sin(p) * 0.6 * a, Math.sin(p + Math.PI) * 0.6 * a];
    const kn = [Math.max(0, Math.sin(p - 1.2)) * 0.95 * a, Math.max(0, Math.sin(p + Math.PI - 1.2)) * 0.95 * a];
    const muslo = [sw[0] * (1 - sit) + 1.46 * sit, sw[1] * (1 - sit) + 1.46 * sit];
    const rodilla = [kn[0] * (1 - sit) + 1.44 * sit, kn[1] * (1 - sit) + 1.44 * sit];
    const sep = 0.09 * b + 0.03 * sit; // separación de piernas

    // ── torso, cabeza y adornos ──
    const tw = 0.36 * b, td = 0.21 * b;
    this.pieza(npc, 0, RU, 0, HIP_Y + TORSO_H / 2, 0, tw, TORSO_H, td);
    if (l.ropa === 'chaleco' || l.colorChaleco) this.pieza(npc, 20, RU, 0, HIP_Y + TORSO_H * 0.55, 0.005, tw + 0.025, TORSO_H * 0.62, td + 0.025); else this.ocultar(npc, 20);
    const neck = HIP_Y + TORSO_H;
    TMP.copy(RU).multiply(T.makeTranslation(0, neck, 0)).multiply(M.makeRotationY(npc.cabeza)).multiply(M.makeRotationX(npc.cabezaX));
    const head = HEAD.copy(TMP);
    this.pieza(npc, 1, head, 0, 0.125, 0, 0.2, 0.23, 0.2);
    if (l.pelo === 'calvo') this.ocultar(npc, 2);
    else if (l.pelo === 'largo') this.pieza(npc, 2, head, 0, 0.145, -0.02, 0.225, 0.2, 0.235); else this.pieza(npc, 2, head, 0, 0.22, -0.005, 0.215, 0.07, 0.215);
    if (l.sombrero === 'ninguno') { this.ocultar(npc, 3); this.ocultar(npc, 4); }
    else if (l.sombrero === 'gorra') { this.pieza(npc, 3, head, 0, 0.235, 0, 0.215, 0.07, 0.215); this.pieza(npc, 4, head, 0, 0.215, 0.14, 0.17, 0.02, 0.1); }
    else if (l.sombrero === 'casco') { this.pieza(npc, 3, head, 0, 0.2, 0, 0.27, 0.22, 0.28); this.pieza(npc, 4, head, 0, 0.17, 0.14, 0.2, 0.07, 0.03); } // casco integral con visera
    else if (l.sombrero === 'sombrero') { this.pieza(npc, 3, head, 0, 0.255, 0, 0.2, 0.09, 0.2); this.pieza(npc, 4, head, 0, 0.215, 0, 0.42, 0.018, 0.42); }
    else { this.pieza(npc, 3, head, 0, 0.255, 0, 0.245, 0.1, 0.245); this.pieza(npc, 4, head, 0, 0.222, 0.13, 0.19, 0.018, 0.09); } // marinero / kepi: gorra de plato con visera corta
    if (l.mochila) this.pieza(npc, 5, RU, 0, HIP_Y + TORSO_H * 0.5, -td / 2 - 0.07, tw * 0.8, TORSO_H * 0.7, 0.13); else this.ocultar(npc, 5);
    if (l.falda) this.pieza(npc, 6, R, 0, HIP_Y - 0.07, 0, tw * 1.12, 0.38, td * 1.5); else this.ocultar(npc, 6);

    // ── brazos ──
    const sh = HIP_Y + TORSO_H - 0.045;
    const alzar = npc.sorboAlzado, gest = npc.gesticula ? Math.sin(npc.gestoT * 5) : 0;
    const brazo = (lado: 0 | 1) => {
      const sgn = lado === 0 ? -1 : 1; // 0: izquierdo del personaje (-x), 1: derecho (+x)
      let up = sw[lado === 0 ? 1 : 0] * 0.85 - 0.0, el = 0.25 + 0.3 * a; // contrafase con la pierna del mismo lado
      up = up * (1 - sit) + 0.35 * sit; el = el * (1 - sit) + 0.95 * sit; // sentado: manos en el regazo
      if (lado === 1) {
        if (npc.taza) { up = up * (1 - 0.6) + 0.35; el = Math.max(el, 1.15); }
        if (npc.gesticula) { up = 0.95 + 0.3 * gest; el = 1.15 + 0.35 * Math.sin(npc.gestoT * 7); }
        if (alzar > 0) { up = up + (0.95 - up) * alzar; el = el + (2.05 - el) * alzar; } // sorbo: la taza sube a la boca
      } else if (npc.gesticula) { up = 0.5 + 0.2 * Math.sin(npc.gestoT * 4 + 1); el = 1.0; }
      if (npc.empujaCarrito && !npc.gesticula && !(lado === 1 && npc.taza)) { up = 1.1; el = 0.35; } // manos en el mango del carrito
      if (npc.baila > 0) { const o = lado * Math.PI; up = up * (1 - npc.baila) + (1.7 + 0.5 * Math.sin(npc.gestoT * 5 + o)) * npc.baila; el = el * (1 - npc.baila) + (0.6 + 0.3 * Math.sin(npc.gestoT * 5 + o + 1)) * npc.baila; } // baila: brazos en alto
      if (npc.lustrando) { up = 1.05 + 0.3 * Math.sin(npc.gestoT * 13 + lado * Math.PI); el = 0.95; } // frota el zapato con el trapo
      if (lado === 1 && npc.jugando > 0) { up = up * (1 - npc.jugando) + (0.9 + 0.1 * Math.sin(npc.gestoT * 3)) * npc.jugando; el = el * (1 - npc.jugando) + 0.8 * npc.jugando; } // mueve una pieza
      const shoulder = J1.copy(RU).multiply(T.makeTranslation(sgn * (tw / 2 + 0.05), sh, 0)).multiply(M.makeRotationX(-up));
      this.pieza(npc, 7 + lado, shoulder, 0, -UPPER / 2, 0, 0.1 * b, UPPER, 0.11 * b);
      const elbow = J2.copy(shoulder).multiply(T.makeTranslation(0, -UPPER, 0)).multiply(M.makeRotationX(-el));
      this.pieza(npc, 9 + lado, elbow, 0, -FORE / 2, 0, 0.085 * b, FORE, 0.095 * b);
      const wrist = J3.copy(elbow).multiply(T.makeTranslation(0, -FORE, 0));
      this.pieza(npc, 11 + lado, wrist, 0, -0.04, 0, 0.075, 0.09, 0.075);
      if (lado === 1 && npc.taza) this.pieza(npc, 19, wrist, 0, -0.07, 0.04, 0.07, 0.09, 0.07); else if (lado === 1) this.ocultar(npc, 19);
    };
    brazo(0); brazo(1);

    // ── piernas ──
    const pierna = (lado: 0 | 1) => {
      const sgn = lado === 0 ? -1 : 1;
      const hip = J1.copy(R).multiply(T.makeTranslation(sgn * sep, HIP_Y, 0)).multiply(M.makeRotationX(-muslo[lado]));
      this.pieza(npc, 13 + lado, hip, 0, -THIGH / 2, 0, 0.14 * b, THIGH, 0.15 * b);
      const knee = J2.copy(hip).multiply(T.makeTranslation(0, -THIGH, 0)).multiply(M.makeRotationX(rodilla[lado]));
      this.pieza(npc, 15 + lado, knee, 0, -SHIN / 2, 0, 0.12 * b, SHIN, 0.13 * b);
      const ankle = J3.copy(knee).multiply(T.makeTranslation(0, -SHIN, 0));
      this.pieza(npc, 17 + lado, ankle, 0, -0.01, 0.05, 0.11 * b, 0.07, 0.26);
    };
    pierna(0); pierna(1);
    if (l.maletin) this.pieza(npc, 21, R, 0.42, 0.09 - dy / s, 0.15, 0.34, 0.18, 0.22); else this.ocultar(npc, 21); // maletín de lustrar junto a los pies
  }

  /** Oculta todas las piezas de un NPC que salió de la plaza. */
  quitar(npc: Npc): void { for (let k = 0; k < PIEZAS; k++) this.ocultar(npc, k); }

  terminar(): void { this.mesh.instanceMatrix.needsUpdate = true; }
  commitColores(): void { if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
  get max(): number { return this.capacidad; }
}
