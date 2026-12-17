/** Encargos: un vendedor de café pide llevar un pedido a alguien sentado en un banco. */
export const MISIONES = {
  /** Distancia máxima (m) al cliente para entregar. */
  alcanceEntrega: 2.4,
  /** Distancia mínima (m) entre el vendedor y el cliente. */
  distanciaMin: 25,
  /** Segundos hasta que aparece el primer encargo y entre uno y otro. */
  primero: 5,
  pausa: 15,
  /** Pago fijo (Bs) y propina máxima si el café llega caliente. */
  pago: 3,
  propinaMax: 3,
  /** El café se enfría en `margen` segundos más la distancia a `velocidad` m/s (a pie se camina a 4,5 m/s). */
  calor: { margen: 8, velocidad: 2.5 },
} as const;
