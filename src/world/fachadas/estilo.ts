import { Building } from '../../map/MapData';
import { hash01 } from '../colors';
import { Alta, Baja } from './atlas';

/** Colores de muro del centro: blancos, cremas, ocres, salmón, terracota y algún pastel. */
export const MUROS = ['#f4f0e6', '#efe2c2', '#e8c98d', '#e9b39a', '#d99477', '#f3e3a6', '#cfdccb', '#c9d8e2', '#e6d3c0', '#dfa86a', '#f1d0c4', '#d8d3c6', '#b9c9a6', '#e3bcc4'];
const ADORNOS = ['#fbf7ee', '#f3ead6', '#e9ddc4', '#ffffff'];
const ZOCALOS = ['#8e5a43', '#7d7a72', '#a8694a', '#6f6a60', '#96805f', '#5f6b63'];
const TEJAS = ['#b24a2d', '#a8432a', '#c05a35', '#9c4a36', '#b86240'];
const TOLDOS = ['#c8322b', '#2e8b57', '#2b6ca3', '#d98a1f', '#7a3f8f', '#3f4a55'];

export type Tipo = 'casona' | 'galeria' | 'locales' | 'balcon' | 'moderno';

export interface Estilo {
  tipo: Tipo;
  muro: string; adorno: string; zocalo: string; teja: string; toldo: string;
  /** techo de teja con alero (si no, azotea con cornisa y parapeto) */
  conTeja: boolean;
  ventana: Alta; puerta: Baja;
  /** ancho objetivo (m) de cada vano */
  modulo: number;
}

const azar = (id: number, k: number) => hash01((id % 100000007) * 31 + k * 7919);
const pick = <T>(l: readonly T[], id: number, k: number): T => l[Math.floor(azar(id, k) * l.length)];

export function estiloDe(b: Building, altura: number, muro: string): Estilo {
  const id = b.id, r = azar(id, 1);
  const tipo: Tipo = altura >= 12 ? 'moderno'
    : altura < 5.5 ? (r < 0.4 ? 'casona' : r < 0.65 ? 'galeria' : 'locales')
      : r < 0.25 ? 'casona' : r < 0.55 ? 'galeria' : r < 0.78 ? 'locales' : 'balcon';
  return {
    tipo, muro,
    adorno: pick(ADORNOS, id, 2), zocalo: pick(ZOCALOS, id, 3), teja: pick(TEJAS, id, 4), toldo: pick(TOLDOS, id, 5),
    conTeja: tipo !== 'moderno' && azar(id, 6) < (tipo === 'locales' ? 0.4 : 0.85),
    ventana: tipo === 'moderno' ? 'moderna' : tipo === 'balcon' ? pick(['balcon', 'balconArco'] as const, id, 7) : pick(['rect', 'postigoVerde', 'postigoCafe', 'arco', 'reja'] as const, id, 7),
    puerta: pick(['puertaMadera', 'puertaArco', 'puertaVerde'] as const, id, 8),
    modulo: 2.5 + azar(id, 9) * 1.1,
  };
}

/** Color de muro de cada edificio, distinto del de sus vecinos (cajas a menos de `cerca` m). Determinista. */
export function colorearSinRepetir(edificios: Building[], cerca = 3): Map<number, string> {
  const C = 32, celdas = new Map<string, Building[]>(), out = new Map<number, string>();
  const claves = (b: Building, m: number): string[] => {
    const l: string[] = [];
    for (let x = Math.floor((b.minX - m) / C); x <= Math.floor((b.maxX + m) / C); x++)
      for (let z = Math.floor((b.minY - m) / C); z <= Math.floor((b.maxY + m) / C); z++) l.push(`${x}_${z}`);
    return l;
  };
  for (const b of [...edificios].sort((a, c) => a.id - c.id)) {
    const usados = new Set<string>();
    for (const k of claves(b, cerca)) for (const o of celdas.get(k) ?? []) {
      if (o.minX - cerca <= b.maxX && o.maxX + cerca >= b.minX && o.minY - cerca <= b.maxY && o.maxY + cerca >= b.minY) usados.add(out.get(o.id)!);
    }
    const desde = Math.floor(azar(b.id, 0) * MUROS.length);
    let color = MUROS[desde];
    for (let i = 0; i < MUROS.length; i++) { const c = MUROS[(desde + i) % MUROS.length]; if (!usados.has(c)) { color = c; break; } }
    out.set(b.id, color);
    for (const k of claves(b, 0)) (celdas.get(k) ?? celdas.set(k, []).get(k)!).push(b);
  }
  return out;
}
