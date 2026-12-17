/** Interacciones del jugador (tecla E): bancos y café. Dinero en bolivianos (se guarda en el navegador, ver `game/guardado.ts`). */
export const INTERACCION = {
  banco: {
    /** Distancia máxima (m) al asiento o a su punto de acceso para ofrecer sentarse. */
    alcance: 1.6,
    /** Segundos en sentarse o levantarse. */
    transicion: 0.5,
  },
  cafe: {
    precio: 2,
    dineroInicial: 20,
    alcance: 2.6,
    /** Segundos que tarda el vendedor en servir. */
    atencion: 2.5,
    sorbos: 6,
    /** Segundos entre sorbos y duración de cada uno. */
    entreSorbos: 5,
    duracionSorbo: 1.6,
  },
} as const;

/** Id con el que el jugador reserva un asiento (los NPCs usan ids >= 0). */
export const ID_JUGADOR = -1;
