import { DIALOGOS as D } from '../config/dialogos';
import { TipoNpc } from '../npc/Npc';
import { Producto } from '../config/vendedores';

export interface ContextoDialogo {
  tipo: TipoNpc;
  /** Si es un vendedor: lo que vende (café por omisión). */
  producto?: Producto;
  /** Hora del juego (0–24). */
  hora: number;
  energia: number;
  /** 'venta': el vendedor atiende una compra. */
  tema?: 'venta';
}

export const franja = (hora: number): 'mañana' | 'tarde' | 'noche' => (hora >= 5 && hora < 12 ? 'mañana' : hora >= 12 && hora < 19 ? 'tarde' : 'noche');

function de(lista: readonly string[], azar: () => number, ultima?: string): string {
  const posibles = lista.length > 1 ? lista.filter((f) => f !== ultima) : lista;
  return posibles[Math.min(posibles.length - 1, Math.floor(azar() * posibles.length))];
}

/** Elige qué dice alguien: sin repetir la frase anterior; prioriza la situación del jugador (cansado) y la hora. */
export function elegirFrase(c: ContextoDialogo, azar: () => number, ultima?: string): string {
  if (c.tema === 'venta' && c.tipo === 'vendedor') return de(c.producto && c.producto !== 'café' ? D.ventaFria : D.venta, azar, ultima);
  const r = azar();
  if (c.energia < D.energiaBaja && r < 0.6) return de(D.cansado, azar, ultima);
  if (r < 0.35) return de(D.saludo[franja(c.hora)], azar, ultima);
  if (c.tipo === 'vendedor' && c.producto === 'somó') return de(D.vendedorSomo, azar, ultima);
  if (c.tipo === 'vendedor' && c.producto === 'raspadillo') return de(D.vendedorRaspadillo, azar, ultima);
  return de(D[c.tipo], azar, ultima);
}
