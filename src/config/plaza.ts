/**
 * Parámetros de la Plaza 24 de Septiembre (se irán sumando los de mobiliario y NPCs, ver ROADMAP).
 * Coordenadas en metros del mundo (x este, z sur), como el resto del juego.
 */
export const PLAZA = {
  /** Corredor despejado entre el monumento y la fachada de la Catedral: sin árboles para ver la fachada al acercarse. */
  vista: {
    from: [890.6, 1135.2] as [number, number], // monumento a Warnes
    to: [925.0, 1192.0] as [number, number], // centro de la fachada de la Catedral
    /** Semiancho (m) sin troncos ni copas: las copas llegan a ~6 m de radio, así que 15 deja ver la fachada de lado a lado. */
    halfWidth: 15,
    /** Atrio frente a la Catedral (rectángulo x0, z0, x1, z1) también sin árboles. */
    atrio: [896, 1168, 954, 1200] as [number, number, number, number],
  },
};

function distSeg(x: number, z: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
  return Math.hypot(ax + t * dx - x, az + t * dz - z);
}

/** ¿(x,z) cae en la zona que debe quedar libre de árboles para ver la Catedral? `margin` agranda la zona (p. ej. radio de copa). */
export function enZonaVistaCatedral(x: number, z: number, margin = 0): boolean {
  const v = PLAZA.vista, [x0, z0, x1, z1] = v.atrio;
  if (x > x0 - margin && x < x1 + margin && z > z0 - margin && z < z1 + margin) return true;
  return distSeg(x, z, v.from[0], v.from[1], v.to[0], v.to[1]) < v.halfWidth + margin;
}
