/**
 * Parámetros del tráfico de la Plaza 24 de Septiembre (calles con circulación y vehículos).
 * Todo lo ajustable vive aquí: calles, cantidades, velocidades y modelos.
 */

/**
 * Calles con tráfico. `vias` son ids de OSM encadenadas (fin de una = inicio de la siguiente) en el sentido en que
 * están dibujadas, que es el sentido de circulación (oneway=yes), confirmado por Yasser:
 *  - Calle Libertad (oeste de la plaza): hacia el sur; sigue como Calle Independencia.
 *  - Calle 24 de Septiembre (este de la plaza): hacia el norte; le llega Calle René Moreno por el sur.
 */
export interface CalleTrafico { nombre: string; vias: number[]; sentido: string }

export const TRAFICO = {
  calles: [
    { nombre: 'Calle Libertad', vias: [471929578, 288266784], sentido: 'sur' },
    { nombre: 'Calle 24 de Septiembre', vias: [440377416, 23262895], sentido: 'norte' },
  ] as CalleTrafico[],

  /**
   * Calles peatonales (nunca entran vehículos): el frente de la Catedral (Calle Ayacucho, sur) y su opuesta (norte).
   * En OSM son veredas de 2 m; se dibujan como calles peatonales de `ancho` m con piso como el de la plaza.
   */
  peatonales: [
    { nombre: 'Calle Ayacucho (frente a la Catedral)', via: 302000937 },
    { nombre: 'Calle peatonal norte', via: 302000936 },
  ],
  peatonalAncho: 6,

  /** Cruces peatonales y bolardos en las esquinas donde una peatonal se encuentra con una calle con tráfico. */
  cruce: {
    /** Distancia (m) desde la esquina, a lo largo de la calle con tráfico y hacia la plaza, a la que se pinta el cruce. */
    distancia: 6.5,
    /** Mitad del largo del cruce a lo largo de la calle (m) y mitad del ancho de calzada a cruzar (m). */
    semiLargo: 1.6,
    semiCalzada: 4.0,
    /** Margen entre el borde de la calzada y el punto donde espera quien va a cruzar (m). */
    espera: 0.8,
    /** Distancia de seguridad: un peatón no cruza si hay un vehículo a menos de `base + velocidad * factor` m. */
    seguridadBase: 7,
    seguridadFactor: 3,
    /** Un vehículo se detiene esta distancia (m) antes del cruce ocupado. */
    lineaPare: 1.0,
  },
  /** Rodear a quien se queda delante: espera `espera` s y, si el otro carril está libre, lo rodea despacio. */
  rodeo: { espera: 5, velocidad: 3.5, duracion: 2.4, huecoAtras: 28, huecoAdelante: 16, margen: 0.55 },
  /** Distancia mínima (m) que un vehículo deja entre su parachoques y una persona, pase lo que pase. */
  distanciaMinima: 0.3,
  bolardos: { cantidad: 4, separacion: 1.5 },

  carril: {
    /** Carriles por calle (todos en el mismo sentido) y su separación (m). La calzada mide 8 m. */
    cantidad: 2,
    ancho: 3.1,
    /** Tramo de calle simulado, medido a lo largo de la calle desde el punto más cercano a la plaza. */
    antes: 230,
    despues: 170,
    /** Separación de muestreo (m) de la spline. */
    paso: 1,
    /** Altura de la calzada sobre la que ruedan los vehículos (m). */
    y: 0.1,
  },

  /** Cantidad de vehículos simultáneos en total (entre las dos calles). */
  autos: { min: 10, max: 20 },
  motos: { min: 4, max: 6 },
  /** Cada cuántos segundos se vuelve a sortear la cantidad objetivo dentro del rango. */
  recalcularObjetivo: { min: 10, max: 25 },
  /** Separación libre mínima en la entrada del carril para que aparezca un vehículo (m). */
  huecoAparicion: 14,

  /** Conducción (modelo IDM simplificado). Velocidades en m/s. */
  conduccion: {
    velocidadAuto: { min: 6.5, max: 10.5 },
    velocidadMoto: { min: 7.5, max: 12 },
    aceleracionAuto: 2.0,
    aceleracionMoto: 3.0,
    frenadoComodo: 2.8,
    frenadoMaximo: 7.5,
    huecoMinimo: 2.2,
    tiempoSeparacion: 1.3,
    /** Una moto se desplaza lateralmente dentro de su carril hasta ± esto (m). */
    lateralMoto: 0.55,
  },

  /** Modelos: tamaño (m) y peso relativo con el que aparece. Los colores se eligen al azar de la paleta. */
  autosModelos: [
    { id: 'sedan', largo: 4.5, ancho: 1.78, alto: 1.42, peso: 3 },
    { id: 'hatchback', largo: 3.9, ancho: 1.7, alto: 1.5, peso: 3 },
    { id: 'vagoneta', largo: 4.6, ancho: 1.85, alto: 1.7, peso: 2 },
    { id: 'pickup', largo: 5.2, ancho: 1.9, alto: 1.75, peso: 2 },
    { id: 'taxi', largo: 4.2, ancho: 1.74, alto: 1.45, peso: 2 },
  ],
  motosModelos: [
    { id: 'scooter', largo: 1.75, ancho: 0.65, alto: 1.1, peso: 1 },
    { id: 'urbana', largo: 2.0, ancho: 0.7, alto: 1.15, peso: 1 },
    { id: 'trabajo', largo: 2.1, ancho: 0.75, alto: 1.2, peso: 1 },
  ],
  coloresAuto: ['#f2f2f2', '#d9d9d9', '#2b2b30', '#a8201a', '#1f4e8c', '#6e7480', '#c9c3b2', '#2f6b4a', '#e2a62b'],
  colorTaxi: '#f4c20d',
  coloresMoto: ['#1c1c1f', '#b3201b', '#1f5fa8', '#e8e8e8', '#e38b1d', '#2f7a46'],
} as const;
