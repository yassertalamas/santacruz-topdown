/** Palomas de la plaza: bandadas que picotean en el suelo y salen volando si te acercás. */
export const PALOMAS = {
  /** Bandadas y palomas por bandada (mín–máx). */
  bandadas: 6,
  porBandada: [3, 5] as [number, number],
  /** Dónde nacen: radio (m) alrededor del monumento, y el atrio de la Catedral. */
  radioMonumento: 38,
  /** Se asustan si te acercás a menos de base + velocidad × factor (m). Quieto: sólo si estás pegado. */
  susto: { base: 2, factor: 0.6, quieto: 1.3 },
  /** Vuelo: velocidad horizontal (m/s), altura máxima (m) y distancia a la que aterrizan (m). */
  vuelo: { velocidad: 6.5, altura: [2.5, 5] as [number, number], distancia: [9, 18] as [number, number] },
  /** Con la noche (0–1) por encima de esto se van a dormir (no se ven). */
  duermen: 0.75,
  /** En el suelo: velocidad al caminar (m/s), segundos picoteando y caminando. */
  suelo: { velocidad: 0.5, picoteo: [1.2, 3.5] as [number, number], paseo: [0.8, 2] as [number, number] },
} as const;
