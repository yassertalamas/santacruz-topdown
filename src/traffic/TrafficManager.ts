import * as THREE from 'three';
import { PLAZA } from '../config/plaza';
import { TRAFICO } from '../config/trafico';
import { crearRng, Rng } from '../npc/look';
import { Carril, Punto, RedTrafico } from './Carril';
import { AMBIENTE } from '../config/ambiente';
import { Dinamico } from '../physics/CollisionWorld';
import { Peatonal } from '../plaza/layout';
import { Cruce } from './Cruces';
import { DebugTrafico } from './DebugTrafico';
import { TipoVehiculo, Vehiculo } from './Vehiculo';
import { VehiculosRenderer } from './VehiculosRenderer';

/** Algo que un vehículo no debe atropellar: peatón (NPC), jugador a pie o montado en patineta. */
export interface Obstaculo { x: number; z: number; r: number; vx?: number; vz?: number; /** Holgura lateral extra (m): 0.7 si no se indica (personas); menor para objetos pequeños y quietos. */ margen?: number }

const DT_MAX = 0.1;
const P: Punto = { x: 0, z: 0, yaw: 0 };

/** Elige un elemento con probabilidad proporcional a `peso`. */
function ponderado<T extends { peso: number }>(rng: Rng, xs: readonly T[]): number {
  let t = 0; for (const x of xs) t += x.peso;
  let r = rng() * t;
  for (let i = 0; i < xs.length; i++) { r -= xs[i].peso; if (r <= 0) return i; }
  return xs.length - 1;
}

/**
 * Tráfico de las dos calles con circulación: los vehículos aparecen al inicio de cada carril, avanzan en su sentido
 * manteniendo la distancia con el de adelante (IDM simplificado) y desaparecen al final. Mantiene siempre entre
 * `autos.min..max` autos y `motos.min..max` motos en total.
 */
export class TrafficManager {
  readonly vehiculos: Vehiculo[] = [];
  readonly debug: DebugTrafico;
  readonly render: VehiculosRenderer;
  /** Vehículos de cada carril ordenados de más adelantado a menos (se reordena cada frame). */
  private readonly porCarril = new Map<Carril, Vehiculo[]>();
  private readonly objetivo: Record<TipoVehiculo, number> = { auto: 0, moto: 0 };
  private t = 0;
  private proxSorteo = 0;
  private siguienteId = 1;
  private msFrame = 0;
  /** Quién está sobre o cerca de la calzada: la rellena el juego cada frame (NPCs y jugador). Devuelve cuántos puso. */
  fuente: ((out: Obstaculo[]) => number) | null = null;
  private readonly obs: Obstaculo[] = Array.from({ length: 128 }, () => ({ x: 0, z: 0, r: 0.4, vx: 0, vz: 0 }));
  /** Mundo de colisión al que se pasan los vehículos como sólidos móviles (el jugador, la patineta y los NPCs no los atraviesan). */
  mundo: { setDinamicos(rects: readonly Dinamico[], n: number): void } | null = null;
  private readonly rects: Dinamico[] = Array.from({ length: 64 }, () => ({ x: 0, z: 0, yaw: 0, hw: 1, hl: 2 }));
  /** Rodeos hechos (para depurar y probar). */
  rodeos = 0;
  private nObs = 0;
  /** Eje de cada calle con tráfico (punto medio de los carriles, cada 2 m) para saber si alguien está sobre la calzada. */
  private readonly ejes: { x: number; z: number; nx: number; nz: number }[] = [];

  constructor(readonly red: RedTrafico, scene: THREE.Scene, readonly cruces: Cruce[] = [], readonly peatonales: Peatonal[] = [], private readonly rng: Rng = crearRng(777)) {
    for (const c of red.carriles) this.porCarril.set(c, []);
    this.render = new VehiculosRenderer(scene);
    this.debug = new DebugTrafico(this);
    this.sortearObjetivos();
    const [mx, mz] = PLAZA.monumento;
    for (const cs of red.porCalle) {
      const n = cs[0].n, paso = Math.max(1, Math.round(2 / cs[0].paso));
      for (let i = 0; i < n; i += paso) {
        const ps = cs.map((c) => c.muestra(i)), x = ps.reduce((a, p) => a + p.x, 0) / ps.length, z = ps.reduce((a, p) => a + p.z, 0) / ps.length;
        let nx = Math.cos(ps[0].yaw), nz = -Math.sin(ps[0].yaw);
        if ((mx - x) * nx + (mz - z) * nz < 0) { nx = -nx; nz = -nz; }
        this.ejes.push({ x, z, nx, nz }); // la normal apunta hacia la plaza
      }
    }
  }

