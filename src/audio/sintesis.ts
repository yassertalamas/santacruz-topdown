/**
 * Sonidos procedurales (Web Audio no hace falta para generarlos: son Float32Array mono).
 * Los loops (`murmullo`, `conversacion`, `rodadura`) se cierran con un fundido cruzado, así que no se oye el corte.
 * Si hay archivos propios en `sounds/`, el motor de audio los usa en lugar de estos.
 */

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const TAU = Math.PI * 2;

/** Filtro de un polo: `fc` en Hz. */
function pasoBajo(x: Float32Array, fc: number, sr: number): Float32Array {
  const a = 1 - Math.exp((-TAU * fc) / sr), y = new Float32Array(x.length);
  let s = 0;
  for (let i = 0; i < x.length; i++) { s += a * (x[i] - s); y[i] = s; }
  return y;
}

/** Pasa banda aproximado: dos pasos bajos restados. */
function banda(x: Float32Array, f0: number, f1: number, sr: number): Float32Array {
  const hi = pasoBajo(x, f1, sr), lo = pasoBajo(x, f0, sr);
  for (let i = 0; i < hi.length; i++) hi[i] -= lo[i];
  return hi;
}

function ruido(n: number, r: () => number): Float32Array {
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = r() * 2 - 1;
  return x;
}

function normalizar(x: Float32Array, pico: number): Float32Array {
  let m = 1e-9;
  for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]));
  const k = pico / m;
  for (let i = 0; i < x.length; i++) x[i] *= k;
  return x;
}

/** Cierra un loop: la cola (`x.length - n`) se mezcla con el principio con un fundido de potencia constante. */
function lazo(x: Float32Array, n: number): Float32Array {
  const xf = x.length - n, y = x.slice(0, n);
  for (let i = 0; i < xf; i++) {
    const t = (i + 0.5) / xf, a = Math.cos(t * Math.PI / 2), b = Math.sin(t * Math.PI / 2);
    y[i] = x[i] * b + x[n + i] * a;
  }
  return y;
}

/** Modulación periódica (múltiplos enteros de 1/seg): suma de senos con fases al azar, entre `min` y 1. */
function modulacion(n: number, seg: number, sr: number, frecuencias: number[], min: number, r: () => number): Float32Array {
  const m = new Float32Array(n), fases = frecuencias.map(() => r() * TAU);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let k = 0; k < frecuencias.length; k++) s += Math.sin(TAU * (frecuencias[k] / seg) * (i / sr) + fases[k]);
    m[i] = min + (1 - min) * (0.5 + (0.5 * s) / frecuencias.length);
  }
  return m;
}

/** Murmullo de mucha gente (base de la plaza): ruido de banda media con oleadas lentas. */
export function murmullo(sr: number, seg = 8): Float32Array {
  const r = rng(11), n = Math.round(sr * seg), xf = Math.round(sr * 0.6);
  const x = banda(ruido(n + xf, r), 180, 1900, sr), y = banda(ruido(n + xf, r), 500, 3200, sr);
  const m = modulacion(n + xf, seg, sr, [1, 2, 3, 5, 8, 13, 21], 0.55, r);
  for (let i = 0; i < x.length; i++) x[i] = (x[i] * 1.0 + y[i] * 0.45) * m[i % n];
  return normalizar(lazo(x, n), 0.8);
}

/** Pocas voces hablando: más silábico (3–6 Hz) y con menos agudos. Para los grupos de NPCs. */
export function conversacion(sr: number, seg = 6): Float32Array {
  const r = rng(23), n = Math.round(sr * seg), xf = Math.round(sr * 0.5);
  const x = banda(ruido(n + xf, r), 220, 1500, sr);
  const s1 = modulacion(n + xf, seg, sr, [18, 23, 29, 31], 0.08, r), s2 = modulacion(n + xf, seg, sr, [11, 17, 25], 0.15, r);
  for (let i = 0; i < x.length; i++) x[i] = x[i] * s1[i % n] * s2[i % n];
  return normalizar(lazo(x, n), 0.8);
}

/** Rodadura de las ruedas de la patineta: ruido de banda ancha, constante (el tono lo da la velocidad de reproducción). */
export function rodadura(sr: number, seg = 3): Float32Array {
  const r = rng(37), n = Math.round(sr * seg), xf = Math.round(sr * 0.3);
  const x = banda(ruido(n + xf, r), 300, 3500, sr), m = modulacion(n + xf, seg, sr, [7, 13, 29], 0.7, r);
  for (let i = 0; i < x.length; i++) x[i] *= m[i % n];
  return normalizar(lazo(x, n), 0.8);
}

