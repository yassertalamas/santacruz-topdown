/**
 * Parámetros de la Plaza 24 de Septiembre (se irán sumando los de mobiliario y NPCs, ver ROADMAP).
 * Coordenadas en metros del mundo (x este, z sur), como el resto del juego.
 */
export const PLAZA = {
  /** Monumento a Warnes (nodo OSM 1773713892), en metros. */
  monumento: [890.6, 1135.2] as [number, number],
  /** Corredor despejado entre el monumento y la fachada de la Catedral: sin árboles para ver la fachada al acercarse. */
  vista: {
    from: [890.6, 1135.2] as [number, number], // monumento a Warnes
    to: [925.0, 1192.0] as [number, number], // centro de la fachada de la Catedral
    /** Semiancho (m) sin troncos ni copas: las copas llegan a ~6 m de radio, así que 15 deja ver la fachada de lado a lado. */
    halfWidth: 15,
    /** Atrio frente a la Catedral (rectángulo x0, z0, x1, z1) también sin árboles. */
    atrio: [896, 1168, 954, 1200] as [number, number, number, number],
  },
  mobiliario: {
    /** Bancos de hierro y madera junto a los caminos, de cara al camino (cada uno con 3 puntos de asiento). */
    bancos: { max: 30, separacion: 15, lateral: 2.5 },
    /** Asientos de lustrabotas, bajo los árboles grandes al borde de un camino. */
    lustrar: { cantidad: 4, separacionMin: 28 },
    /** Mesas de ajedrez de piedra, con dos taburetes cada una. */
    ajedrez: { cantidad: 4, separacionMin: 24, lateral: 4.6 },
    /** Radio mínimo (m) alrededor del monumento sin mobiliario: es el pavimento central. */
    radioMonumento: 20,
  },
  npc: {
    /** Velocidad al caminar (m/s). */
    velocidadCaminar: 1.2,
    /** Separación (m) a la que se apartan entre sí. */
    separacion: 0.9,
    /** Segundos casi sin avanzar antes de reintentar la ruta. */
    atascoSegundos: 2.5,
    /** Si el jugador se acerca caminando: radio (m) y fuerza con la que se apartan. */
    jugador: { radio: 2.4, empuje: 2.6 },
    /** Si el jugador pasa rápido en patineta: velocidad mínima (m/s), radio de reacción, duración (s) y fuerza del paso atrás. */
    patineta: { velocidadMin: 3, radio: 5, duracion: 0.55, empuje: 3.2 },
    patrulla: { paradaMin: 2, paradaMax: 5 },
    /** Probabilidades del comportamiento de paseante por defecto (Fase 3) y NPCs de prueba. */
    paseante: { pasear: 0.5, sentarse: 0.3, gesticular: 0.2, sentadoMin: 18, sentadoMax: 45 },
    prueba: 8,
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
