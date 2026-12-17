/** Interacciones del jugador (tecla E): bancos y café. */
export const INTERACCION = {
  banco: {
    /** Distancia máxima (m) al asiento o a su punto de acceso para ofrecer sentarse. */
    alcance: 1.6,
    /** Segundos en sentarse o levantarse. */
    transicion: 0.5,
  },
} as const;

/** Id con el que el jugador reserva un asiento (los NPCs usan ids >= 0). */
export const ID_JUGADOR = -1;
