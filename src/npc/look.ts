/**
 * Aspecto de un NPC: todo se parametriza con números y colores (sin modelos externos).
 * Los personajes son genéricos y low-poly; la ropa se inspira en los tipos de las fotos, no en personas concretas.
 */
export type Ropa = 'camiseta' | 'camisa' | 'vestido' | 'chaleco' | 'uniforme';
import { Producto } from '../config/vendedores';

export type Sombrero = 'ninguno' | 'gorra' | 'sombrero' | 'marinero' | 'kepi' | 'casco';
export type Pelo = 'corto' | 'largo' | 'calvo';

export interface NpcLook {
  /** Altura total en metros (1.5–1.9). */
  altura: number;
  /** Complexión: 0.85 delgado … 1.25 robusto (escala el ancho del cuerpo). */
  complexion: number;
  piel: string;
  pelo: Pelo;
  colorPelo: string;
  ropa: Ropa;
  mangas: 'larga' | 'corta' | 'sin';
  /** Vestido o falda (la parte de abajo es una falda y las piernas se ven). */
  falda: boolean;
  /** Pantalón corto (piernas al aire bajo la rodilla). */
  corto: boolean;
  colorTop: string;
  colorBajo: string;
  colorZapato: string;
  /** Color del chaleco (solo 'chaleco'/'uniforme' con chaleco). */
  colorChaleco: string | null;
  sombrero: Sombrero;
  colorSombrero: string;
  /** Color de la mochila, o null si no lleva. */
  mochila: string | null;
  /** Color del maletín de lustrar que lleva a los pies, o null. */
  maletin: string | null;
}

