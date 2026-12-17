/** Auto propio del jugador (un sedán estacionado cerca de la plaza). Unidades: m, s, rad. */
export const AUTO = {
  modelo: 'sedan',
  color: '#1f8f8a',
  largo: 4.5,
  ancho: 1.78,
  interactRadius: 3.2,
  accel: 4,
  turboAccel: 6,
  maxSpeed: 11,
  turboSpeed: 16,
  brakeDecel: 9,
  reverseAccel: 3,
  reverseSpeed: 4,
  coastDecel: 2,
  /** Distancia entre ejes y ángulo máximo de las ruedas (se cierra menos cuanto más rápido va). */
  batalla: 2.75,
  giroMax: 0.6,
  giroPorVelocidad: 0.09,
  /** Frenado ante una persona y hueco que deja. */
  frenoPersona: 6,
  holguraPersona: 0.6,
  camara: { extraDist: 4, extraPitch: -0.08, distPorVelocidad: 0.18, fovPorVelocidad: 0.5 },
} as const;
