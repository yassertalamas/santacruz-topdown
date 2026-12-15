/**
 * Prueba headless del sonido: npm run test:audio
 *  1. Campanadas en formato de 12 h (0 y 12 → 12).
 *  2. Reparto de voces: solo las más cercanas, sin pasarse del límite, y quien ya tenía voz la conserva.
 *  3. Un grupo de NPCs que conversan cuenta como una sola fuente.
 *  4. Reloj: un día completo = 24 horas en punto; T (+1 h) también avisa; la duración configurada se respeta.
 *  5. Sonidos procedurales: finitos, sin saturar, loops sin salto en la unión y duraciones razonables.
 */
import { Reloj } from '../src/ambiente/Reloj';
import { campanadas, repartirVoces, unoPorGrupo } from '../src/audio/logica';
import * as S from '../src/audio/sintesis';

let failed = false;
const fail = (m: string) => { failed = true; console.error('FALLO:', m); };

// 1
const esperado = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
for (let h = 0; h < 24; h++) if (campanadas(h) !== esperado[h]) fail(`campanadas(${h}) = ${campanadas(h)}, esperaba ${esperado[h]}`);

// 2
{
  const cand = Array.from({ length: 30 }, (_, i) => ({ id: i, d: 5 + i * 3 }));
  const a = repartirVoces(cand, new Map(), 8, 60);
  if (a.size !== 8) fail(`debían sonar 8 voces y suenan ${a.size}`);
  for (const id of a.keys()) if (id >= 8) fail(`suena el vehículo ${id}, que no es de los 8 más cercanos`);
  if (new Set(a.values()).size !== a.size) fail('dos vehículos comparten voz');
  // el 0 se aleja y entra el 8: los demás conservan su voz
  const cand2 = cand.map((c) => (c.id === 0 ? { ...c, d: 200 } : c));
  const b = repartirVoces(cand2, a, 8, 60);
  for (const [id, v] of a) if (id !== 0 && b.get(id) !== v) fail(`el vehículo ${id} cambió de voz (${v} → ${b.get(id)})`);
  if (b.has(0)) fail('un vehículo fuera de alcance sigue sonando');
  if (!b.has(8)) fail('no entró el siguiente más cercano');
  if (repartirVoces([{ id: 1, d: 90 }], new Map(), 8, 60).size !== 0) fail('suena un vehículo fuera de alcance');
}

// 3
{
  const grupo = unoPorGrupo([{ id: 1, x: 0, z: 0, d: 5 }, { id: 2, x: 1, z: 0.5, d: 5.5 }, { id: 3, x: 2, z: 0, d: 6 }, { id: 4, x: 20, z: 0, d: 20 }], 4);
  if (grupo.length !== 2) fail(`un grupo de 3 y otro aparte debían ser 2 fuentes y son ${grupo.length}`);
}

// 4
{
  const r = new Reloj(1200, 16.5), horas: number[] = [];
  r.alHoraEnPunto((h) => horas.push(h));
  for (let i = 0; i < 1200 * 60; i++) r.update(1 / 60);
  if (horas.length !== 24) fail(`un día debía avisar 24 horas y avisó ${horas.length}`);
  if (horas[0] !== 17) fail(`desde las 16:30 la primera hora en punto es la 17 y fue ${horas[0]}`);
  if (Math.abs(r.hora - 16.5) > 0.01) fail(`tras un día exacto la hora debía volver a 16:30 y es ${r.texto}`);
  const t = new Reloj(1200, 23.5), h2: number[] = [];
  t.alHoraEnPunto((h) => h2.push(h));
  t.avanzar(1);
  if (h2.join() !== '0' || Math.abs(t.hora - 0.5) > 1e-6) fail(`avanzar 1 h desde 23:30 debía dar 00:30 y avisar la 0 (${t.texto}, ${h2})`);
  const c = new Reloj(60, 0); c.update(30);
  if (Math.abs(c.hora - 12) > 1e-6) fail('con día de 60 s, 30 s deben ser las 12');
}

// 5
{
  const sr = 24000;
  const casos: [string, Float32Array, boolean, [number, number]][] = [
    ['murmullo', S.murmullo(sr), true, [7.5, 8.5]],
    ['conversacion', S.conversacion(sr), true, [5.5, 6.5]],
    ['rodadura', S.rodadura(sr), true, [2.5, 3.5]],
    ['paso baldosa', S.paso(sr, 'baldosa', 1), false, [0.1, 0.3]],
    ['paso calle', S.paso(sr, 'calle', 2), false, [0.1, 0.3]],
    ['campana', S.campana(sr, 220), false, [5, 7]],
    ['pajaro', S.pajaro(sr, 2), false, [0.2, 1.5]],
    ['grillo', S.grillo(sr, 1), false, [0.2, 0.6]],
  ];
  for (const [nombre, x, lazo, [min, max]] of casos) {
    let pico = 0, ok = true;
    for (const v of x) { if (!Number.isFinite(v)) ok = false; pico = Math.max(pico, Math.abs(v)); }
    const seg = x.length / sr;
    console.log(`${nombre}: ${seg.toFixed(2)} s, pico ${pico.toFixed(2)}`);
    if (!ok) fail(`${nombre} tiene valores no finitos`);
    if (pico > 1 || pico < 0.2) fail(`${nombre}: pico ${pico.toFixed(2)} fuera de [0.2, 1]`);
    if (seg < min || seg > max) fail(`${nombre}: dura ${seg.toFixed(2)} s`);
    if (lazo) {
      // salto en la unión comparado con el salto típico entre muestras vecinas
      let tip = 0;
      for (let i = 1; i < x.length; i++) tip += Math.abs(x[i] - x[i - 1]);
      tip /= x.length - 1;
      const salto = Math.abs(x[0] - x[x.length - 1]);
      if (salto > tip * 8 + 0.05) fail(`${nombre}: salto en el loop ${salto.toFixed(3)} (típico ${tip.toFixed(3)})`);
    }
  }
}

console.log(failed ? 'RESULTADO: FALLO' : 'RESULTADO: OK');
process.exit(failed ? 1 : 0);
