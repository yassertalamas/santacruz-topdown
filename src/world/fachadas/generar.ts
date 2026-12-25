import * as THREE from 'three';
import { AMBIENTE } from '../../config/ambiente';
import { Building, MapData } from '../../map/MapData';
import { Solid } from '../../physics/CollisionWorld';
import { Ventana } from '../../ambiente/Ventanas';
import { hash01 } from '../colors';
import { Alta, Baja, LETREROS, UV } from './atlas';
import { Entorno } from './entorno';
import { colorearSinRepetir, Estilo, estiloDe } from './estilo';
import { Lienzo, Pared } from './Lienzo';

/** Qué hace ya por sí mismo un edificio modelado a mano (ver `Landmark`). */
export interface Propio {
  /** true: está vestido por todos lados; el generador no lo toca */
  completo?: boolean;
  /** caras que ya tienen fachada: punto medio y normal exterior */
  frentes?: { cx: number; cz: number; nx: number; nz: number; len: number }[];
  muro?: string; adorno?: string; altura?: number;
}

const CHUNK = 256;
/** Ancho mínimo de pared que recibe un vano (m). */
export const PARED_MIN = 0.9;

export interface Fachadas {
  /** por sector: `base` se dibuja siempre; `detalle` (galerías, balcones, toldos) solo de cerca */
  sectores: { x: number; z: number; base: Lienzo; detalle: Lienzo }[];
  /** ventanas encendidas de noche */
  ventanas: Ventana[];
  /** horcones de las galerías (colisión) */
  solids: Solid[];
  /** posición de cada horcón y metros libres entre él y la pared */
  horcones: { x: number; z: number; hueco: number }[];
  cuenta: { edificios: number; vestidos: number; propios: number; fallidos: { id: number; motivo: string }[]; galerias: number; locales: number };
}

export function generarFachadas(map: MapData, altura: (b: Building) => number, propios: Map<number, Propio> = new Map()): Fachadas {
  const entorno = new Entorno(map);
  const muros = colorearSinRepetir(map.buildings);
  const sectores = new Map<string, Fachadas['sectores'][number]>();
  const out: Fachadas = {
    sectores: [], ventanas: [], solids: [], horcones: [],
    cuenta: { edificios: map.buildings.length, vestidos: 0, propios: 0, fallidos: [], galerias: 0, locales: 0 },
  };
  const alto = (b: Building) => propios.get(b.id)?.altura ?? altura(b);
  for (const b of map.buildings) {
    const propio = propios.get(b.id);
    if (propio?.completo) { out.cuenta.propios++; continue; }
    const cx = Math.floor((b.minX + b.maxX) / 2 / CHUNK), cz = Math.floor((b.minY + b.maxY) / 2 / CHUNK), k = `${cx}_${cz}`;
    let s = sectores.get(k);
    if (!s) { s = { x: (cx + 0.5) * CHUNK, z: (cz + 0.5) * CHUNK, base: new Lienzo(), detalle: new Lienzo() }; sectores.set(k, s); }
    try {
      vestir(b, alto(b), muros.get(b.id)!, propio, s, entorno, alto, out);
      if (propio) out.cuenta.propios++; else out.cuenta.vestidos++;
    } catch (e) {
      out.cuenta.fallidos.push({ id: b.id, motivo: (e as Error).message });
    }
  }
  out.sectores = [...sectores.values()];
  // una ventana a medias tapada por el vecino no se enciende
  out.ventanas = out.ventanas.filter((v) => !entorno.ocupado(v.x, v.z));
  return out;
}

/** Puntos de un anillo sin el repetido de cierre. */
function vertices(p: number[]): THREE.Vector2[] {
  const out: THREE.Vector2[] = [];
  for (let i = 0; i < p.length; i += 2) out.push(new THREE.Vector2(p[i], p[i + 1]));
  if (out.length > 1 && out[0].distanceTo(out[out.length - 1]) < 1e-3) out.pop();
  return out;
}

