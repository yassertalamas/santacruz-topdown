/** Energía del camba: correr la gasta, comer y sentarse la recuperan. Escala 0–100. */
export const ENERGIA = {
  max: 100,
  /** Gasto por segundo corriendo (antes 5: ahora la mitad; subilo para que cansarse sea más rápido). */
  correr: 2.5,
  /** Recuperación por segundo sin comer: caminando, parado y sentado. */
  caminar: 0.5,
  quieto: 1.2,
  sentado: 2.5,
  /** Total que da cada comida (se reparte entre sus bocados). */
  comida: { salteña: 35, jugo: 20, café: 10, somó: 18, raspadillo: 12 },
  /** Con menos de esto no se puede correr; vuelve a poder al pasar `recupera`. */
  agotada: 0,
  recupera: 8,
} as const;