  /** Si (x, z) está sobre la calzada de una calle con tráfico: punto del eje y normal hacia la plaza; si no, null. */
  calzada(x: number, z: number): { x: number; z: number; nx: number; nz: number } | null {
    let mejor: { x: number; z: number; nx: number; nz: number } | null = null, md = (TRAFICO.cruce.semiCalzada + 0.1) ** 2;
    for (const e of this.ejes) { const d = (e.x - x) ** 2 + (e.z - z) ** 2; if (d < md) { md = d; mejor = e; } }
    return mejor;
  }

  /** 0 = día, 1 = noche: de noche el tráfico baja a los límites de `AMBIENTE.vida.trafico`. */
  noche = 0;

  /** Límites de autos y motos según la hora (de día, los de `TRAFICO`). */
  limites(): { autos: { min: number; max: number }; motos: { min: number; max: number } } {
    const N = AMBIENTE.vida.trafico, k = this.noche, l = (a: number, b: number) => Math.round(a + (b - a) * k);
    return {
      autos: { min: l(TRAFICO.autos.min, N.autos.min), max: l(TRAFICO.autos.max, N.autos.max) },
      motos: { min: l(TRAFICO.motos.min, N.motos.min), max: l(TRAFICO.motos.max, N.motos.max) },
    };
  }

  private sortearObjetivos(): void {
    const r = this.rng;
    const rango = (min: number, max: number) => min + Math.floor(r() * (max - min + 1));
    // un margen de 1 evita bajar del mínimo mientras un vehículo sale y el siguiente aún no entró
    const L = this.limites();
    this.objetivo.auto = rango(L.autos.min + 1, L.autos.max - 1);
    this.objetivo.moto = rango(L.motos.min + 1, L.motos.max);
    const R = TRAFICO.recalcularObjetivo;
    this.proxSorteo = this.t + R.min + r() * (R.max - R.min);
  }

  /**
   * ¿Puede un peatón empezar a cruzar ahora? No si un vehículo en marcha llegará al cruce antes de que termine de cruzar
   * (o está sobre él); sí si está detenido antes del cruce.
   */
  cruceLibre(c: Cruce): boolean {
    const X = TRAFICO.cruce;
    for (const v of this.vehiculos) {
      if (v.carril.calle !== c.calle) continue;
      const sC = c.s[v.carril.indice], dFront = sC - (v.s + v.largo / 2), dBack = v.s - v.largo / 2 - sC;
      if (dBack > c.semiLargo) continue; // ya pasó
      if (v.v < 0.5 && dFront > c.semiLargo + 1) continue; // detenido antes del cruce
      if (dFront < X.seguridadBase + v.v * X.seguridadFactor) return false;
    }
    return true;
  }

  /** ¿Hay alguien sobre la calzada del cruce? Reservas de peatones que cruzan, o cualquier obstáculo dentro del rectángulo. */
  private actualizarCruces(): void {
    for (const c of this.cruces) {
      let ocupado = c.reservas > 0;
      for (let i = 0; i < this.nObs && !ocupado; i++) {
        const o = this.obs[i], dx = o.x - c.x, dz = o.z - c.z;
        if (Math.abs(dx * c.tx + dz * c.tz) < c.semiLargo + 0.5 && Math.abs(dx * c.ex + dz * c.ez) < c.semiCalzada + 0.2) ocupado = true;
      }
      c.ocupado = ocupado;
    }
  }