function vestir(b: Building, H: number, muro: string, propio: Propio | undefined, sector: Fachadas['sectores'][number], entorno: Entorno, alto: (b: Building) => number, out: Fachadas): void {
  const est = estiloDe(b, H, propio?.muro ?? muro);
  if (propio?.adorno) est.adorno = propio.adorno;
  const contorno = vertices(b.pts), huecos = (b.holes ?? []).map(vertices);
  if (contorno.length < 3) throw new Error('huella con menos de 3 vértices');
  const area = Math.abs(THREE.ShapeUtils.area(contorno));
  const alero = Math.min(1.4, Math.max(0.4, Math.sqrt(area) / 4));

  if (!propio) techo(sector.base, contorno, huecos, H, est);

  [contorno, ...huecos].forEach((anillo, r) => {
    // hacia dónde es "fuera": en el contorno, fuera del polígono; en un patio, hacia adentro del patio
    const signo = (THREE.ShapeUtils.area(anillo) >= 0 ? 1 : -1) * (r === 0 ? 1 : -1);
    anillo.forEach((a, i) => {
      const c = anillo[(i + 1) % anillo.length];
      const len = a.distanceTo(c);
      if (len < 0.05) return;
      const nx = (signo * (c.y - a.y)) / len, nz = (-signo * (c.x - a.x)) / len;
      // origen en el extremo izquierdo visto desde fuera (u crece hacia (nz, -nx))
      const izq = (c.x - a.x) * nz - (c.y - a.y) * nx >= 0 ? a : c;
      const pared = new Pared(izq.x, izq.y, nx, nz, len);
      if (!propio) pared.plano(sector.base, 0, len, 0, H, 0, est.muro);
      else if (esFrente(propio, pared)) return;
      vestirPared(b, H, est, pared, r > 0, propio !== undefined, alero, sector, entorno, out);
      medianeraAlta(H, est, pared, sector.base, entorno, alto);
    });
  });
}

function esFrente(p: Propio, w: Pared): boolean {
  const mx = w.ax + w.tx * w.len / 2, mz = w.az + w.tz * w.len / 2;
  return !!p.frentes?.some((f) => w.nx * f.nx + w.nz * f.nz > 0.98 && Math.hypot(mx - f.cx, mz - f.cz) < Math.max(0.6, f.len / 2 - w.len / 2 + 0.6));
}

function techo(l: Lienzo, contorno: THREE.Vector2[], huecos: THREE.Vector2[][], H: number, est: Estilo): void {
  const todos = [contorno, ...huecos].flat();
  const tono = est.conTeja ? est.teja : '#9d978a';
  for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(contorno, huecos)) {
    const [a, b, c] = [todos[i], todos[j], todos[k]];
    const arriba = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0; // normal hacia +y
    const [q, r] = arriba ? [b, c] : [c, b];
    l.tri([a.x, H, a.y], [q.x, H, q.y], [r.x, H, r.y], tono);
  }
}

/** Divide la pared en vanos y junta los que no quedan tapados por un vecino en tramos continuos. */
function tramosLibres(w: Pared, modulo: number, entorno: Entorno): { u0: number; ancho: number; n: number }[] {
  const n = Math.max(1, Math.round(w.len / modulo)), ancho = w.len / n;
  const out: { u0: number; ancho: number; n: number }[] = [];
  let desde = -1;
  for (let i = 0; i <= n; i++) {
    const libre = i < n && [0.2, 0.5, 0.8].some((f) => { const p = w.p((i + f) * ancho, 0.45, 0); return !entorno.ocupado(p[0], p[2]); });
    if (libre && desde < 0) desde = i;
    if (!libre && desde >= 0) { out.push({ u0: desde * ancho, ancho, n: i - desde }); desde = -1; }
  }
  return out;
}

