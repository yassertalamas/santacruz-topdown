/** Sonido ambiente. Todos los volúmenes van de 0 a 1 y se multiplican por `maestro`. */
export const AUDIO = {
  /** Volumen general (M silencia y vuelve a este valor). */
  maestro: 0.8,
  volumen: {
    gente: 0.22, // murmullo de la plaza (base)
    pajaros: 0.2,
    grillos: 0.14,
    motor: 0.2, // por voz (hay pocas voces a la vez)
    campanas: 0.55,
    pasos: 0.3,
    patineta: 0.3,
    conversacion: 0.28, // por grupo
  },
  motor: {
    /** Voces de motor simultáneas: se asignan a los vehículos más cercanos. */
    voces: 8,
    alcance: 60, // m: más lejos no suena
    refDistancia: 6,
    rolloff: 1.4,
    auto: { base: 34, porVelocidad: 3.2, filtro: 260, filtroVel: 40, nivel: 1 }, // Hz
    moto: { base: 62, porVelocidad: 6, filtro: 600, filtroVel: 70, nivel: 0.8 },
  },
  conversacion: { voces: 4, alcance: 35, refDistancia: 3, rolloff: 1.5 },
  campanas: {
    /** Segundos entre campanadas. */
    intervalo: 2.4,
    refDistancia: 30,
    rolloff: 0.8,
    altura: 28, // m
  },
  pajaros: { cada: [1.6, 5] as [number, number] },
  grillos: { cada: [1.2, 3.5] as [number, number] },
  pasos: { zancadaCaminar: 0.75, zancadaCorrer: 1.05, velocidadCorrer: 4 },
  /** Frecuencia de muestreo de los sonidos procedurales. */
  muestreo: 24000,
};
