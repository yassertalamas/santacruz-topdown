/**
 * Datos compartidos de la Plaza 24 de Septiembre: lo que `createPlaza` coloca (árboles, caminos) y los puntos de asiento
 * del mobiliario. Los usan el mobiliario (Fase 2) y los NPCs (Fase 3+).
 */
export interface PlazaTree { x: number; z: number; kind: 'shade' | 'jacaranda' | 'palm'; r: number }
export interface PlazaLayout {
  trees: PlazaTree[];
  /** Tramos de camino dentro de la plaza: [ax, az, bx, bz]. */
  segs: number[][];
  inPlaza(x: number, z: number): boolean;
}

let layout: PlazaLayout | null = null;
export function setPlazaLayout(l: PlazaLayout): void { layout = l; }
export function getPlazaLayout(): PlazaLayout {
  if (!layout) throw new Error('[plaza] el layout se pide antes de construir la plaza');
  return layout;
}

export type SeatKind = 'banco' | 'lustrar' | 'lustrador' | 'ajedrez';
/** Punto de asiento. `yaw`: hacia dónde mira quien se sienta; su dirección en el plano es (sin yaw, cos yaw) en (x, z). */
export interface Seat {
  id: number;
  kind: SeatKind;
  x: number;
  z: number;
  yaw: number;
  /** Altura (m) de la superficie del asiento sobre el suelo. */
  y: number;
  /** Punto libre desde el que se accede al asiento (hay que llegar caminando hasta aquí). */
  acceso: [number, number];
  /** Mueble al que pertenece (índice dentro de su tipo): banco, silla de lustrar o mesa. */
  furniture: number;
  /** Id del NPC que lo ocupa o lo tiene reservado; null = libre. Un asiento solo lo ocupa un NPC. */
  ocupadoPor: number | null;
}

/** Calles peatonales (eje y ancho) que rodean la plaza: los NPCs las usan como parte de la plaza. */
export interface Peatonal { nombre: string; pts: [number, number][]; ancho: number }
const peatonales: Peatonal[] = [];
export function registrarPeatonales(l: Peatonal[]): void { peatonales.length = 0; peatonales.push(...l); }
export function getPeatonales(): readonly Peatonal[] { return peatonales; }