  /**
   * El vehículo del tráfico al alcance de (px, pz) que se puede tomar: a menos de `alcance` m de su carrocería y yendo a
   * menos de `vMax` m/s (parado o despacio). Devuelve el más cercano o null.
   */
  tomable(px: number, pz: number, alcance: number, vMax: number): Vehiculo | null {
    let mejor: Vehiculo | null = null, md = alcance;
    for (const v of this.vehiculos) {
      if (v.v > vMax) continue;
      const dx = px - v.x, dz = pz - v.z, s = Math.sin(v.yaw), c = Math.cos(v.yaw);
      const lz = dx * s + dz * c, lx = dx * c - dz * s; // coordenadas en el marco del vehículo
      const d = Math.hypot(Math.max(0, Math.abs(lx) - v.ancho / 2), Math.max(0, Math.abs(lz) - v.largo / 2));
      if (d < md) { md = d; mejor = v; }
    }
    return mejor;
  }

  /** Saca un vehículo del tráfico (el jugador lo tomó): deja de simularse y de dibujarse. */
  retirar(v: Vehiculo): void {
    v.activo = false;
    const l = this.porCarril.get(v.carril); if (l && l.includes(v)) l.splice(l.indexOf(v), 1);
    const i = this.vehiculos.indexOf(v); if (i >= 0) this.vehiculos.splice(i, 1);
    if (v.cambioA) { const l2 = this.porCarril.get(v.cambioA); if (l2 && l2.includes(v)) l2.splice(l2.indexOf(v), 1); }
  }

  contar(tipo: TipoVehiculo): number { let n = 0; for (const v of this.vehiculos) if (v.tipo === tipo) n++; return n; }

  /** Rellena las calles con vehículos ya en marcha, repartidos a lo largo de los carriles. */
  poblar(): void {
    for (const tipo of ['auto', 'moto'] as const) {
      let guardia = 0;
      while (this.contar(tipo) < this.objetivo[tipo] && guardia++ < 400) {
        const c = this.elegirCarril();
        const s = this.rng() * c.largo * 0.92;
        const lista = this.porCarril.get(c)!;
        const v = this.crear(tipo, c);
        v.s = s;
        // sin solaparse con otro del mismo carril
        if (lista.some((o) => Math.abs(o.s - s) < (o.largo + v.largo) / 2 + 12)) continue;
        v.v = v.v0 * 0.9;
        this.añadir(v);
      }
    }
    this.ordenar();
    for (const v of this.vehiculos) this.colocar(v);
  }