function vestirPared(
  b: Building, H: number, est: Estilo, w: Pared, patio: boolean, soloVanos: boolean, alero: number,
  sector: Fachadas['sectores'][number], entorno: Entorno, out: Fachadas,
): void {
  if (w.len < 0.3) return;
  const semilla = (b.id % 1000003) * 17 + Math.round(w.ax * 3) * 131 + Math.round(w.az * 3);
  const azar = (k: number) => hash01(semilla + k * 977);
  const base = sector.base, det = sector.detalle;
  const medio = w.p(w.len / 2, 0.3, 0);
  const sala = patio ? Infinity : entorno.hastaCalle(medio[0], medio[2], w.nx, w.nz);
  const calle = sala < 16;
  const plantas = Math.max(1, Math.floor((H + 0.4) / 3.3));
  const PB = plantas === 1 ? H : Math.min(3.9, H / plantas + 0.3);
  const altoPiso = plantas > 1 ? (H - PB) / (plantas - 1) : 0;

  // galería sobre horcones: solo de cara a la calle y si en la vereda cabe (con paso libre detrás de los postes)
  let fondo = 0;
  if (!soloVanos && calle && est.tipo === 'galeria' && w.len >= 4 && H >= 3.4) {
    const p = Math.min(2.2, sala + 0.3 - 0.35);
    if (p >= 1.3) fondo = p;
  }
  const altoGaleria = Math.min(3.1, H - 0.7);

  for (const t of tramosLibres(w, est.modulo, entorno)) {
    const u0 = t.u0, u1 = t.u0 + t.n * t.ancho;
    w.plano(base, u0, u1, 0, Math.min(0.65, H * 0.2), 0.035, est.zocalo);
    if (plantas > 1) w.caja(det, u0, u1, PB - 0.14, PB + 0.1, 0, 0.14, est.adorno);
    if (est.conTeja && !soloVanos) aleroTeja(base, w, u0, u1, H, alero, est);
    else {
      w.caja(base, u0, u1, H - 0.3, H + 0.02, 0, 0.22, est.adorno);
      if (!soloVanos) w.caja(base, u0, u1, H, H + 0.45, -0.18, 0.04, est.muro);
    }
    if (w.len < PARED_MIN) continue;

    for (let i = 0; i < t.n; i++) {
      const a = u0 + i * t.ancho, m = a + t.ancho / 2, k = Math.round(a * 7);
      // planta baja
      const local = calle && !soloVanos && (est.tipo === 'locales' || est.tipo === 'moderno' || azar(3) < 0.18);
      let baja: Baja;
      if (local) baja = (['vidriera', 'vidriera', 'puertaVidrio', 'cortina'] as const)[Math.floor(azar(k + 5) * 4)];
      else {
        const r = azar(k + 9);
        baja = r < 0.45 ? est.puerta : r < 0.93 ? 'ventanaReja' : calle ? 'porton' : 'ventanaReja';
        if (t.n <= 2 && i === 0 && calle) baja = est.puerta;
      }
      const vidrio = baja === 'vidriera' || baja === 'cortina';
      const an = Math.min(t.ancho * 0.96, vidrio ? 2.9 : 1.9);
      const alto = Math.min(local ? 3.1 : 3.3, PB - 0.25);
      w.plano(base, m - an / 2, m + an / 2, 0.02, alto, 0.05, est.muro, UV.baja[baja]);
      if (baja === 'ventanaReja') encender(out, b, w, m, alto * 0.48, an * 0.52, alto * 0.56, k, 0);
      if (local) {
        out.cuenta.locales++;
        const conLetrero = t.ancho >= 1.8 && PB - alto >= 0.1 && azar(k + 13) < 0.7;
        if (conLetrero) {
          const y = Math.min(alto - 0.1, PB - 0.7), ancho = Math.min(t.ancho * 0.92, 2.6);
          w.plano(base, m - ancho / 2, m + ancho / 2, y, y + ancho / 4, 0.09, est.muro, UV.letrero[Math.floor(azar(k + 17) * LETREROS.length)]);
        } else if (!fondo) toldo(det, w, m, Math.min(t.ancho * 0.92, 2.6), Math.min(alto, PB - 0.4), Math.min(0.9, Math.max(0.35, sala)), est.toldo);
      }
      // plantas altas
      for (let p = 1; p < plantas; p++) {
        const y0 = PB + (p - 1) * altoPiso;
        const balcon = est.ventana === 'balcon' || est.ventana === 'balconArco';
        const tipo: Alta = balcon && soloVanos ? 'rect' : est.ventana;
        const moderna = tipo === 'moderna';
        const ancho = moderna ? t.ancho : Math.min(t.ancho * 0.94, 1.7);
        const desde = y0 + (balcon && !soloVanos ? 0.12 : moderna ? 0 : altoPiso * 0.12);
        w.plano(base, m - ancho / 2, m + ancho / 2, desde, y0 + altoPiso * 0.96, 0.05, est.muro, UV.alta[tipo]);
        // el rectángulo encendido cubre solo el vidrio de la celda del atlas
        const altoCelda = y0 + altoPiso * 0.96 - desde;
        const [fw, fh, fy] = moderna ? [0.96, 0.6, 0.51] : balcon && !soloVanos ? [0.36, 0.53, 0.58] : [0.4, 0.66, 0.49];
        encender(out, b, w, m, desde + altoCelda * fy, ancho * fw, altoCelda * fh, k, p);
        if (balcon && calle && !soloVanos && p === 1 && t.ancho >= 1.6) balconcito(det, w, m, Math.min(t.ancho * 0.96, 2.4), y0 + 0.12, est);
      }
    }
  }

  if (fondo) galeria(det, w, fondo, altoGaleria, est, entorno, out);
}

