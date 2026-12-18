import { ENERGIA as E } from '../config/energia';

/** Barra de energía: gasta al correr; se recupera sola (más rápido quieto o sentado) y comiendo. Sin energía no se corre. */
export class Energia {
  valor: number = E.max;
  /** Agotada: no deja correr hasta recuperar `E.recupera`. */
  cansado = false;

  get puedeCorrer(): boolean { return !this.cansado; }

  update(dt: number, estado: { corriendo: boolean; caminando: boolean; sentado: boolean }): void {
    if (estado.sentado) this.valor += E.sentado * dt;
    else if (estado.corriendo) this.valor -= E.correr * dt;
    else this.valor += (estado.caminando ? E.caminar : E.quieto) * dt;
    this.valor = Math.min(E.max, Math.max(0, this.valor));
    if (this.valor <= E.agotada) this.cansado = true;
    else if (this.valor >= E.recupera) this.cansado = false;
  }

  /** Un bocado o sorbo: `bocados` es el total de la comida. */
  comer(tipo: keyof typeof E.comida, bocados: number): void {
    this.valor = Math.min(E.max, this.valor + E.comida[tipo] / bocados);
    if (this.valor >= E.recupera) this.cansado = false;
  }

  reiniciar(valor: number = E.max): void { this.valor = valor; this.cansado = valor < E.recupera && valor <= E.agotada; }
}