export type Rng = () => number;
export function crearRng(seed: number): Rng {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pick = <T>(rng: Rng, a: readonly T[]): T => a[Math.floor(rng() * a.length) % a.length];

export const PALETA = {
  piel: ['#f1c9a5', '#e3b48c', '#cf9770', '#b57a52', '#94603c'],
  pelo: ['#1b1511', '#2c1f18', '#4a3322', '#6b4a2b'],
  top: ['#e8e6df', '#b8353c', '#d8798f', '#2f8a5a', '#3a6ea5', '#e0b94a', '#6b6f78', '#f4f4f4', '#8a4fa0', '#e07a3a'],
  bajo: ['#2a3a5c', '#3b3b40', '#5a4636', '#6c7a8a', '#1d1d20', '#41506b'],
  zapato: ['#1d1d20', '#efe9dc', '#5a3a28', '#8a8f96'],
  mochila: ['#2f4a7a', '#1d1d20', '#a83a3a', '#3b6b45'],
};

/** Persona cualquiera de la plaza: atuendos variados (casual, camisa, vestido, gorra, mochila, anciano con sombrero). */
export function lookAleatorio(rng: Rng, opciones: { anciano?: boolean; mujer?: boolean } = {}): NpcLook {
  const mujer = opciones.mujer ?? rng() < 0.5, anciano = opciones.anciano ?? rng() < 0.12;
  const ropa: Ropa = mujer ? (rng() < 0.4 ? 'vestido' : 'camiseta') : rng() < 0.3 ? 'camisa' : 'camiseta';
  const sombrero: Sombrero = anciano ? 'sombrero' : !mujer && rng() < 0.22 ? 'gorra' : 'ninguno';
  return {
    altura: (mujer ? 1.58 : 1.7) + (rng() - 0.5) * 0.16 - (anciano ? 0.04 : 0),
    complexion: 0.9 + rng() * 0.3,
    piel: pick(rng, PALETA.piel),
    pelo: anciano && rng() < 0.4 ? 'calvo' : mujer ? (rng() < 0.7 ? 'largo' : 'corto') : 'corto',
    colorPelo: anciano ? '#b9b9b6' : pick(rng, PALETA.pelo),
    ropa,
    mangas: ropa === 'camisa' ? 'larga' : rng() < 0.2 ? 'sin' : 'corta',
    falda: ropa === 'vestido' || (mujer && rng() < 0.2),
    corto: !mujer && rng() < 0.15,
    colorTop: pick(rng, PALETA.top),
    colorBajo: pick(rng, PALETA.bajo),
    colorZapato: pick(rng, PALETA.zapato),
    colorChaleco: null,
    sombrero,
    colorSombrero: sombrero === 'sombrero' ? '#7a5a3a' : pick(rng, ['#b8353c', '#2f4a7a', '#1d1d20', '#e8e6df']),
    mochila: rng() < 0.18 ? pick(rng, PALETA.mochila) : null,
    maletin: null,
  };
}

/** Lustrabotas (fotos): camisa verde, chalequito verde oscuro, gorra oscura, pantalón oscuro, sandalias y maletín verde. */
export function lookLustrabotas(rng: Rng): NpcLook {
  return {
    altura: 1.66, complexion: 1.08, piel: pick(rng, PALETA.piel.slice(1, 4)), pelo: 'corto', colorPelo: '#2c1f18',
    ropa: 'chaleco', mangas: 'larga', falda: false, corto: false, colorTop: '#3a9a62', colorBajo: '#2d2f36', colorZapato: '#5a3a28',
    colorChaleco: '#2a6e47', sombrero: 'gorra', colorSombrero: '#4a4f57', mochila: null, maletin: '#2f7a4a',
  };
}

/** Vendedor de café (fotos): chaqueta crema, pantalón y zapatos negros, gorra de plato blanca tipo marinero. */
export function lookVendedor(rng: Rng, producto: Producto = 'café'): NpcLook {
  if (producto === 'somó') return { ...lookVendedor(rng), colorTop: '#f4f4f0', colorBajo: '#3a3a3e', sombrero: 'gorra', colorSombrero: '#e7c14a' }; // delantal claro y gorra amarilla
  if (producto === 'raspadillo') return { ...lookVendedor(rng), colorTop: '#4f8fc7', colorBajo: '#2b3a52', sombrero: 'gorra', colorSombrero: '#d6453d' };
  return {
    altura: 1.62 + rng() * 0.12, complexion: 0.95 + rng() * 0.2, piel: pick(rng, PALETA.piel.slice(1, 4)), pelo: 'calvo', colorPelo: '#b9b9b6',
    ropa: 'camisa', mangas: 'larga', falda: false, corto: false, colorTop: rng() < 0.5 ? '#f1e6c4' : '#f4e27a', colorBajo: '#1d1d20', colorZapato: '#1d1d20',
    colorChaleco: null, sombrero: 'marinero', colorSombrero: '#f4f4f0', mochila: null, maletin: null,
  };
}

/** Gendarme municipal (fotos): uniforme caqui/arena, botas negras altas y gorra de visera a juego. */
export function lookGendarme(rng: Rng): NpcLook {
  return {
    altura: 1.72 + rng() * 0.08, complexion: 1.05 + rng() * 0.1, piel: pick(rng, PALETA.piel.slice(1, 4)), pelo: 'corto', colorPelo: '#1b1511',
    ropa: 'uniforme', mangas: 'larga', falda: false, corto: false, colorTop: '#bda37e', colorBajo: '#a68d69', colorZapato: '#101012',
    colorChaleco: null, sombrero: 'kepi', colorSombrero: '#bda37e', mochila: null, maletin: null,
  };
}

/** Motociclista: casco de color, ropa variada y, en la moto de trabajo, chaleco reflectante. */
export function lookMotociclista(rng: Rng, trabajo: boolean): NpcLook {
  const base = lookAleatorio(rng, { anciano: false });
  return {
    ...base, falda: false, corto: false, mochila: trabajo && rng() < 0.5 ? pick(rng, PALETA.mochila) : null, sombrero: 'casco', mangas: 'larga',
    colorSombrero: pick(rng, ['#1c1c1f', '#b3201b', '#e8e8e8', '#1f5fa8', '#e38b1d']),
    colorBajo: pick(rng, ['#2a3a5c', '#1d1d20', '#41506b']), colorZapato: '#1d1d20',
    colorChaleco: trabajo ? pick(rng, ['#e38b1d', '#d9d92a']) : null, ropa: trabajo ? 'chaleco' : base.ropa,
  };
}
