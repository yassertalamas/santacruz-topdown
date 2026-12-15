import { Carril } from './Carril';

export type TipoVehiculo = 'auto' | 'moto';
export type EstadoVehiculo = 'avanzando' | 'frenando' | 'esperando';

/** Un vehículo del tráfico: se mueve a lo largo de un carril (s = distancia recorrida) con velocidad v. */
export class Vehiculo {
  activo = true;
  /** Distancia recorrida en su carril y velocidad (m, m/s). */
  s = 0;
  v = 0;
  /** Velocidad deseada y aceleración actual. */
  v0 = 8;
  acc = 0;
  /** Desplazamiento lateral dentro del carril (m). */
  lateral = 0;
  estado: EstadoVehiculo = 'avanzando';
  luzFreno = false;
  /** Giro acumulado de las ruedas (rad). */
  rueda = 0;
  /** Pose en el mundo (se actualiza cada frame). */
  x = 0; z = 0; yaw = 0;
  /** Motivo por el que frena (para depuración). */
  motivo = '';
  /** Ordenes externas de los pasos siguientes (peatones, jugador…): distancia libre por delante (m) o Infinity. */
  libreDelante = Infinity;

  constructor(
    readonly id: number,
    readonly tipo: TipoVehiculo,
    readonly modelo: number,
    readonly modeloId: string,
    readonly color: string,
    public carril: Carril,
    readonly largo: number,
    readonly ancho: number,
    readonly alto: number,
    readonly aceleracionMax: number,
  ) {}
}
