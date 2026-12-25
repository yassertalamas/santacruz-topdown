import * as THREE from 'three';
import { Building } from '../map/MapData';
import { Ctx, Face, Landmark, faceBox, footprintPrism, lambert, mergeByMaterial, plazaFace } from './kit';

/**
 * Casa Municipal de Cultura "Raúl Otero Reiche" (OSM way 302936318), oeste de la plaza, sobre Calle Libertad.
 * Referencia (solo para mirar: forma y proporciones): palacete neoclásico blanco de dos plantas con zócalo rústico,
 * pilastras, ventanas de madera (las de los extremos con arco), portal central con arco y balcón con ménsula,
 * cornisa con dentículos y balaustrada en el remate. Todo con volumen y colores planos, sin fotos.
 */
const ID = 302936318;
const H = 13.4;
const C = {
  pared: '#f0ede4', adorno: '#faf8f2', zocalo: '#d9d4c5', linea: '#c4bfaf', madera: '#7a4a2b', vidrio: '#2b3640', hueco: '#1f1a17',
  baranda: '#f6f3ea', sombra: '#e3ded0', roja: '#cf2e2e', amarilla: '#f2c230', verde: '#2e8b57', blanca: '#f6f6f0', asta: '#8c8c90', escudo: '#c9a24a',
};
const M = new Map<string, THREE.MeshLambertMaterial>();
const mat = (c: string) => M.get(c) ?? (M.set(c, lambert(c, { flatShading: true })), M.get(c)!);

/** Rótulo de letras en relieve pintado (texto plano sobre un canvas; sin fotos). */
function rotulo(texto: string): THREE.MeshLambertMaterial {
  const c = document.createElement('canvas'); c.width = 512; c.height = 64;
  const x = c.getContext('2d')!;
  x.fillStyle = '#f0ede4'; x.fillRect(0, 0, 512, 64);
  x.fillStyle = '#6b6452'; x.font = 'bold 40px serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(texto, 256, 34, 490);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return lambert('#ffffff', { map: t });
}

