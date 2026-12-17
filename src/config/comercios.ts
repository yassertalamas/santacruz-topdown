/** Puestos de comida en la esquina del Banco de la Nación Argentina (Junín 22, frente a la plaza). */
export const COMERCIOS = {
  /** OSM way del edificio de la esquina noroeste de la plaza (Junín y Libertad). */
  edificio: 408580094,
  /** Distancia máxima (m) al mostrador para comprar. */
  alcance: 1.7,
  puestos: [
    { tipo: 'salteña', letrero: 'SALTEÑAS', comprar: 'Comprar salteña', precio: 6, bocados: 4, toldo: '#c8322b' },
    { tipo: 'jugo', letrero: 'JUGOS · SOMÓ', comprar: 'Comprar jugo', precio: 4, bocados: 6, toldo: '#2e8b57' },
  ],
} as const;

export type Comida = (typeof COMERCIOS.puestos)[number]['tipo'];
