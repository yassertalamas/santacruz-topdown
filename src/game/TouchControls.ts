import { PlayerController } from '../player/PlayerController';
import { teclasJoystick } from './joystick';

/** ¿Pantalla táctil? `?tactil=1` (o `0`) en la dirección lo fuerza, para probar desde una computadora. */
export function esTactil(): boolean {
  const forzado = new URLSearchParams(location.search).get('tactil');
  return forzado ? forzado === '1' : window.matchMedia('(pointer: coarse)').matches;
}

/**
 * Controles para celular: joystick (izquierda), botón de acción (derecha, lo que hace E), minimapa y sonido,
 * y arrastrar o pellizcar sobre el juego para girar y acercar la cámara. Todo se traduce a las mismas teclas.
 */
export class TouchControls {
  private readonly base = document.createElement('div');
  private readonly perilla = document.createElement('div');
  private readonly boton = document.createElement('button');
  private readonly puestas = new Set<string>();
  private dedoJoystick: number | null = null;
  private readonly dedos = new Map<number, { x: number; y: number }>();

  constructor(canvas: HTMLCanvasElement, private readonly player: PlayerController) {
    document.body.classList.add('tactil');
    this.base.id = 'joystick'; this.perilla.id = 'perilla'; this.base.append(this.perilla);
    this.boton.id = 'boton-accion'; this.boton.className = 'hidden';
    const extras = document.createElement('div'); extras.id = 'botones-extra';
    extras.append(this.extra('Mapa', 'KeyN'), this.extra('Sonido', 'KeyM'), this.extra('Pausa', 'KeyP'));
    document.body.append(this.base, this.boton, extras);

    this.boton.addEventListener('pointerdown', (e) => { e.preventDefault(); pulsar('KeyE'); });
    this.base.addEventListener('pointerdown', (e) => {
      if (this.dedoJoystick !== null) return;
      this.dedoJoystick = e.pointerId; this.base.setPointerCapture(e.pointerId); this.mover(e);
    });
    this.base.addEventListener('pointermove', (e) => { if (e.pointerId === this.dedoJoystick) this.mover(e); });
    for (const fin of ['pointerup', 'pointercancel'] as const) {
      this.base.addEventListener(fin, (e) => { if (e.pointerId === this.dedoJoystick) this.soltar(); });
    }
    window.addEventListener('blur', () => this.soltar());

    canvas.addEventListener('pointerdown', (e) => { this.dedos.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => this.arrastrar(e));
    for (const fin of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(fin, (e) => { this.dedos.delete(e.pointerId); });
  }

  /** Texto del botón de acción (null = no hay nada que hacer). */
  accion(texto: string | null): void {
    this.boton.classList.toggle('hidden', !texto);
    if (texto && this.boton.textContent !== texto) this.boton.textContent = texto;
  }

  private extra(texto: string, tecla: string): HTMLButtonElement {
    const b = document.createElement('button'); b.textContent = texto;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); pulsar(tecla); });
    return b;
  }

  private mover(e: PointerEvent): void {
    const r = this.base.getBoundingClientRect(), radio = r.width / 2;
    const x = (e.clientX - r.left - radio) / radio, y = (e.clientY - r.top - radio) / radio;
    const k = Math.min(1, 1 / (Math.hypot(x, y) || 1));
    this.perilla.style.transform = `translate(${x * k * radio}px, ${y * k * radio}px)`;
    this.teclas(teclasJoystick(x, y));
  }

  private soltar(): void {
    this.dedoJoystick = null;
    this.perilla.style.transform = '';
    this.teclas([]);
  }

  private teclas(ahora: string[]): void {
    for (const t of this.puestas) if (!ahora.includes(t)) { this.player.keys.delete(t); this.puestas.delete(t); }
    for (const t of ahora) { this.player.keys.add(t); this.puestas.add(t); }
  }

  /** Un dedo gira la cámara; dos acercan o alejan. */
  private arrastrar(e: PointerEvent): void {
    const antes = this.dedos.get(e.pointerId);
    if (!antes) return;
    const otro = [...this.dedos].find(([id]) => id !== e.pointerId)?.[1];
    if (otro) {
      const d0 = Math.hypot(antes.x - otro.x, antes.y - otro.y), d1 = Math.hypot(e.clientX - otro.x, e.clientY - otro.y);
      this.player.acercar((d0 - d1) * 0.03);
    } else {
      this.player.girarCamara((e.clientX - antes.x) * 2, (e.clientY - antes.y) * 2);
    }
    this.dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
}

function pulsar(code: string): void {
  window.dispatchEvent(new KeyboardEvent('keydown', { code }));
  window.dispatchEvent(new KeyboardEvent('keyup', { code }));
}
