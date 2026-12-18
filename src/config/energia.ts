/** Energía del camba: correr la gasta, comer y sentarse la recuperan. Escala 0–100. */
export const ENERGIA = {
  max: 100,
  /** Gasto por segundo corriendo / caminando. */
  correr: 5,
  caminar: 0.15,
  /** Recuperación por segundo sentado. */
  sentado: 2.5,
  /** Total que da cada comida (se reparte entre sus bocados). */
  comida: { salteña: 35, jugo: 20, café: 10 },
  /** Con menos de esto no se puede correr; vuelve a poder al pasar `recupera`. */
  agotada: 0,
  recupera: 8,
} as const;
