import * as THREE from 'three';

/** Vista de fondo: desde la plaza hacia la fachada de la Catedral (x, z de la fachada: ver `PLAZA.vista`). */
const DESDE = new THREE.Vector3(897, 7, 1146), HACIA = new THREE.Vector3(925, 11, 1192);
/** En pantallas verticales, más adelante: desde `DESDE` hacia atrás se meten el monumento y las banderas. */
const DESDE_VERTICAL = new THREE.Vector3(901, 6, 1153);

const AYUDA = {
  teclado: ['WASD o flechas: caminar · Shift: correr', 'Ratón: girar la cámara · rueda: acercar', 'E: subir, sentarte, comprar, aceptar y entregar', 'Correr gasta energía: comé salteñas y jugos', 'N: minimapa · M: silencio · P: pausa · T: +1 hora'],
  tactil: ['Joystick: caminar (estiralo para correr)', 'Un dedo: girar la cámara · dos: acercar', 'Botón verde: subir, sentarte, comprar, aceptar y entregar', 'Arriba: mapa, sonido y pausa', 'Correr gasta energía: comé salteñas y jugos'],
};

export interface AccionesMenu {
  /** Partida nueva (borra lo guardado). */
  iniciar: () => void;
  /** Sigue con lo guardado. */
  continuar: () => void;
  /** Vuelve de la pausa. */
  reanudar: () => void;
  guardarYSalir: () => void;
}

/**
 * Pantalla de inicio y de pausa: título y botones sobre el juego en vivo.
 * Mientras está abierta, `body.menu` oculta el HUD y `Game` congela al jugador; con `titulo` además mueve la cámara con `encuadrar`.
 */
export class MenuInicio {
  abierto = true;
  /** true en la pantalla de inicio, false en la pausa. */
  titulo = true;
  private readonly el = document.createElement('div');
  private t = 0;
  private confirmando = false;

  constructor(private readonly tactil: boolean, private readonly hayPartida: () => boolean, private readonly acc: AccionesMenu) {
    this.el.id = 'menu';
    this.el.addEventListener('click', (e) => {
      const accion = (e.target as HTMLElement).dataset.a;
      if (accion === 'iniciar') {
        if (this.hayPartida() && !this.confirmando) { this.confirmando = true; this.dibujar(); return; }
        this.cerrar(); this.acc.iniciar();
      } else if (accion === 'continuar') { this.cerrar(); this.acc.continuar(); }
      else if (accion === 'reanudar') this.reanudar();
      else if (accion === 'salir') this.acc.guardarYSalir();
      else if (accion === 'ayuda') this.el.querySelector('.ayuda')!.classList.toggle('hidden');
      else if (accion === 'creditos') window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }));
    });
    this.dibujar();
    document.body.classList.add('menu');
    document.body.append(this.el);
  }

  private dibujar(): void {
    const hay = this.hayPartida();
    const botones = this.titulo
      ? [
          this.confirmando ? '<button data-a="iniciar" class="aviso">¿Borrar lo guardado? Tocá de nuevo</button>' : '<button data-a="iniciar">Iniciar partida</button>',
          `<button data-a="continuar"${hay ? '' : ' disabled'}>Continuar</button>`,
        ]
      : ['<button data-a="reanudar">Reanudar</button>', '<button data-a="salir">Guardar y salir</button>'];
    this.el.innerHTML = `<h1>${this.titulo ? 'SANTA BLOCK<small>DE LA SIERRA</small>' : 'PAUSA'}</h1>
      <div class="botones">${botones.join('')}
        <button data-a="ayuda">Cómo jugar</button>
        <button data-a="creditos">Créditos</button>
      </div>
      <ul class="ayuda hidden">${AYUDA[this.tactil ? 'tactil' : 'teclado'].map((l) => `<li>${l}</li>`).join('')}</ul>`;
  }

  /** Abre la pausa (no hace nada en la pantalla de inicio ni si ya está abierta). */
  pausar(): void {
    if (this.abierto) return;
    this.titulo = false; this.abierto = true; this.confirmando = false;
    this.dibujar();
    document.body.classList.add('menu');
    document.body.append(this.el);
  }

  reanudar(): void { if (this.abierto && !this.titulo) { this.cerrar(); this.acc.reanudar(); } }

  /** Cámara de fondo, con un vaivén lento. */
  encuadrar(dt: number, camera: THREE.PerspectiveCamera): THREE.Vector3 {
    this.t += dt;
    camera.position.copy(camera.aspect < 1 ? DESDE_VERTICAL : DESDE);
    camera.position.x += Math.sin(this.t * 0.12) * 3;
    camera.lookAt(HACIA);
    return HACIA;
  }

  private cerrar(): void {
    this.abierto = false;
    document.body.classList.remove('menu');
    this.el.remove();
  }
}
