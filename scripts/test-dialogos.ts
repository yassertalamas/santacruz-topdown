/** Prueba de las frases de la gente: npm run test:dialogos */
import { DIALOGOS as D } from '../src/config/dialogos';
import { elegirFrase, franja } from '../src/interaccion/dialogo';

let failed = false;
const ok = (c: boolean, m: string) => { if (!c) { failed = true; console.error(`FALLO: ${m}`); } };
const todas = new Set<string>([...D.cansado, ...D.pedido, ...D.paseante, ...D.vendedor, ...D.venta, ...D.lustrabotas, ...D.gendarme, ...D.saludo.mañana, ...D.saludo.tarde, ...D.saludo.noche]);
for (const f of todas) ok(f.length > 0 && f.length <= 80, `frase larga o vacía: «${f}»`);
ok(franja(6) === 'mañana' && franja(12) === 'tarde' && franja(18.9) === 'tarde' && franja(19) === 'noche' && franja(2) === 'noche', 'franjas horarias');

let s = 1; const azar = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const base = { hora: 10, energia: 100, llevandoPedido: false } as const;
for (const tipo of ['paseante', 'vendedor', 'lustrabotas', 'gendarme'] as const) {
  let ultima = '';
  const vistas = new Set<string>();
  for (let i = 0; i < 200; i++) { const f = elegirFrase({ ...base, tipo }, azar, ultima); ok(todas.has(f), `${tipo}: frase desconocida «${f}»`); ok(f !== ultima, `${tipo}: repite «${f}»`); ultima = f; vistas.add(f); }
  ok(vistas.size >= 5, `${tipo}: poca variedad (${vistas.size})`);
}
for (let i = 0; i < 20; i++) ok((D.venta as readonly string[]).includes(elegirFrase({ ...base, tipo: 'vendedor', tema: 'venta' }, azar)), 'el vendedor atiende con frase de venta');
let cansado = 0, pedido = 0;
for (let i = 0; i < 300; i++) {
  if ((D.cansado as readonly string[]).includes(elegirFrase({ ...base, energia: 5, tipo: 'paseante' }, azar))) cansado++;
  if ((D.pedido as readonly string[]).includes(elegirFrase({ ...base, llevandoPedido: true, tipo: 'paseante' }, azar))) pedido++;
}
ok(cansado > 100, `con poca energía comentan el cansancio (${cansado}/300)`);
ok(pedido > 80, `con un pedido lo comentan (${pedido}/300)`);

console.log(failed ? 'RESULTADO: FALLA' : 'RESULTADO: OK');
process.exit(failed ? 1 : 0);
