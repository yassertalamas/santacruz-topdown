/**
 * Feria ambulante en el patio de la Manzana Uno (OSM 288266786). Coordenadas en el marco local de la manzana:
 * `a` a lo largo del lado norte, `b` hacia el sur (ver `landmarks/manzanaUno.ts`). Es el patio abierto detrás de la Catedral.
 */
export const FERIA = {
  edificio: 288266786,
  /** Filas de kioscos: b del centro de cada fila, hacia dónde mira (+1 sur, -1 norte) y las a de cada kiosco. */
  filas: [
    { b: 24, mira: 1, a: [29, 33.6, 38.2, 42.8, 47.4], tipos: ['cuadros', 'plantas', 'artesanías', 'cuadros', 'plantas'] },
    { b: 36, mira: -1, a: [29, 33.6, 38.2, 42.8, 47.4], tipos: ['plantas', 'artesanías', 'cuadros', 'artesanías', 'plantas'] },
  ],
  /** Kiosco: ancho (m, a lo largo de la fila) y fondo. Entre kioscos quedan ≥1,5 m libres para cruzar de un pasillo al otro. */
  kiosco: { ancho: 3.0, fondo: 2.2 },
  /** Pista de baile pintada en el suelo (centro y radio) al sur de los kioscos. */
  baile: { a: 38, b: 53, radio: 3.4, bailarines: 7 },
  /** Cuántas personas miran los puestos y se pasean por el pasillo. */
  curiosos: 9,
} as const;
