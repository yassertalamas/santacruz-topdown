import { VehicleHud as HudData } from './Rideable';

/**
 * HUD de vehículos (DOM): panel lateral con las teclas de subir/bajar (la de subir se muestra solo
 * cuando hay un vehículo cerca; la de bajar, solo montado) + velocímetro y batería al conducir.
 */
export class VehicleHudView {
  private readonly keys = document.createElement('div');
  private readonly mountRow = document.createElement('div');
  private readonly dismountRow = document.createElement('div');
  private readonly ride = document.createElement('div');
  private readonly speed = document.createElement('div');
  private readonly batFill = document.createElement('div');
  private readonly batText = document.createElement('div');
  private readonly msg = document.createElement('div');

  constructor() {
    this.keys.id = 'veh-keys';
    this.mountRow.className = this.dismountRow.className = 'krow';
    this.keys.append(this.mountRow, this.dismountRow);
    this.ride.id = 'ride-hud';
    this.ride.className = 'hidden';
    const bat = document.createElement('div'); bat.className = 'bat';
    bat.append(this.batFill);
    this.speed.className = 'spd';
    this.batText.className = 'battxt';
    this.ride.append(this.speed, bat, this.batText);
    this.msg.id = 'veh-msg';
    this.msg.className = 'hidden';
    document.body.append(this.keys, this.ride, this.msg);
  }

  setLabels(mount: string, dismount: string): void {
    this.mountRow.innerHTML = `<kbd>E</kbd> ${mount}`;
    this.dismountRow.innerHTML = `<kbd>E</kbd> ${dismount}`;
  }

  /** @param mountActive hay un vehículo al alcance y voy a pie; @param dismountActive voy montado */
  setActive(mountActive: boolean, dismountActive: boolean): void {
    // cada botón aparece solo cuando sirve: «subir» únicamente cerca de un vehículo, «bajar» únicamente montado
    this.mountRow.classList.toggle('hidden', !mountActive);
    this.dismountRow.classList.toggle('hidden', !dismountActive);
    this.mountRow.classList.add('active'); this.dismountRow.classList.add('active');
  }

  show(on: boolean, d?: HudData): void {
    this.ride.classList.toggle('hidden', !on);
    if (!on || !d) return;
    this.speed.innerHTML = `${d.speedKmh.toFixed(0)}<small> km/h</small>`;
    const conBateria = d.battery !== undefined;
    this.batFill.parentElement!.classList.toggle('hidden', !conBateria);
    this.batText.classList.toggle('hidden', !conBateria);
    if (d.battery === undefined) return;
    this.batFill.style.width = `${d.battery}%`;
    this.batFill.className = d.battery < 15 ? 'low' : '';
    this.batText.textContent = `Batería ${d.battery.toFixed(0)} %`;
  }

  message(text: string | null): void {
    this.msg.classList.toggle('hidden', !text);
    if (text) this.msg.textContent = text;
  }
}
