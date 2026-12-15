import * as THREE from 'three';
import { AMBIENTE, Fotograma } from '../config/ambiente';

export type Fase = 'amanecer' | 'día' | 'atardecer' | 'noche';

export interface EstadoCiclo {
  fase: Fase;
  /** 0 = día, 1 = noche cerrada. */
  noche: number;
  /** 0..1: cuánto están encendidas las luces artificiales (farolas, ventanas, faros). */
  luces: number;
  /** Elevación del sol sobre el horizonte (rad); negativa de noche. */
  elevacion: number;
}

const suavizar = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Fase del día según la hora. */
export function faseDe(hora: number): Fase {
  const F = AMBIENTE.fases;
  for (const [nombre, clave] of [['amanecer', 'amanecer'], ['día', 'dia'], ['atardecer', 'atardecer']] as const) {
    const [a, b] = F[clave];
    if (hora >= a && hora < b) return nombre;
  }
  return 'noche';
}

/** Interpolación de la curva del día. Devuelve valores listos para usar (colores en `out`). */
export function muestrearCiclo(hora: number, tabla: Fotograma[] = AMBIENTE.ciclo): { a: Fotograma; b: Fotograma; t: number } {
  const h = ((hora % 24) + 24) % 24;
  let i = 0;
  while (i < tabla.length - 2 && h >= tabla[i + 1].h) i++;
  const a = tabla[i], b = tabla[i + 1];
  return { a, b, t: Math.min(1, Math.max(0, (h - a.h) / (b.h - a.h))) };
}

/** Elevación del sol (rad) a una hora: 0 a la salida y la puesta, máxima al mediodía solar, negativa de noche. */
export function elevacionSol(hora: number): number {
  const { sale, pone } = AMBIENTE.sol, h = ((hora % 24) + 24) % 24;
  const dia = pone - sale;
  const t = h >= sale && h <= pone ? (h - sale) / dia : -(((h - pone + 24) % 24) / (24 - dia));
  return Math.sin(Math.PI * Math.abs(t)) * (t >= 0 ? 1 : -1) * (Math.PI / 2.2);
}

/**
 * Ciclo día/noche: mueve el sol (de noche, la luna), cambia el cielo, la niebla y la luz ambiente según la hora.
 * Es una sola luz direccional y una ambiental: no cuesta nada más por farola ni por ventana.
 */
export class Ciclo {
  private readonly c1 = new THREE.Color();
  private readonly c2 = new THREE.Color();
  estado: EstadoCiclo = { fase: 'día', noche: 0, luces: 0, elevacion: 1 };
  /** Dirección hacia la luz (normalizada), de sol o luna. */
  readonly haciaLuz = new THREE.Vector3(0.5, 0.8, 0.3);

  constructor(
    private readonly sol: THREE.DirectionalLight,
    private readonly ambiente: THREE.AmbientLight,
    private readonly cielo: THREE.Color,
    private readonly niebla: THREE.Fog,
  ) {}

  update(hora: number): EstadoCiclo {
    const { a, b, t } = muestrearCiclo(hora);
    const lerp = (x: number, y: number) => x + (y - x) * t;
    this.cielo.copy(this.c1.set(a.cielo)).lerp(this.c2.set(b.cielo), t);
    this.niebla.color.copy(this.cielo);
    const noche = lerp(a.noche, b.noche);
    this.niebla.near = AMBIENTE.niebla.cerca + (AMBIENTE.niebla.cercaNoche - AMBIENTE.niebla.cerca) * noche;
    this.niebla.far = AMBIENTE.niebla.lejos + (AMBIENTE.niebla.lejosNoche - AMBIENTE.niebla.lejos) * noche;
    this.sol.color.copy(this.c1.set(a.solColor)).lerp(this.c2.set(b.solColor), t);
    this.sol.intensity = lerp(a.solInt, b.solInt);
    this.ambiente.color.copy(this.c1.set(a.ambColor)).lerp(this.c2.set(b.ambColor), t);
    this.ambiente.intensity = lerp(a.ambInt, b.ambInt);

    // Dirección: el sol sale por el este (+x) y se pone por el oeste; de noche la luz es la luna, al otro lado.
    // Entre una y otra se mezclan las posiciones para que las sombras no den un salto.
    const { sale, pone } = AMBIENTE.sol, h = ((hora % 24) + 24) % 24, dia = pone - sale;
    // ángulos continuos (sin recortar): el sol sube de 0 a π entre la salida y la puesta; la luna, entre la puesta y la salida
    const envolver = (d: number) => ((((d + 12) % 24) + 24) % 24) - 12;
    const ts = (Math.PI * envolver(h - sale)) / dia, tl = (Math.PI * envolver(h - pone)) / (24 - dia);
    const sx = Math.cos(ts), sy = Math.sin(ts), lx = Math.cos(tl), ly = Math.sin(tl);
    const diurno = suavizar(sale - 1.2, sale + 1.2, h) * (1 - suavizar(pone - 1.2, pone + 1.2, h));
    const x = lx + (sx - lx) * diurno, y = ly + (sy - ly) * diurno;
    this.haciaLuz.set(x, Math.max(y, 0.3), 0.35).normalize();

    this.estado = { fase: faseDe(h), noche, luces: suavizar(0.25, 0.75, noche), elevacion: elevacionSol(h) };
    return this.estado;
  }
}
