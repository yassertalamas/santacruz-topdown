/** Sonido ambiente. Todos los volúmenes van de 0 a 1 y se multiplican por `maestro`. */
export const AUDIO = {
  /** Volumen general (M silencia y vuelve a este valor). */
  maestro: 0.5,
  volumen: {
    gente: 0.10, // murmullo de la plaza (base)
    pajaros: 0.07,
    grillos: 0.06,
    motor: 0.07, // por voz (hay pocas voces a la vez)
    campanas: 0.4,
    pasos: 0.16,
    patineta: 0.14,
    conversacion: 0.10, // por grupo
  },
  motor: {
    /** Voces de motor simultáneas: se asignan a los vehículos más cercanos. */
    voces: 8,
    alcance: 60, // m: más lejos no suena
    refDistancia: 6,
    rolloff: 1.4,
    auto: { base: 34, porVelocidad: 3.2, filtro: 170, filtroVel: 22, nivel: 1 }, // Hz
    moto: { base: 62, porVelocidad: 6, filtro: 330, filtroVel: 35, nivel: 0.8 },
  },
  conversacion: { voces: 4, alcance: 35, refDistancia: 3, rolloff: 1.5 },
  campanas: {
    /** Segundos entre campanadas. */
    intervalo: 2.4,
    refDistancia: 30,
    rolloff: 0.8,
    altura: 28, // m
  },
  pajaros: { cada: [5, 12] as [number, number] },
  grillos: { cada: [3, 7] as [number, number] },
  pasos: { zancadaCaminar: 0.75, zancadaCorrer: 1.05, velocidadCorrer: 4 },
  /**
   * Murmullo de gente y conversaciones: solo suenan si hay grabaciones propias en `sounds/` (murmullo, conversacion).
   * El ruido filtrado suena a estática de tele, así que no hay versión procedural salvo que se active aquí.
   */
  murmulloProcedural: false,
  /** Frecuencia de muestreo de los sonidos procedurales. */
  muestreo: 24000,
};
