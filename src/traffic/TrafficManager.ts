import * as THREE from 'three';
import { TRAFICO } from '../config/trafico';
import { crearRng, Rng } from '../npc/look';
import { Carril, Punto, RedTrafico } from './Carril';
import { DebugTrafico } from './DebugTrafico';
import { TipoVehiculo, Vehiculo } from './Vehiculo';
import { VehiculosRenderer } from './VehiculosRenderer';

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

  constructor(readonly red: RedTrafico, scene: THREE.Scene, private readonly rng: Rng = crearRng(777)) {
    for (const c of red.carriles) this.porCarril.set(c, []);
    this.render = new VehiculosRenderer(scene);
    this.debug = new DebugTrafico(this);
    this.sortearObjetivos();
  }

  private sortearObjetivos(): void {
    const r = this.rng;
    const rango = (min: number, max: number) => min + Math.floor(r() * (max - min + 1));
    // un margen de 1 evita bajar del mínimo mientras un vehículo sale y el siguiente aún no entró
    this.objetivo.auto = rango(TRAFICO.autos.min + 1, TRAFICO.autos.max - 1);
    this.objetivo.moto = rango(TRAFICO.motos.min + 1, TRAFICO.motos.max);
    const R = TRAFICO.recalcularObjetivo;
    this.proxSorteo = this.t + R.min + r() * (R.max - R.min);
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
    v.carril.en(v.s, P);
    const c = Math.cos(P.yaw), s = Math.sin(P.yaw);
    v.x = P.x + c * v.lateral; v.z = P.z - s * v.lateral; v.yaw = P.yaw;
  }

  update(dt: number): void {
    const t0 = performance.now();
    dt = Math.min(dt, DT_MAX);
    this.t += dt;
    if (this.t >= this.proxSorteo) this.sortearObjetivos();
    const C = TRAFICO.conduccion;
    this.ordenar();

    for (const lista of this.porCarril.values()) {
      for (let i = 0; i < lista.length; i++) {
        const v = lista[i], lider = i > 0 ? lista[i - 1] : null;
        const a = v.aceleracionMax, b = C.frenadoComodo;
        let acc = a * (1 - Math.pow(v.v / v.v0, 4));
        let motivo = '';
        let hueco = Infinity, vl = v.v;
        if (lider) { hueco = lider.s - v.s - (lider.largo + v.largo) / 2; vl = lider.v; motivo = 'vehículo delante'; }
        if (v.libreDelante < hueco) { hueco = v.libreDelante; vl = 0; motivo = 'obstáculo'; }
        if (hueco < Infinity) {
          const dv = v.v - vl;
          const sEst = C.huecoMinimo + Math.max(0, v.v * C.tiempoSeparacion + (v.v * dv) / (2 * Math.sqrt(a * b)));
          const inter = (sEst / Math.max(hueco, 0.1)) ** 2;
          acc -= a * inter;
          if (hueco > sEst * 1.6) motivo = ''; // lejos: no es lo que condiciona su marcha
        }
        acc = Math.max(acc, -C.frenadoMaximo);
        v.acc = acc;
        v.v = Math.max(0, v.v + acc * dt);
        v.s += v.v * dt;
        v.rueda += (v.v * dt) / (v.tipo === 'auto' ? 0.32 : 0.28);
        v.luzFreno = acc < -0.6 || (v.v < 0.2 && motivo !== '');
        v.motivo = motivo;
        v.estado = v.v < 0.3 && motivo ? 'esperando' : acc < -0.8 ? 'frenando' : 'avanzando';
        this.colocar(v);
      }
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
      `tráfico: autos ${this.contar('auto')} (${TRAFICO.autos.min}–${TRAFICO.autos.max}) · motos ${this.contar('moto')} (${TRAFICO.motos.min}–${TRAFICO.motos.max}) · ${this.msFrame.toFixed(2)} ms/frame`,
      `  calles: ${calles}`,
      `  estados: avanzando ${por.avanzando} · frenando ${por.frenando} · esperando ${por.esperando}`,
      ap ? `  apuntando: ${ap}` : '',
    ].filter(Boolean).join('\n');
  }
}