/** Un paso. `baldosa`: seco y claro; `calle`: más grave y con grano. Hay 3 variantes por superficie. */
export function paso(sr: number, tipo: 'baldosa' | 'calle', variante: number): Float32Array {
  const r = rng(101 + variante * 7 + (tipo === 'calle' ? 50 : 0)), seg = tipo === 'calle' ? 0.22 : 0.16, n = Math.round(sr * seg);
  const base = tipo === 'calle' ? pasoBajo(ruido(n, r), 1400, sr) : banda(ruido(n, r), 500, 4200, sr);
  const caida = tipo === 'calle' ? 28 : 45, f = (tipo === 'calle' ? 70 : 105) * (0.92 + variante * 0.08);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    base[i] = base[i] * Math.exp(-t * caida) + Math.sin(TAU * f * t) * Math.exp(-t * 38) * 0.6;
  }
  return normalizar(base, 0.9);
}

/** Campana de bronce: parciales inarmónicos con caídas distintas y un golpe seco al principio. */
export function campana(sr: number, f0: number, seg = 6): Float32Array {
  const n = Math.round(sr * seg), x = new Float32Array(n), r = rng(Math.round(f0));
  const parciales: [number, number, number][] = [[0.5, 0.6, 5.5], [1, 1, 4.2], [1.19, 0.55, 3.2], [1.5, 0.35, 2.6], [2, 0.5, 2.2], [2.5, 0.25, 1.6], [2.76, 0.3, 1.5], [4.07, 0.18, 0.9]];
  for (const [rel, amp, tau] of parciales) {
    const w = TAU * f0 * rel;
    for (let i = 0; i < n; i++) { const t = i / sr; x[i] += amp * Math.sin(w * t) * Math.exp(-t / tau); }
  }
  const golpe = banda(ruido(Math.round(sr * 0.05), r), 800, 5000, sr);
  for (let i = 0; i < golpe.length; i++) x[i] += golpe[i] * 1.5 * Math.exp(-(i / sr) * 90);
  const ataque = Math.round(sr * 0.004);
  for (let i = 0; i < ataque; i++) x[i] *= i / ataque; // sin clic al empezar
  const cola = Math.round(sr * 0.5);
  for (let i = 0; i < cola; i++) x[n - 1 - i] *= i / cola; // ni al terminar
  return normalizar(x, 0.9);
}

/** Frase de pájaro: 2–5 notas con barrido de frecuencia y vibrato. Variantes 0..3. */
export function pajaro(sr: number, variante: number): Float32Array {
  const r = rng(500 + variante * 13), notas = 2 + Math.floor(r() * 4);
  const out = new Float32Array(Math.round(sr * (0.18 * notas + 0.1)));
  let t0 = 0;
  const f0 = 2400 + r() * 2600;
  for (let k = 0; k < notas; k++) {
    const dur = 0.07 + r() * 0.07, n = Math.round(sr * dur), a = f0 * (0.9 + r() * 0.5), b = a * (0.6 + r() * 1.1), vib = 18 + r() * 25;
    let fase = 0;
    for (let i = 0; i < n; i++) {
      const u = i / n, f = a + (b - a) * u + Math.sin(TAU * vib * (i / sr)) * 90;
      fase += (TAU * f) / sr;
      const env = Math.sin(Math.PI * u) ** 1.5;
      const j = t0 + i;
      if (j < out.length) out[j] += Math.sin(fase) * env;
    }
    t0 += Math.round(sr * (dur + 0.05 + r() * 0.07));
  }
  return normalizar(out, 0.6);
}

/** Grillo: trino corto de pulsos de ~5 kHz. */
export function grillo(sr: number, variante: number): Float32Array {
  const r = rng(900 + variante), pulsos = 3 + Math.floor(r() * 3), f = 4600 + r() * 700;
  const paso = Math.round(sr * 0.085), out = new Float32Array(paso * pulsos + Math.round(sr * 0.05));
  for (let p = 0; p < pulsos; p++) {
    const n = Math.round(sr * 0.045);
    for (let i = 0; i < n; i++) out[p * paso + i] += Math.sin(TAU * f * (i / sr)) * Math.sin((Math.PI * i) / n) ** 2;
  }
  return normalizar(out, 0.5);
}
