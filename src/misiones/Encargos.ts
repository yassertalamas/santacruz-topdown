import { MISIONES as C } from '../config/misiones';
import { Npc } from '../npc/Npc';
import { Rng } from '../npc/look';

export type EstadoEncargo = 'espera' | 'oferta' | 'llevando';

/**
 * Un encargo a la vez: un vendedor lo ofrece y, al aceptarlo, hay que llevar el café a un paseante sentado en un banco,
 * que se queda esperando en su asiento hasta recibirlo. Las teclas las gestiona `Interacciones`.
 */
export class Encargos {
  estado: EstadoEncargo = 'espera';
  vendedor: Npc | null = null;
  cliente: Npc | null = null;
  entregados = 0;
  private t: number = C.primero;
  /** Segundos que le quedan al café de estar caliente y cuántos tenía al salir. */
  caliente = 0;
  private calienteTotal = 1;

  constructor(private readonly npcs: () => readonly Npc[], private readonly rng: Rng = Math.random) {}

  update(dt: number): void {
    if (this.estado === 'espera') {
      this.t -= dt;
      if (this.t <= 0) this.ofrecer();
    } else if (this.estado === 'oferta') {
      if (!disponible(this.vendedor!) || this.candidatos(this.vendedor!).length === 0) this.reiniciar(1);
    } else if ((this.caliente = Math.max(0, this.caliente - dt), !this.cliente!.activo || this.cliente!.estado !== 'sentado')) {
      this.reiniciar(C.pausa); // el cliente ya no está: se pierde el encargo
    }
  }

  /** El jugador acepta el encargo del vendedor que lo ofrece. */
  aceptar(): boolean {
    if (this.estado !== 'oferta') return false;
    const c = this.candidatos(this.vendedor!);
    if (c.length === 0) return false;
    this.cliente = c[Math.floor(this.rng() * c.length) % c.length];
    this.cliente.esperarPedido();
    const d = Math.hypot(this.cliente.x - this.vendedor!.x, this.cliente.z - this.vendedor!.z);
    this.caliente = this.calienteTotal = C.calor.margen + d / C.calor.velocidad;
    this.estado = 'llevando';
    return true;
  }

  /** Propina que se cobraría entregando ahora. */
  get propina(): number { return Math.ceil(C.propinaMax * (this.caliente / this.calienteTotal)); }

  /** El jugador entrega el pedido al cliente. Devuelve lo cobrado en Bs (0 si no llevaba nada). */
  entregar(): number {
    if (this.estado !== 'llevando') return 0;
    const cobro = C.pago + this.propina;
    this.cliente!.recibirPedido();
    this.entregados++;
    this.reiniciar(C.pausa);
    return cobro;
  }

  private ofrecer(): void {
    const v = this.npcs().filter((n) => n.tipo === 'vendedor' && disponible(n) && this.candidatos(n).length > 0);
    if (v.length === 0) { this.t = 2; return; }
    this.vendedor = v[Math.floor(this.rng() * v.length) % v.length];
    this.estado = 'oferta';
  }

  private candidatos(v: Npc): Npc[] {
    return this.npcs().filter((n) => n.activo && !n.irse && n.tipo === 'paseante' && n.estado === 'sentado' && n.seat?.kind === 'banco'
      && !n.taza && Math.hypot(n.x - v.x, n.z - v.z) >= C.distanciaMin);
  }

  /** Adónde hay que ir: el vendedor que ofrece (`oferta`) o el cliente que espera. */
  get objetivo(): { x: number; z: number; entrega: boolean } | null {
    const n = this.estado === 'oferta' ? this.vendedor : this.cliente;
    return n ? { x: n.x, z: n.z, entrega: this.estado === 'llevando' } : null;
  }

  /** Línea del HUD con lo que hay que hacer (vacía sin encargo). */
  texto(x: number, z: number): string {
    const o = this.objetivo;
    if (!o) return '';
    const d = Math.round(Math.hypot(o.x - x, o.z - z));
    return o.entrega ? `Llevá el café al cliente · ${d} m · ${this.caliente > 0 ? `propina Bs ${this.propina} (${Math.ceil(this.caliente)} s)` : 'se enfrió, sin propina'}` : `Un cafetero tiene un encargo · ${d} m`;
  }

  private reiniciar(espera: number): void {
    this.estado = 'espera'; this.t = espera; this.vendedor = null; this.cliente = null;
  }

  debugText(): string {
    return `encargo: ${this.estado}${this.vendedor && this.estado === 'oferta' ? ` (vendedor #${this.vendedor.id})` : ''}${this.cliente ? ` (cliente #${this.cliente.id})` : ''} · entregados ${this.entregados}`;
  }
}

function disponible(v: Npc): boolean {
  return v.activo && !v.irse && !v.cliente && v.estado !== 'cruzar' && v.estado !== 'esperarCruce';
}
