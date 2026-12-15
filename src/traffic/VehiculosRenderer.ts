import * as THREE from 'three';
import { Halos } from '../ambiente/Halos';
import { AMBIENTE } from '../config/ambiente';
import { TRAFICO } from '../config/trafico';
import { crearRng, lookMotociclista, PALETA } from '../npc/look';
import { Npc } from '../npc/Npc';
import { NpcRenderer } from '../npc/NpcRenderer';
import { Seat } from '../plaza/layout';
import { modeloGeo, ModeloGeo, ruedaGeo } from './modelos';
import { Vehiculo } from './Vehiculo';

const POR_MODELO = 32;
const MAX_RUEDAS = 4 * 40 + 2 * 12;
const MAX_CONDUCTORES = 48;
const MAX_JINETES = 12;
const DIM = '#5a1612', FRENO = '#ff3322';

interface Malla { geo: ModeloGeo; pintura: THREE.InstancedMesh; detalles: THREE.InstancedMesh; vidrio: THREE.InstancedMesh | null; luces: THREE.InstancedMesh; faros: THREE.InstancedMesh; n: number }

const M = new THREE.Matrix4(), B = new THREE.Matrix4(), T = new THREE.Matrix4(), RX = new THREE.Matrix4(), SC = new THREE.Matrix4();
const Q = new THREE.Quaternion(), V = new THREE.Vector3(), UNO = new THREE.Vector3(1, 1, 1), EJE_Y = new THREE.Vector3(0, 1, 0);
const COL = new THREE.Color(), COL_DIM = new THREE.Color(DIM), COL_FRENO = new THREE.Color(FRENO);

/**
 * Dibuja los vehículos con mallas instanciadas por modelo (pintura, detalles, vidrio y luces de freno comparten la matriz de
 * cada vehículo), ruedas que giran, conductores visibles dentro de los autos y motociclistas con el sistema de NPCs.
 */
export class VehiculosRenderer {
  private readonly mallas = new Map<string, Malla>();
  private readonly ruedas: THREE.InstancedMesh;
  private readonly cabezas: THREE.InstancedMesh;
  private readonly torsos: THREE.InstancedMesh;
  private readonly jinetes = new NpcRenderer(MAX_JINETES);
  private readonly jinetePorVehiculo = new Map<number, Npc>();
  private readonly slotsLibres: number[] = [];
  private nRuedas = 0; private nCond = 0;
  private readonly piel = PALETA.piel.map((h) => new THREE.Color(h));
  private readonly camisas = ['#e8e6df', '#3a6ea5', '#6b6f78', '#2f4a7a', '#b8353c', '#d8d1bd', '#2f8a5a'].map((h) => new THREE.Color(h));
  private readonly fakeSeat = { y: 0.8 } as Seat;
  /** Faros: de día un tono apagado, de noche brillan (material sin iluminación). */
  private readonly faroMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  private readonly halos = new Halos(64, AMBIENTE.vehiculos.tamañoHalo, '#fff0c0');
  private readonly pHalo = new THREE.Vector3();
  /** 0..1: cuánto están encendidas las luces artificiales (lo fija el ciclo día/noche). */
  luces = 0;

