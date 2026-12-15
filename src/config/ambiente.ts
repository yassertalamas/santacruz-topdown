/** Ambiente: reloj del juego, ciclo día/noche, luces nocturnas y vida según la hora. */

export interface Fotograma {
  /** Hora (0–24). */
  h: number;
  cielo: string;
  solColor: string; solInt: number;
  ambColor: string; ambInt: number;
  /** 0 = pleno día, 1 = noche cerrada: enciende luces y baja la actividad. */
  noche: number;
}

export const AMBIENTE = {
  reloj: {
    /** Segundos reales que dura un día completo de juego. */
    duracionDia: 20 * 60,
    /** Hora de juego con la que empieza (media tarde). */
    inicio: 16.5,
  },
  /** Curva del día: se interpola entre fotogramas (el último, 24 h, repite el de las 0 h). */
  ciclo: [
    { h: 0, cielo: '#0a1228', solColor: '#7f9bd6', solInt: 0.3, ambColor: '#5a6aa6', ambInt: 0.8, noche: 1 },
    { h: 5, cielo: '#101b3f', solColor: '#7f9bd6', solInt: 0.28, ambColor: '#5a6aa8', ambInt: 0.82, noche: 1 },
    { h: 6, cielo: '#c98270', solColor: '#ff9a60', solInt: 0.7, ambColor: '#d9a68f', ambInt: 1.0, noche: 0.5 },
    { h: 7, cielo: '#f0bb8c', solColor: '#ffd0a0', solInt: 1.3, ambColor: '#f3dcc4', ambInt: 1.4, noche: 0.1 },
    { h: 8.5, cielo: '#a9d3f0', solColor: '#fff1d6', solInt: 1.9, ambColor: '#ffffff', ambInt: 1.7, noche: 0 },
    { h: 17, cielo: '#a9d3f0', solColor: '#fff1d6', solInt: 1.9, ambColor: '#ffffff', ambInt: 1.7, noche: 0 },
    { h: 18, cielo: '#f4a56a', solColor: '#ffa860', solInt: 1.3, ambColor: '#ffd9b0', ambInt: 1.3, noche: 0.12 },
    { h: 19, cielo: '#a85f6e', solColor: '#ff8a55', solInt: 0.55, ambColor: '#b89aa8', ambInt: 0.95, noche: 0.6 },
    { h: 20, cielo: '#1b2250', solColor: '#7f9bd6', solInt: 0.3, ambColor: '#5a6aa6', ambInt: 0.8, noche: 1 },
    { h: 24, cielo: '#0a1228', solColor: '#7f9bd6', solInt: 0.3, ambColor: '#5a6aa6', ambInt: 0.8, noche: 1 },
  ] as Fotograma[],
  /** Fases del día: [desde, hasta) en horas. Noche = el resto. */
  fases: { amanecer: [5.5, 7.5], dia: [7.5, 17.5], atardecer: [17.5, 19.5] } as Record<string, [number, number]>,
  /** Salida y puesta del sol (rigen la dirección de la luz). */
  sol: { sale: 6.5, pone: 18.5 },
  /** Niebla (m). */
  niebla: { cerca: 220, lejos: 900, cercaNoche: 120, lejosNoche: 620 },
  farolas: {
    /** Separación (m) entre farolas a lo largo de una calle y distancia (m) al centro de la plaza hasta la que se ponen. */
    separacion: 30, alcance: 330,
    /** Distancia lateral extra (m) respecto al borde de la calzada. */
    lateral: 0.9,
    altura: 5.2,
    /** Tipos de vía que llevan farolas. */
    vias: ['residential', 'tertiary', 'secondary', 'primary', 'unclassified', 'service', 'living_street', 'trunk'],
    tamañoHalo: 5.5,
    color: '#ffdf9a',
  },
  ventanas: {
    alcance: 330,
    /** Fracción de ventanas encendidas de noche (la semilla es el id OSM del edificio). */
    probabilidad: 0.2,
    separacion: 3.2, piso: 3.1, pisosMax: 6, ancho: 1.1, alto: 1.4,
    colores: ['#ffd98a', '#ffe9b8', '#ffc872', '#fff3d6', '#cfe6ff'],
  },
  luces: {
    /** Luces reales (solo estas dos: el resto son materiales emisivos y halos). */
    catedral: { x: 926, y: 9, z: 1176, intensidad: 90, distancia: 60, color: '#ffc27a' },
    jugador: { intensidad: 12, distancia: 14, altura: 3.2, color: '#ffe2b0' },
  },
  vehiculos: { tamañoHalo: 3.2 },
  /** Vida según la hora. `nivel` va de 1 (día) a este valor de noche. */
  vida: {
    gente: { noche: 0.5 },
    /** Cafeteros y lustrabotas: se retiran a `cierran` y vuelven a `abren` (horas). */
    puestos: { cierran: 21, abren: 6.5 },
    /** Límites del tráfico de noche (de día valen los de `TRAFICO`). */
    trafico: { autos: { min: 6, max: 12 }, motos: { min: 2, max: 4 } },
    /** Pájaros, murmullo y grillos (niveles 0–1 del audio) según la noche. */
    audio: { pajarosNoche: 0.1, genteNoche: 0.5, grillosNoche: 0.7 },
  },
};