export const casaCultura: Landmark = {
  id: ID,
  name: 'Casa Municipal de Cultura Raúl Otero Reiche',
  height: H,
  propio: (b, ctx) => ({ frentes: [plazaFace(b, ctx)], muro: C.pared, adorno: C.adorno, altura: H - 1.9 }),
  build(b: Building, ctx: Ctx): THREE.Object3D {
    const root = new THREE.Group();
    const f: Face = plazaFace(b, ctx);
    root.add(footprintPrism(b, H, C.pared, '#cfc8b8'));
    const L = f.len;
    /** Caja pegada a la fachada: x = metros desde el centro (+ a la derecha del observador), off = salida, y0 = altura. */
    const E = (x: number, off: number, y0: number, w: number, h: number, d: number, color: string) => root.add(faceBox(f, x / L + 0.5, off, y0, w, h, d, mat(color)));
    /** Medio disco (arco) con el eje hacia la fachada: centro (x, y), radio r, espesor d. */
    const arco = (x: number, off: number, y: number, r: number, d: number, color: string) => {
      const g = new THREE.CylinderGeometry(r, r, d, 12, 1, false, Math.PI / 2, Math.PI);
      g.rotateX(Math.PI / 2);
      const m = new THREE.Mesh(g, mat(color)), [px, pz] = [f.cx + f.rx * x + f.nx * off, f.cz + f.rz * x + f.nz * off];
      m.position.set(px, y, pz); m.rotation.y = Math.atan2(f.nx, f.nz); m.castShadow = true;
      root.add(m);
    };

    // ── zócalo rústico, entrepiso, cornisa con dentículos y remate ──
    const hP = 6.0, hCornisa = H - 1.9;
    E(0, 0.1, 0, L + 0.1, 1.1, 0.2, C.zocalo);
    for (const y of [0.37, 0.74]) E(0, 0.205, y, L, 0.04, 0.02, C.linea);
    E(0, 0.14, hP - 0.15, L + 0.2, 0.35, 0.28, C.adorno); // moldura entre plantas
    E(0, 0.16, hCornisa - 0.7, L + 0.1, 0.7, 0.32, C.adorno); // friso
    E(0, 0.34, hCornisa, L + 0.5, 0.25, 0.68, C.adorno); // cornisa saliente
    for (let x = -L / 2 + 0.3; x < L / 2; x += 0.5) E(x, 0.22, hCornisa - 0.25, 0.22, 0.25, 0.14, C.sombra); // dentículos
    // balaustrada del remate con pilares y un escudo central
    const yB = hCornisa + 0.25, hB = H - yB;
    E(0, 0.2, yB, L + 0.1, 0.12, 0.4, C.baranda); E(0, 0.2, H - 0.12, L + 0.1, 0.12, 0.4, C.baranda);
    for (let x = -L / 2 + 0.25; x < L / 2; x += 0.42) E(x, 0.2, yB + 0.12, 0.12, hB - 0.24, 0.12, C.baranda);
    for (const x of [-L / 2 + 0.3, -L / 4, L / 4, L / 2 - 0.3]) E(x, 0.2, yB, 0.5, hB + 0.35, 0.5, C.adorno);
    E(0, 0.22, yB, 3.4, hB + 0.6, 0.45, C.adorno);
    E(0, 0.46, yB + 0.35, 0.8, 0.9, 0.06, C.escudo);

    // ── pilastras entre los 7 vanos ──
    const N = 7, paso = (L - 1.2) / N;
    const xv = (i: number) => (i - (N - 1) / 2) * paso;
    for (let i = 0; i <= N; i++) {
      const x = (i - N / 2) * paso;
      E(x, 0.12, 1.1, 0.55, hCornisa - 1.1, 0.24, C.adorno);
    }

    // ── planta baja ──
    for (let i = 0; i < N; i++) {
      const x = xv(i);
      if (i === 3) continue; // portal
      const arqueada = i === 0 || i === N - 1;
      const w = arqueada ? 1.25 : 1.4, y0 = 2.0, y1 = arqueada ? 4.6 : 4.8;
      E(x, 0.06, y0 - 0.15, w + 0.45, y1 - y0 + 0.3 + (arqueada ? 0 : 0.2), 0.1, C.adorno); // marco de revoque
      E(x, 0.1, y0, w, y1 - y0, 0.08, C.madera);
      E(x, 0.15, y0 + 0.1, w - 0.2, y1 - y0 - 0.2, 0.04, C.vidrio);
      E(x, 0.13, (y0 + y1) / 2 - 0.02, 0.06, y1 - y0 - 0.15, 0.06, C.madera); // montante
      E(x, 0.13, y0 + (y1 - y0) * 0.62, w - 0.15, 0.05, 0.06, C.madera); // travesaño
      E(x, 0.22, y0 - 0.12, w + 0.3, 0.12, 0.3, C.adorno); // alféizar
      // balaustrada bajo la ventana
      E(x, 0.14, 0.95, w + 0.25, 0.1, 0.22, C.baranda); E(x, 0.14, y0 - 0.62, w + 0.25, 0.08, 0.22, C.baranda);
      for (let k = -2; k <= 2; k++) E(x + k * 0.27, 0.14, 1.03, 0.1, 0.35, 0.1, C.baranda);
      if (arqueada) arco(x, 0.12, y1, w / 2 + 0.05, 0.1, C.madera);
    }
    // portal central con arco: umbral, jambas, hueco oscuro y ménsula del balcón
    {
      const w = 2.3;
      E(0, 0.3, 0, w + 1.0, 0.18, 1.1, C.zocalo); E(0, 0.45, 0, w + 0.4, 0.1, 1.6, C.zocalo); // dos peldaños
      E(0, 0.1, 0.1, w + 0.8, 3.3, 0.16, C.adorno); arco(0, 0.1, 3.4, (w + 0.8) / 2, 0.16, C.adorno); // marco con arco
      E(0, 0.15, 0.1, w, 3.3, 0.14, C.hueco); arco(0, 0.15, 3.4, w / 2, 0.14, C.hueco); // vano oscuro (arco hasta ~4,6 m)
      E(0, 0.2, 0.1, 0.06, 3.3, 0.06, C.madera);
      for (const sx of [-1, 1]) E(sx * (w / 2 + 0.55), 0.14, 0.1, 0.4, 4.7, 0.28, C.adorno); // jambas
      // ménsula bajo el balcón central (por encima del arco)
      E(0, 0.5, hP - 0.7, 3.2, 0.6, 0.9, C.adorno); E(0, 0.65, hP - 1.15, 1.8, 0.45, 0.6, C.sombra);
    }

    // ── planta alta ──
    const yA0 = hP + 1.5, yA1 = hP + 4.4;
    for (let i = 0; i < N; i++) {
      const x = xv(i), central = i === 3, rectangular = i === 0 || i === N - 1 || central;
      const w = central ? 2.3 : rectangular ? 1.2 : 1.35;
      const y1 = rectangular ? yA1 : yA1 - 0.5;
      E(x, 0.06, yA0 - 0.15, w + 0.5, y1 - yA0 + 0.3 + (rectangular ? 0.15 : 0), 0.1, C.adorno);
      E(x, 0.1, yA0, w, y1 - yA0, 0.08, C.madera);
      E(x, 0.15, yA0 + 0.1, w - 0.2, y1 - yA0 - 0.2, 0.04, C.vidrio);
      E(x, 0.13, (yA0 + y1) / 2, 0.06, y1 - yA0 - 0.15, 0.06, C.madera);
      if (!rectangular) { arco(x, 0.12, y1, w / 2 + 0.05, 0.1, C.madera); arco(x, 0.07, y1, w / 2 + 0.22, 0.08, C.adorno); }
      else E(x, 0.07, y1 + 0.1, w + 0.8, 0.28, 0.12, C.adorno); // dintel
      // balconcito: losa y baranda de balaustres
      const bw = central ? 4.0 : w + 0.9, y = hP + 0.15;
      E(x, 0.4, y, bw, 0.18, 0.75, C.adorno);
      E(x, 0.7, y + 0.18, bw, 0.08, 0.1, C.baranda); E(x, 0.7, y + 1.0, bw, 0.1, 0.14, C.baranda);
      for (let k = 0; k * 0.3 <= bw - 0.2; k++) E(x - bw / 2 + 0.1 + k * 0.3, 0.7, y + 0.26, 0.1, 0.74, 0.1, C.baranda);
    }
    // frontones triangulares de los vanos de los extremos (como en la foto)
    for (const x of [xv(0), xv(N - 1)]) { E(x, 0.1, yA1 + 0.45, 1.8, 0.16, 0.18, C.adorno); E(x, 0.1, yA1 + 0.61, 1.1, 0.16, 0.16, C.adorno); E(x, 0.1, yA1 + 0.77, 0.45, 0.16, 0.14, C.adorno); }

    // rótulo sobre el portal y banderas a los lados de la ventana central
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.55), rotulo('CASA DE LA CULTURA'));
    sign.position.set(f.cx + f.nx * 0.37, hP + 5.15, f.cz + f.nz * 0.37); sign.rotation.y = Math.atan2(f.nx, f.nz);
    const flags: [number, string[]][] = [[-1.6, [C.roja, C.amarilla, C.verde]], [1.7, [C.verde, C.blanca, C.verde]]];
    for (const [x, colores] of flags) {
      E(x, 0.75, hP + 1.3, 0.05, 3.3, 0.05, C.asta);
      colores.forEach((c, k) => E(x + (x < 0 ? -0.5 : 0.5), 0.78, hP + 3.55 - k * 0.3, 0.95, 0.3, 0.03, c));
    }

    const out = mergeByMaterial(root);
    out.add(sign);
    return out;
  },
};
