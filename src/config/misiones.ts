/** Encargos: un vendedor de café pide llevar un pedido a alguien sentado en un banco. */
export const MISIONES = {
  /** Distancia máxima (m) al cliente para entregar. */
  alcanceEntrega: 2.4,
  /** Distancia mínima (m) entre el vendedor y el cliente. */
  distanciaMin: 25,
  /** Segundos hasta que aparece el primer encargo y entre uno y otro. */
  primero: 5,
  pausa: 15,
} as const;