  private elegirCarril(): Carril {
    // más probable en la calle que tiene menos vehículos (reparto aleatorio pero equilibrado)
    const n = this.red.porCalle.map((cs) => cs.reduce((a, c) => a + this.porCarril.get(c)!.length, 0));
    const w = n.map((x) => 1 + Math.max(0, Math.max(...n) - x) * 0.35);
    let r = this.rng() * w.reduce((a, b) => a + b, 0), calle = 0;
    for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) { calle = i; break; } }
    const cs = this.red.porCalle[calle];
    return cs[Math.floor(this.rng() * cs.length)];
  }

  private crear(tipo: TipoVehiculo, carril: Carril): Vehiculo {
    const r = this.rng, C = TRAFICO.conduccion;
    const modelos: readonly { id: string; largo: number; ancho: number; alto: number; peso: number }[] = tipo === 'auto' ? TRAFICO.autosModelos : TRAFICO.motosModelos;
    const mi = ponderado(r, modelos), m = modelos[mi];
    const paleta = tipo === 'auto' ? TRAFICO.coloresAuto : TRAFICO.coloresMoto;
    const color = tipo === 'auto' && m.id === 'taxi' ? TRAFICO.colorTaxi : paleta[Math.floor(r() * paleta.length)];
    const vr = tipo === 'auto' ? C.velocidadAuto : C.velocidadMoto;
    const v = new Vehiculo(this.siguienteId++, tipo, mi, m.id, color, carril, m.largo, m.ancho, m.alto, tipo === 'auto' ? C.aceleracionAuto : C.aceleracionMoto);
    v.v0 = vr.min + r() * (vr.max - vr.min);
    if (tipo === 'moto') v.lateral = (r() * 2 - 1) * C.lateralMoto;
    return v;
  }

  private añadir(v: Vehiculo): void { this.vehiculos.push(v); this.porCarril.get(v.carril)!.push(v); }

  private ordenar(): void { for (const l of this.porCarril.values()) l.sort((a, b) => b.s - a.s); }

  /** ¿Cabe un vehículo nuevo en la entrada de este carril? Devuelve la velocidad máxima de entrada o -1. */
  private huecoEntrada(c: Carril, largo: number): number {
    const l = this.porCarril.get(c)!;
    const ult = l.length ? l[l.length - 1] : null;
    if (!ult) return Infinity;
    const libre = ult.s - (ult.largo + largo) / 2;
    return libre > TRAFICO.huecoAparicion ? ult.v : -1;
  }

  private aparecer(tipo: TipoVehiculo): boolean {
    for (let intento = 0; intento < 6; intento++) {
      const c = this.elegirCarril();
      const v = this.crear(tipo, c);
      const vmax = this.huecoEntrada(c, v.largo);
      if (vmax < 0) continue;
      v.s = 0; v.v = Math.min(v.v0 * 0.85, vmax);
      this.añadir(v); this.colocar(v);
      return true;
    }
    return false;
  }

  private colocar(v: Vehiculo): void {
    if (v.cambioDe && v.cambioA) {
      // cambio de carril: se desliza de un carril al otro (suavizado) y se orienta según el movimiento lateral
      v.cambioDe.en(v.s, P);
      const ax = P.x, az = P.z, ay = P.yaw;
      v.cambioA.en(v.s, P);
      const k = v.cambioT * v.cambioT * (3 - 2 * v.cambioT), dk = 6 * v.cambioT * (1 - v.cambioT) / TRAFICO.rodeo.duracion;
      const lx = Math.cos(ay), lz = -Math.sin(ay), lat = (P.x - ax) * lx + (P.z - az) * lz; // + = a la izquierda
      const x = ax + (P.x - ax) * k, z = az + (P.z - az) * k;
      const c = Math.cos(ay), s = Math.sin(ay);
      v.x = x + c * v.lateral; v.z = z - s * v.lateral;
      v.yaw = ay + Math.atan2(lat * dk, Math.max(v.v, 1));
      return;
    }
    v.carril.en(v.s, P);
    const c = Math.cos(P.yaw), s = Math.sin(P.yaw);
    v.x = P.x + c * v.lateral; v.z = P.z - s * v.lateral; v.yaw = P.yaw;
  }

  /** ¿Puede `v` pasar al carril vecino para rodear lo que tiene delante? Devuelve ese carril o null. */
  private carrilRodeo(v: Vehiculo): Carril | null {
    const R = TRAFICO.rodeo, cs = this.red.porCalle[v.carril.calle];
    for (const idx of [v.carril.indice - 1, v.carril.indice + 1]) {
      const dest = cs[idx];
      if (!dest) continue;
      // otros vehículos en el carril de destino (o que van hacia él)
      let ok = true;
      for (const o of this.vehiculos) {
        if (o === v) continue;
        const enDest = o.carril === dest || o.cambioA === dest;
        if (enDest && o.s > v.s - R.huecoAtras && o.s < v.s + R.huecoAdelante) { ok = false; break; }
      }
      if (!ok) continue;
      // personas u objetos en el camino por ese carril
      for (let d = 0; d <= 28 && ok; d += 3) {
        const p = dest.en(v.s + d, P);
        for (let k = 0; k < this.nObs; k++) {
          const o = this.obs[k];
          if (Math.abs(o.x - p.x) > 6 || Math.abs(o.z - p.z) > 6) continue;
          if (Math.hypot(o.x - p.x, o.z - p.z) < v.ancho / 2 + o.r + R.margen) { ok = false; break; }
        }
      }
      if (!ok) continue;
      // no se cambia de carril sobre un cruce ocupado
      for (const c of this.cruces) if (c.ocupado && c.calle === v.carril.calle && Math.abs(c.s[v.carril.indice] - v.s) < 30) ok = false;
      if (ok) return dest;
    }
    return null;
  }

  update(dt: number): void {
    const t0 = performance.now();
    dt = Math.min(dt, DT_MAX);
    this.t += dt;
    if (this.t >= this.proxSorteo) this.sortearObjetivos();
    const C = TRAFICO.conduccion;
    this.ordenar();
    this.nObs = this.fuente ? Math.min(this.fuente(this.obs), this.obs.length) : 0;
    this.actualizarCruces();

    const R = TRAFICO.rodeo, minimo = TRAFICO.distanciaMinima;
    const cambiando: Vehiculo[] = [];
    for (const lista of this.porCarril.values()) {
      for (let i = 0; i < lista.length; i++) {
        const v = lista[i], lider = i > 0 ? lista[i - 1] : null;
        const a = v.aceleracionMax, b = C.frenadoComodo;
        let motivo = '', tipo: Vehiculo['bloqueo'] = '';
        let hueco = Infinity, vl = v.v;
        let huecoLider = Infinity, huecoObs = Infinity, rozando = false;
        if (lider) { huecoLider = lider.s - v.s - (lider.largo + v.largo) / 2; hueco = huecoLider; vl = lider.v; motivo = 'vehículo delante'; tipo = 'vehiculo'; }
        // peatones, jugador y patineta delante (o a punto de entrar en su camino), dentro del pasillo del vehículo
        const sy = Math.sin(v.yaw), cy = Math.cos(v.yaw), mira = Math.min(40, 8 + v.v * 3);
        for (let k = 0; k < this.nObs; k++) {
          const o = this.obs[k], dx = o.x - v.x, dz = o.z - v.z;
          if (dx > 45 || dx < -45 || dz > 45 || dz < -45) continue;
          const lim = v.ancho / 2 + o.r + (o.margen ?? 0.7);
          let d = dx * sy + dz * cy;
          const lat = Math.abs(dx * cy - dz * sy);
          if (d > -v.largo / 2 && d <= mira && lat <= lim) huecoObs = Math.min(huecoObs, d - v.largo / 2 - o.r);
          else if (d > -v.largo / 2 - 1 && d <= mira && lat <= lim + 0.9) rozando = true; // pasa cerca sin chocar: despacio
          if (o.vx || o.vz) { // lo que viene hacia el carril: dónde estará en ~1 s
            const px = dx + (o.vx ?? 0), pz = dz + (o.vz ?? 0);
            d = px * sy + pz * cy;
            if (d > 0 && d <= mira && Math.abs(px * cy - pz * sy) <= lim) huecoObs = Math.min(huecoObs, d - v.largo / 2 - o.r);
          }
        }
        const v0 = v.cambioA || rozando ? Math.min(v.v0, R.velocidad) : v.v0; // al rodear o pasar junto a alguien va despacio
        let acc = a * (1 - Math.pow(v.v / v0, 4));
        if (huecoObs < hueco) { hueco = huecoObs; vl = 0; motivo = 'peatón, jugador o patineta delante'; tipo = 'obstaculo'; }
        // cruces peatonales ocupados: se detiene antes del cruce, salvo que ya esté encima y no pueda frenar
        for (const c of this.cruces) {
          if (!c.ocupado || c.calle !== v.carril.calle) continue;
          const dBorde = c.s[v.carril.indice] - c.semiLargo - (v.s + v.largo / 2);
          if (dBorde > 60 || dBorde < -c.semiLargo * 2 - v.largo) continue; // lejos o ya lo cruzó
          // ya pasó la línea: termina de cruzar (si frenara encima, taparía el cruce para siempre); a quien tenga delante
          // en su pasillo igual lo respeta por `huecoObs`
          if (dBorde < -0.5) continue;
          const h = dBorde - TRAFICO.cruce.lineaPare + C.huecoMinimo;
          if (h < hueco) { hueco = h; vl = 0; motivo = 'cede el paso en cruce peatonal'; tipo = 'cruce'; }
        }
        if (hueco < Infinity) {
          const dv = v.v - vl;
          const sEst = C.huecoMinimo + Math.max(0, v.v * C.tiempoSeparacion + (v.v * dv) / (2 * Math.sqrt(a * b)));
          const inter = (sEst / Math.max(hueco, 0.1)) ** 2;
          acc -= a * inter;
          if (hueco > sEst * 1.6) { motivo = ''; tipo = ''; } // lejos: no es lo que condiciona su marcha
        }
        acc = Math.max(acc, -C.frenadoMaximo);
        v.acc = acc;
        v.v = Math.max(0, v.v + acc * dt);
        // red de seguridad: nunca se acerca a una persona ni a otro vehículo a menos de `minimo`, pase lo que pase
        let avance = v.v * dt;
        const limite = Math.min(huecoObs, huecoLider) - minimo;
        if (avance > Math.max(0, limite)) { avance = Math.max(0, limite); v.v = Math.min(v.v, avance / dt); }
        v.s += avance;
        v.rueda += (avance) / (v.tipo === 'auto' ? 0.32 : 0.28);
        v.luzFreno = acc < -0.6 || (v.v < 0.2 && motivo !== '');
        v.motivo = motivo; v.bloqueo = tipo;
        v.estado = v.v < 0.3 && motivo ? 'esperando' : acc < -0.8 ? 'frenando' : 'avanzando';
        // rodear: si lleva parado un rato por una persona/objeto delante y el otro carril está libre
        if (v.v < 0.3 && tipo === 'obstaculo') v.bloqueadoT += dt; else v.bloqueadoT = Math.max(0, v.bloqueadoT - dt * 2);
        if (!v.cambioA && v.bloqueadoT > R.espera) {
          const dest = this.carrilRodeo(v);
          if (dest) { v.cambioDe = v.carril; v.cambioA = dest; v.cambioT = 0; v.bloqueadoT = 0; this.rodeos++; }
        }
        if (v.cambioA) { v.cambioT = Math.min(1, v.cambioT + dt / R.duracion); cambiando.push(v); }
        this.colocar(v);
      }
    }
    // cambios de carril: a mitad de camino pasa a ser del carril nuevo (para quienes vienen detrás); al final termina
    for (const v of cambiando) {
      if (v.cambioT >= 0.5 && v.carril !== v.cambioA) {
        const l = this.porCarril.get(v.carril)!; l.splice(l.indexOf(v), 1);
        v.carril = v.cambioA!; this.porCarril.get(v.carril)!.push(v);
      }
      if (v.cambioT >= 1) { v.cambioDe = null; v.cambioA = null; v.cambioT = 0; }
    }

    // salida: al llegar al final del carril desaparece
    for (let i = this.vehiculos.length - 1; i >= 0; i--) {
      const v = this.vehiculos[i];
      if (v.s < v.carril.largo) continue;
      v.activo = false;
      const l = this.porCarril.get(v.carril)!;
      l.splice(l.indexOf(v), 1);
      this.vehiculos.splice(i, 1);
    }

    // entrada: mantiene la cantidad objetivo
    for (const tipo of ['auto', 'moto'] as const) {
      let n = this.contar(tipo);
      while (n < this.objetivo[tipo] && this.aparecer(tipo)) n++;
    }

    let nr = 0;
    for (const v of this.vehiculos) {
      if (nr >= this.rects.length) break;
      const r = this.rects[nr++]; r.x = v.x; r.z = v.z; r.yaw = v.yaw; r.hw = v.ancho / 2; r.hl = v.largo / 2;
    }
    this.mundo?.setDinamicos(this.rects, nr);
    this.render.actualizar(this.vehiculos);
    this.debug.actualizar();
    this.msFrame = this.msFrame * 0.95 + (performance.now() - t0) * 0.05;
  }

  /** Texto para el panel F1. */
  debugText(camera: THREE.Camera): string {
    const por = { avanzando: 0, frenando: 0, esperando: 0 };
    for (const v of this.vehiculos) por[v.estado]++;
    const calles = this.red.porCalle.map((cs, i) => `${this.red.calles[i].nombre.replace('Calle ', '')} (${this.red.calles[i].sentido}) ${cs.reduce((a, c) => a + this.porCarril.get(c)!.length, 0)}`).join(' · ');
    const ap = this.debug.apuntado(camera);
    return [
      `tráfico: autos ${this.contar('auto')} (${this.limites().autos.min}–${this.limites().autos.max}) · motos ${this.contar('moto')} (${this.limites().motos.min}–${this.limites().motos.max}) · ${this.msFrame.toFixed(2)} ms/frame`,
      `  calles: ${calles}`,
      `  estados: avanzando ${por.avanzando} · frenando ${por.frenando} · esperando ${por.esperando} · rodeando ${this.vehiculos.filter((v) => v.cambioA).length} (rodeos hechos ${this.rodeos})`,
      `  cruces peatonales: ${this.cruces.map((c) => `#${c.id}${c.ocupado ? ' OCUPADO' : ' libre'}${c.reservas ? ` (${c.reservas} cruzando)` : ''}`).join(' · ') || '—'}`,
      ap ? `  apuntando: ${ap}` : '',
    ].filter(Boolean).join('\n');
  }
}
