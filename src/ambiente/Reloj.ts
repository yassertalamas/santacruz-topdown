import { AMBIENTE } from '../config/ambiente';

/** Reloj del juego: `hora` va de 0 a 24. Avisa en cada hora en punto (para las campanas, y luego para el ciclo día/noche). */
export class Reloj {
  hora: number;
  private readonly horasPorSegundo: number;
  private readonly oyentes: ((hora: number) => void)[] = [];

  constructor(duracionDia = AMBIENTE.reloj.duracionDia, inicio = AMBIENTE.reloj.inicio) {
    this.horasPorSegundo = 24 / duracionDia;
    this.hora = ((inicio % 24) + 24) % 24;
  }

  /** `f` recibe la hora entera (0–23) cada vez que el reloj la alcanza. */
  alHoraEnPunto(f: (hora: number) => void): void { this.oyentes.push(f); }

  update(dt: number): void { this.avanzar(dt * this.horasPorSegundo); }

  /** Avanza `horas` horas de juego (T lo usa con 1). */
  avanzar(horas: number): void {
    let resto = horas;
    while (resto > 1e-9) {
      const entera = Math.floor(this.hora);
      const faltan = entera + 1 - this.hora;
      if (resto < faltan) { this.hora += resto; return; }
      resto -= faltan;
      this.hora = (entera + 1) % 24;
      for (const f of this.oyentes) f(Math.floor(this.hora));
    }
  }

  get texto(): string {
    const h = Math.floor(this.hora), m = Math.floor((this.hora - h) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
}
