/** Partida guardada en el navegador: dinero, hora y energía. */
export interface Partida { dinero: number; hora: number; energia: number }

const CLAVE = 'santacruz.partida';
type Almacen = Pick<Storage, 'getItem' | 'setItem'>;

/** null si no hay partida, está dañada o el navegador no deja leerla. */
export function cargar(almacen?: Almacen): Partida | null {
  try {
    const p = JSON.parse((almacen ?? localStorage).getItem(CLAVE) ?? 'null') as Partial<Partida> | null;
    if (!p || !Number.isFinite(p.dinero) || !Number.isFinite(p.hora) || p.dinero! < 0 || p.hora! < 0 || p.hora! >= 24) return null;
    const e = p.energia;
    return { dinero: p.dinero!, hora: p.hora!, energia: typeof e === 'number' && Number.isFinite(e) ? Math.min(Math.max(e, 0), 100) : 100 };
  } catch {
    return null;
  }
}

export function guardar(p: Partida, almacen?: Almacen): void {
  try {
    (almacen ?? localStorage).setItem(CLAVE, JSON.stringify(p));
  } catch {
    // sin almacenamiento (modo privado, cuota llena): se juega sin guardar
  }
}
