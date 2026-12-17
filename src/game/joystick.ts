/** De la posición del joystick (en radios: 1 = borde; x derecha, y abajo) a las teclas que equivalen. */
export function teclasJoystick(x: number, y: number): string[] {
  const t: string[] = [];
  if (y < -ZONA) t.push('KeyW');
  if (y > ZONA) t.push('KeyS');
  if (x < -ZONA) t.push('KeyA');
  if (x > ZONA) t.push('KeyD');
  // estirar más allá del borde = correr (o turbo en un vehículo)
  if (t.length && Math.hypot(x, y) > CORRER) t.push('ShiftLeft');
  return t;
}
const ZONA = 0.35, CORRER = 1.35;
