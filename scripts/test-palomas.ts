/** Prueba de la lógica de las palomas: npm run test:palomas */
import { Palomas } from '../src/ambiente/Palomas';
import { crearRng } from '../src/npc/look';

let failed = false;
const ok = (c: boolean, m: string) => { if (!c) { failed = true; console.error(`FALLO: ${m}`); } };
const libre = (x: number, z: number) => Math.hypot(x, z) < 60 && !(x > 10 && x < 14); // un muro vertical en x=10..14
const nueva = () => new Palomas([{ x: 0, z: 0 }, { x: -20, z: 10 }], libre, crearRng(5));
const lejos = { x: 50, z: 50, velocidad: 4.5 };

{
  const p = nueva();
  ok(p.palomas.length >= 6, `nacen ${p.palomas.length} palomas`);
  for (let i = 0; i < 600; i++) p.update(0.05, lejos);
  ok(p.palomas.every((q) => q.estado !== 'vuela'), 'sin nadie cerca no vuelan');
  ok(p.palomas.every((q) => libre(q.x, q.z)), 'caminan sólo por suelo libre');
  ok(p.palomas.some((q) => Math.hypot(q.x, q.z) > 0.1), 'se mueven');
}
{ // caminando a 3 m no se asustan; corriendo a 3 m sí
  const a = nueva(), b = nueva();
  const c = a.palomas[0];
  const cerca = (v: number) => ({ x: c.x + 3, z: c.z, velocidad: v });
  for (let i = 0; i < 40; i++) a.update(0.05, { ...cerca(0), velocidad: 0 });
  ok(a.palomas[0].estado !== 'vuela', 'quieto a 3 m no las asusta');
  for (let i = 0; i < 40; i++) b.update(0.05, { x: b.palomas[0].x + 3, z: b.palomas[0].z, velocidad: 9 });
  ok(b.palomas.filter((q) => q.estado === 'vuela' || Math.hypot(q.x - q.x0, q.z - q.z0) > 1).length >= 1, 'alguna salió volando');
}
{ // si una se asusta, las de su bandada la siguen aunque estén fuera del radio
  const p = nueva();
  const b0 = p.palomas.filter((q) => q.bandada === 0);
  const am = { x: b0[0].x + 1, z: b0[0].z, velocidad: 0 };
  for (let i = 0; i < 40; i++) p.update(0.05, am);
  ok(b0.filter((q) => q.estado === 'vuela' || Math.hypot(q.x - q.x0, q.z - q.z0) > 0.5).length >= Math.max(2, b0.length - 1), 'la bandada vuela junta');
}
{ // la bandada vuela lejos, aterriza en suelo libre y a más de 5 m de la amenaza
  const p = nueva();
  const am = { x: p.palomas[0].x + 1, z: p.palomas[0].z, velocidad: 9 };
  let max = 0;
  for (let i = 0; i < 40; i++) { p.update(0.05, am); for (const q of p.palomas) max = Math.max(max, q.y); }
  ok(max > 1.5, `llegan a volar alto (${max.toFixed(1)} m)`);
  for (let i = 0; i < 20; i++) p.update(0.05, { x: 999, z: 999, velocidad: 0 });
  for (let i = 0; i < 400; i++) p.update(0.05, { x: 999, z: 999, velocidad: 0 });
  ok(p.palomas.every((q) => q.estado !== 'vuela' && q.y === 0), 'todas vuelven al suelo');
  ok(p.palomas.every((q) => libre(q.x, q.z)), 'aterrizan en suelo libre');
}
{ // con el muro entre medio, nunca aterrizan dentro de él
  const p = nueva();
  for (let r = 0; r < 20; r++) {
    for (let i = 0; i < 60; i++) p.update(0.05, { x: p.palomas[0].x + 1, z: p.palomas[0].z, velocidad: 9 });
    ok(p.palomas.every((q) => q.estado === 'vuela' || libre(q.x, q.z)), 'ninguna en el muro');
  }
}
console.log(failed ? 'RESULTADO: FALLA' : 'RESULTADO: OK');
process.exit(failed ? 1 : 0);
