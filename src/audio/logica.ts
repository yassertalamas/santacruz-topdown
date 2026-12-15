/** Lógica pura del audio (sin Web Audio), para poder probarla sin navegador. */

/** Número de campanadas a una hora en punto: formato de 12 h (0 y 12 → 12). */
export function campanadas(hora: number): number { return Math.floor(hora) % 12 || 12; }

export interface Candidato { id: number; d: number }

/**
 * Reparte `n` voces entre los candidatos más cercanos (a menos de `alcance`). Quien ya tenía voz y sigue entre los
 * elegidos la conserva (sin saltos de una voz a otra); el resto ocupa las voces libres. Devuelve id → voz.
 */
export function repartirVoces(candidatos: Candidato[], actuales: ReadonlyMap<number, number>, n: number, alcance: number): Map<number, number> {
  const elegidos = candidatos.filter((c) => c.d <= alcance).sort((a, b) => a.d - b.d).slice(0, n);
  const out = new Map<number, number>();
  const usadas = new Set<number>();
  for (const c of elegidos) {
    const v = actuales.get(c.id);
    if (v !== undefined && v < n && !usadas.has(v)) { out.set(c.id, v); usadas.add(v); }
  }
  let libre = 0;
  for (const c of elegidos) {
    if (out.has(c.id)) continue;
    while (usadas.has(libre)) libre++;
    out.set(c.id, libre); usadas.add(libre);
  }
  return out;
}

export interface Punto { id: number; x: number; z: number; d: number }

/** De muchos NPCs que conversan, deja uno por grupo (los que están a menos de `sep` metros de otro ya elegido se descartan). */
export function unoPorGrupo(puntos: Punto[], sep: number): Punto[] {
  const out: Punto[] = [];
  for (const p of [...puntos].sort((a, b) => a.d - b.d)) {
    if (out.every((q) => Math.hypot(q.x - p.x, q.z - p.z) >= sep)) out.push(p);
  }
  return out;
}
