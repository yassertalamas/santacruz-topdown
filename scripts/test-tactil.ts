/** Prueba del joystick táctil: npm run test:tactil */
import { teclasJoystick } from '../src/game/joystick';

let failed = false;
const igual = (x: number, y: number, esperado: string) => {
  const t = teclasJoystick(x, y).join(' ');
  if (t !== esperado) { failed = true; console.error(`FALLO: (${x}, ${y}) → «${t}», se esperaba «${esperado}»`); }
};
igual(0, 0, ''); igual(0.2, -0.2, '');
igual(0, -1, 'KeyW'); igual(0, 1, 'KeyS'); igual(-1, 0, 'KeyA'); igual(1, 0, 'KeyD');
igual(0.7, -0.7, 'KeyW KeyD');
igual(0, -1.6, 'KeyW ShiftLeft');

console.log(failed ? 'RESULTADO: FALLA' : 'RESULTADO: OK');
process.exit(failed ? 1 : 0);