/** Ventanas en lo que una medianera asoma por encima del vecino (si no, queda un paño liso a la vista). */
function medianeraAlta(H: number, est: Estilo, w: Pared, l: Lienzo, entorno: Entorno, alto: (b: Building) => number): void {
  if (w.len < PARED_MIN || H < 5.5) return;
  const n = Math.max(1, Math.round(w.len / est.modulo)), ancho = w.len / n;
  for (let i = 0; i < n; i++) {
    let tapa = 0, libre = false;
    for (const f of [0.2, 0.5, 0.8]) {
      const p = w.p((i + f) * ancho, 0.45, 0), v = entorno.vecino(p[0], p[2]);
      if (v) tapa = Math.max(tapa, alto(v)); else libre = true;
    }
    if (libre) continue; // ese vano ya se vistió entero
    const desde = tapa + 1; // por encima del techo del vecino
    const pisos = Math.floor((H - desde - 0.3) / 2.2);
    if (pisos < 1) continue;
    const altoPiso = (H - 0.3 - desde) / pisos, m = (i + 0.5) * ancho, an = Math.min(ancho * 0.6, 1.2);
    for (let p = 0; p < pisos; p++) {
      const y = desde + p * altoPiso;
      w.plano(l, m - an / 2, m + an / 2, y + altoPiso * 0.15, y + altoPiso * 0.85, 0.05, est.muro, UV.alta[est.tipo === 'moderno' ? 'moderna' : 'rect']);
    }
  }
}

function encender(out: Fachadas, b: Building, w: Pared, u: number, y: number, ancho: number, alto: number, k: number, piso: number): void {
  const V = AMBIENTE.ventanas;
  const r = hash01((b.id * 73856093) ^ ((Math.round(w.ax) * 31 + Math.round(w.az) + k) * 19349663) ^ (piso * 83492791));
  if (r >= V.probabilidad) return;
  const p = w.p(u, 0.08, y);
  out.ventanas.push({ x: p[0], y, z: p[2], yaw: Math.atan2(w.nx, w.nz), color: Math.floor(hash01(b.id + k + piso * 7) * V.colores.length), w: ancho, h: alto });
}

/** Alero de teja que vuela sobre la pared y sube hacia adentro. */
function aleroTeja(l: Lienzo, w: Pared, u0: number, u1: number, H: number, fondo: number, est: Estilo): void {
  const vuelo = 0.55, a = u0 - 0.15, b = u1 + 0.15, yb = H - 0.12, ya = H + 0.85;
  l.quad(w.p(a, vuelo, yb), w.p(b, vuelo, yb), w.p(b, -fondo, ya), w.p(a, -fondo, ya), est.teja, UV.teja);
  w.plano(l, a, b, yb - 0.12, yb, vuelo, '#6b4530'); // canto de madera
  l.quad(w.p(a, 0, yb - 0.12), w.p(b, 0, yb - 0.12), w.p(b, vuelo, yb - 0.12), w.p(a, vuelo, yb - 0.12), '#7a5236'); // sofito
  l.quad(w.p(b, -fondo, H), w.p(a, -fondo, H), w.p(a, -fondo, ya), w.p(b, -fondo, ya), est.muro); // cierre hacia adentro
  l.tri(w.p(a, vuelo, yb), w.p(a, -fondo, ya), w.p(a, -fondo, H), est.muro);
  l.tri(w.p(b, vuelo, yb), w.p(b, -fondo, H), w.p(b, -fondo, ya), est.muro);
}