  constructor(scene: THREE.Scene) {
    const pintura = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const detalle = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const vidrio = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.38, depthWrite: false });
    const luz = new THREE.MeshBasicMaterial({ vertexColors: true });
    const faro = this.faroMat;
    const inst = (g: THREE.BufferGeometry, m: THREE.Material, n: number, sombra: boolean) => {
      const im = new THREE.InstancedMesh(g, m, n);
      im.castShadow = sombra; im.receiveShadow = sombra; im.frustumCulled = false; im.count = 0; scene.add(im);
      return im;
    };
    for (const m of [...TRAFICO.autosModelos, ...TRAFICO.motosModelos]) {
      const geo = modeloGeo(m.id);
      const gv = geo.vidrio ? inst(geo.vidrio, vidrio, POR_MODELO, false) : null;
      if (gv) gv.renderOrder = 2;
      this.mallas.set(m.id, { geo, pintura: inst(geo.pintura, pintura, POR_MODELO, true), detalles: inst(geo.detalles, detalle, POR_MODELO, true), vidrio: gv, luces: inst(geo.luces, luz, POR_MODELO, false), faros: inst(geo.faros, faro, POR_MODELO, false), n: 0 });
    }
    this.ruedas = inst(ruedaGeo(), detalle, MAX_RUEDAS, true);
    this.cabezas = inst(new THREE.BoxGeometry(0.22, 0.24, 0.22).translate(0, 0, 0), new THREE.MeshLambertMaterial({ flatShading: true }), MAX_CONDUCTORES, false);
    this.torsos = inst(new THREE.BoxGeometry(0.42, 0.5, 0.26), new THREE.MeshLambertMaterial({ flatShading: true }), MAX_CONDUCTORES, false);
    scene.add(this.jinetes.mesh, this.halos.points);
    for (let i = MAX_JINETES - 1; i >= 0; i--) this.slotsLibres.push(i);
  }

  private base(v: Vehiculo, y: number): THREE.Matrix4 {
    Q.setFromAxisAngle(EJE_Y, v.yaw);
    return B.compose(V.set(v.x, y, v.z), Q, UNO);
  }

  actualizar(vs: readonly Vehiculo[]): void {
    const y0 = TRAFICO.carril.y;
    for (const m of this.mallas.values()) m.n = 0;
    this.nRuedas = 0; this.nCond = 0;
    const vivos = new Set<number>();
    this.halos.vaciar();
    this.faroMat.color.setScalar(0.55 + 0.45 * this.luces);
    for (const v of vs) {
      const m = this.mallas.get(v.modeloId);
      if (!m || m.n >= POR_MODELO) continue;
      const i = m.n++;
      const base = this.base(v, y0);
      m.pintura.setMatrixAt(i, base); m.pintura.setColorAt(i, COL.set(v.color));
      m.detalles.setMatrixAt(i, base);
      m.vidrio?.setMatrixAt(i, base);
      m.luces.setMatrixAt(i, base); m.luces.setColorAt(i, v.luzFreno ? COL_FRENO : COL_DIM);
      m.faros.setMatrixAt(i, base);
      if (this.luces > 0.02) for (const [hx, hy, hz] of m.geo.haloFaros) { this.pHalo.set(hx, hy, hz).applyMatrix4(base); this.halos.añadir(this.pHalo.x, this.pHalo.y, this.pHalo.z); }
      // ruedas: giran con la distancia recorrida
      const g = m.geo;
      for (const [rx, rz] of g.ruedas) {
        if (this.nRuedas >= MAX_RUEDAS) break;
        M.copy(base).multiply(T.makeTranslation(rx, g.radioRueda, rz)).multiply(RX.makeRotationX(v.rueda)).multiply(SC.makeScale(g.anchoRueda, g.radioRueda, g.radioRueda));
        this.ruedas.setMatrixAt(this.nRuedas++, M);
      }
      if (g.conductor && this.nCond < MAX_CONDUCTORES) {
        const [cx, cy, cz] = g.conductor, k = this.nCond++;
        M.copy(base).multiply(T.makeTranslation(cx, cy, cz)); this.torsos.setMatrixAt(k, M);
        M.copy(base).multiply(T.makeTranslation(cx, cy + 0.4, cz + 0.02)); this.cabezas.setMatrixAt(k, M);
        this.torsos.setColorAt(k, this.camisas[v.id % this.camisas.length]); this.cabezas.setColorAt(k, this.piel[(v.id * 7) % this.piel.length]);
      }
      if (g.jinete) { vivos.add(v.id); this.jinete(v, g); }
    }
    // jinetes de las motos que ya no existen: se liberan
    for (const [id, n] of this.jinetePorVehiculo) if (!vivos.has(id)) { this.jinetes.quitar(n); this.slotsLibres.push(n.slot); this.jinetePorVehiculo.delete(id); }
    for (const m of this.mallas.values()) {
      for (const im of [m.pintura, m.detalles, m.vidrio, m.luces, m.faros]) if (im) { im.count = m.n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    }
    this.ruedas.count = this.nRuedas; this.ruedas.instanceMatrix.needsUpdate = true;
    this.torsos.count = this.cabezas.count = this.nCond;
    for (const im of [this.torsos, this.cabezas]) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    this.jinetes.terminar();
    this.halos.aplicar(this.luces);
  }

  /** El motociclista es un NPC sentado en la moto, con las manos en el manillar y casco. */
  private jinete(v: Vehiculo, g: ModeloGeo): void {
    let n = this.jinetePorVehiculo.get(v.id);
    if (!n) {
      const slot = this.slotsLibres.pop();
      if (slot === undefined) return;
      n = new Npc(1000 + v.id, 'paseante', lookMotociclista(crearRng(v.id * 31 + 7), v.modeloId === 'trabajo'), v.x, v.z, v.yaw);
      n.sit = 1; n.empujaCarrito = true; n.seat = this.fakeSeat;
      this.jinetes.asignar(n, slot); this.jinetes.commitColores();
      this.jinetePorVehiculo.set(v.id, n);
    }
    const J = g.jinete!, s = Math.sin(v.yaw), c = Math.cos(v.yaw);
    n.x = v.x + s * J.z; n.z = v.z + c * J.z; n.yaw = v.yaw; n.y = TRAFICO.carril.y;
    this.fakeSeat.y = J.y;
    this.jinetes.escribir(n);
  }
}
