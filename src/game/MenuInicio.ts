import * as THREE from 'three';

/** Vista de fondo: desde la plaza hacia la fachada de la Catedral (x, z de la fachada: ver `PLAZA.vista`). */
const DESDE = new THREE.Vector3(897, 7, 1146), HACIA = new THREE.Vector3(925, 11, 1192);
/** En pantallas verticales, más adelante: desde `DESDE` hacia atrás se meten el monumento y las banderas. */
const DESDE_VERTICAL = new THREE.Vector3(901, 6, 1153);

const AYUDA = {
  teclado: ['WASD o flechas: caminar · Shift: correr', 'Ratón: girar la cámara · rueda: acercar', 'E: subir, sentarte, comprar, aceptar y entregar', 'N: minimapa · M: silencio · T: +1 hora'],
  tactil: ['Joystick: caminar (estiralo para correr)', 'Un dedo: girar la cámara · dos: acercar', 'Botón verde: subir, sentarte, comprar, aceptar y entregar', 'Arriba: mapa y sonido'],
};

/**
 * Pantalla de inicio: título y botones sobre el juego en vivo. «Continuar» todavía no hace nada.
 * Mientras está abierta, `body.menu` oculta el HUD y `Game` mueve la cámara con `encuadrar`.
 */
export class MenuInicio {
  abierto = true;
  private readonly el = document.createElement('div');
  private t = 0;

  constructor(tactil: boolean, alIniciar: () => void) {
    this.el.id = 'menu';
    this.el.innerHTML = `<h1>SANTA BLOCK<small>DE LA SIERRA</small></h1>
      <div class="botones">
        <button data-a="iniciar">Iniciar partida</button>
        <button data-a="continuar">Continuar</button>
        <button data-a="ayuda">Cómo jugar</button>
        <button data-a="creditos">Créditos</button>
      </div>
      <ul class="ayuda hidden">${AYUDA[tactil ? 'tactil' : 'teclado'].map((l) => `<li>${l}</li>`).join('')}</ul>`;
    this.el.addEventListener('click', (e) => {
      const accion = (e.target as HTMLElement).dataset.a;
      if (accion === 'iniciar') { this.cerrar(); alIniciar(); }
      else if (accion === 'ayuda') this.el.querySelector('.ayuda')!.classList.toggle('hidden');
      else if (accion === 'creditos') window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }));
    });
    document.body.classList.add('menu');
    document.body.append(this.el);
  }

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
