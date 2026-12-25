import { INTERACCION } from './interaccion';

/** Lo que venden los vendedores ambulantes con carrito. Todos usan la misma mecánica de compra (tecla E). */
export type Producto = 'café' | 'somó' | 'raspadillo';

export const PRODUCTOS = {
  café: { precio: INTERACCION.cafe.precio, sorbos: INTERACCION.cafe.sorbos, comprar: 'Comprar café' },
  somó: { precio: 3, sorbos: 5, comprar: 'Comprar somó' },
  raspadillo: { precio: 3, sorbos: 4, comprar: 'Comprar raspadillo' },
} as const;
