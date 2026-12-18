import { DIALOGOS as D } from '../config/dialogos';
import { TipoNpc } from '../npc/Npc';

export interface ContextoDialogo {
  tipo: TipoNpc;
  /** Hora del juego (0–24). */
  hora: number;
  energia: number;
  llevandoPedido: boolean;
  /** 'venta': el vendedor atiende una compra o un encargo. */
  tema?: 'venta';
}

export const franja = (hora: number): 'mañana' | 'tarde' | 'noche' => (hora >= 5 && hora < 12 ? 'mañana' : hora >= 12 && hora < 19 ? 'tarde' : 'noche');

function de(lista: readonly string[], azar: () => number, ultima?: string): string {
  const posibles = lista.length > 1 ? lista.filter((f) => f !== ultima) : lista;
  return posibles[Math.min(posibles.length - 1, Math.floor(azar() * posibles.length))];
}

/** Elige qué dice alguien: sin repetir la frase anterior; prioriza la situación del jugador (cansado, con un pedido) y la hora. */
export function elegirFrase(c: ContextoDialogo, azar: () => number, ultima?: string): string {
  if (c.tema === 'venta' && c.tipo === 'vendedor') return de(D.venta, azar, ultima);
  const r = azar();
  if (c.llevandoPedido && r < 0.5) return de(D.pedido, azar, ultima);
  if (c.energia < D.energiaBaja && r < 0.6) return de(D.cansado, azar, ultima);
  if (r < 0.35) return de(D.saludo[franja(c.hora)], azar, ultima);
  return de(D[c.tipo], azar, ultima);
}