function toldo(l: Lienzo, w: Pared, m: number, ancho: number, y: number, fondo: number, tono: string): void {
  const n = 4, paso = ancho / n;
  for (let i = 0; i < n; i++) {
    const a = m - ancho / 2 + i * paso, c = i % 2 ? '#f4f0e6' : tono;
    l.quad(w.p(a, fondo, y - 0.25), w.p(a + paso, fondo, y - 0.25), w.p(a + paso, 0.06, y + 0.2), w.p(a, 0.06, y + 0.2), c);
    w.plano(l, a, a + paso, y - 0.42, y - 0.25, fondo, c);
  }
}

function balconcito(l: Lienzo, w: Pared, m: number, ancho: number, y: number, est: Estilo): void {
  const a = m - ancho / 2, b = m + ancho / 2, o = 0.6, hierro = '#2a2622';
  w.caja(l, a, b, y - 0.16, y, 0, o, est.adorno);
  w.caja(l, a, b, y + 0.95, y + 1.02, o - 0.07, o, hierro);
  for (let u = a + 0.04; u < b; u += 0.24) w.plano(l, u, u + 0.04, y, y + 0.95, o - 0.03, hierro);
  for (const u of [a, b - 0.05]) w.caja(l, u, u + 0.05, y + 0.95, y + 1.02, 0, o, hierro);
}

function galeria(l: Lienzo, w: Pared, fondo: number, alto: number, est: Estilo, entorno: Entorno, out: Fachadas): void {
  const madera = hash01(Math.round(w.ax * 13 + w.az)) < 0.55;
  const tono = madera ? '#6e4426' : est.adorno;
  const n = Math.max(1, Math.round((w.len - 0.4) / 3));
  const postes: { u: number; x: number; z: number }[] = [];
  for (let i = 0; i <= n; i++) {
    const u = 0.2 + (i * (w.len - 0.4)) / n, p = w.p(u, fondo - 0.15, 0);
    // un horcón nunca queda en la calzada, dentro de otro edificio ni en la plaza
    if (entorno.hastaCalle(p[0], p[2]) < 0.2 || entorno.ocupado(p[0], p[2]) || entorno.enPlaza(p[0], p[2])) continue;
    postes.push({ u, x: p[0], z: p[2] });
  }
  if (postes.length < 2) return;
  const u0 = postes[0].u - 0.2, u1 = postes[postes.length - 1].u + 0.2;
  for (const q of postes) {
    w.caja(l, q.u - 0.1, q.u + 0.1, 0, alto - 0.18, fondo - 0.25, fondo - 0.05, tono);
    w.caja(l, q.u - 0.17, q.u + 0.17, 0, 0.3, fondo - 0.32, fondo + 0.02, est.zocalo);
    const h = 0.11;
    out.horcones.push({ x: q.x, z: q.z, hueco: fondo - 0.26 });
    out.solids.push({ rings: [[q.x - h, q.z - h, q.x + h, q.z - h, q.x + h, q.z + h, q.x - h, q.z + h]], minX: q.x - h, minZ: q.z - h, maxX: q.x + h, maxZ: q.z + h, height: alto, stamp: 0 });
  }
  w.caja(l, u0, u1, alto - 0.18, alto + 0.04, fondo - 0.27, fondo - 0.03, tono); // solera
  const alta = alto + 0.6, baja = alto + 0.04;
  l.quad(w.p(u0, fondo + 0.25, baja), w.p(u1, fondo + 0.25, baja), w.p(u1, 0, alta), w.p(u0, 0, alta), est.teja, UV.teja);
  l.quad(w.p(u0, 0, alta - 0.06), w.p(u1, 0, alta - 0.06), w.p(u1, fondo + 0.25, baja - 0.06), w.p(u0, fondo + 0.25, baja - 0.06), '#7a5236');
  w.plano(l, u0, u1, baja - 0.1, baja, fondo + 0.25, '#6b4530');
  l.tri(w.p(u0, fondo + 0.25, baja), w.p(u0, 0, alta), w.p(u0, 0, baja), est.muro);
  l.tri(w.p(u1, fondo + 0.25, baja), w.p(u1, 0, baja), w.p(u1, 0, alta), est.muro);
  out.cuenta.galerias++;
}
