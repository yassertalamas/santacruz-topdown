/** Cruce peatonal de una calle con tráfico. Lado A = el de la plaza, lado B = el opuesto. */
export interface Cruce {
  id: number;
  /** Índice de la calle con tráfico (TRAFICO.calles). */
  calle: number;
  nombre: string;
  /** Centro del cruce sobre el eje de la calle. */
  x: number; z: number;
  /** Sentido de circulación (unitario). */
  tx: number; tz: number;
  /** Eje transversal unitario, de A hacia B. */
  ex: number; ez: number;
  semiLargo: number;
  semiCalzada: number;
  /** Puntos donde espera quien va a cruzar: [lado A, lado B]. */
  espera: [[number, number], [number, number]];
  /** Distancia s (m) del centro del cruce en cada carril de la calle (índice = carril). */
  s: number[];
  /** Peatones que ya han decidido cruzar o están cruzando. */
  reservas: number;
  /** Hay alguien sobre la calzada del cruce (reserva o presencia: NPC o jugador). Lo calcula el tráfico cada frame. */
  ocupado: boolean;
}
