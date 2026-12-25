/**
 * Parámetros del monopatín eléctrico (antes patineta; el nombre de la config se conserva). Unidades: metros, segundos, radianes; velocidades en m/s
 * (1 m/s = 3.6 km/h). Para referencia: a pie el camba camina a 4.5 m/s y corre a 9 m/s (32 km/h).
 */
export const PATINETA = {
  // ── interacción ──
  interactRadius: 2.0, // distancia (m) para poder subir
  /** Bajar con más velocidad que esto: primero frena sola. */
  dismountSafeSpeed: 2.5,
  autoBrakeDecel: 18,
  autoBrakeMaxTime: 1.5,

  // ── conducción ──
  maxSpeed: 11, // ≈ 40 km/h
  turboSpeed: 15, // ≈ 54 km/h
  reverseSpeed: 2.2,
  limpSpeed: 2.5, // con la batería en 0 %
  accel: 5.5,
  turboAccel: 8,
  reverseAccel: 2.5,
  coastDecel: 1.6, // frenado gradual al soltar W
  overSpeedDecel: 4, // al soltar turbo estando por encima de la velocidad normal
  brakeDecel: 13, // S con la patineta avanzando
  turnRadiusMin: 2.6, // radio de giro (m) a velocidad ~0
  turnRadiusPerSpeed: 0.55, // + metros de radio por cada m/s: a más velocidad, giro más abierto
  minTurnSpeed: 1.5, // velocidad efectiva mínima para girar (permite maniobrar casi parado)
  leanMax: 0.38, // inclinación máxima de la tabla (rad)
  leanFullSpeed: 8, // velocidad a la que la inclinación llega al máximo
  leanResponse: 9,

  // ── colisiones ──
  radius: 0.5, // círculo de colisión de la patineta
  /** Velocidad contra la pared (componente normal) a partir de la cual el camba se cae. */
  crashNormalSpeed: 6.5,
  bounceRestitution: 0.35,
  bounceKeep: 0.7, // fracción de velocidad que se conserva en un choque suave
  bounceCooldown: 0.2,
  /** Bordillo (calzada ↔ acera/plaza): componente normal máxima para poder subir/bajar. */
  curbMaxNormalSpeed: 3.0,
  curbSpeedLoss: 0.88,
  curbHop: 1.7, // impulso vertical (m/s) del saltito al cruzar

  // ── caída ──
  fallSlideFactor: 0.6, // fracción de la velocidad con la que sale deslizando el camba
  fallSlideFriction: 7,
  fallTime: 0.35,
  lyingTime: 1.4,
  riseTime: 0.35,

  // ── batería (porcentaje) ──
  battery: {
    start: 100,
    drainThrottle: 0.9, // %/s con W
    drainTurbo: 2.5, // %/s con W + Shift
    drainIdle: 0.03, // %/s rodando sin acelerar
    rechargeOnFoot: 1.0, // %/s con el camba a pie
  },

  // ── cámara montado ──
  camera: {
    extraDist: 2.5,
    distPerSpeed: 0.28, // m extra por m/s
    extraPitchPerSpeed: 0.012,
    fovPerSpeed: 1.1, // grados extra por m/s
    followYawRate: 1.6, // seguimiento automático del rumbo (1/s)
    followMinSpeed: 2,
    response: 4, // suavizado de la transición (1/s)
  },

  // ── modelo ──
  deckLength: 1.2, // largo total del monopatín (de eje a eje de las ruedas + guardabarros)
  deckWidth: 0.2,
  wheelRadius: 0.1,
} as const;
