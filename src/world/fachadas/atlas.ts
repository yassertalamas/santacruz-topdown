import * as THREE from 'three';

/**
 * Atlas de fachadas dibujado por código (sin fotos): puertas, ventanas, vidrieras y letreros sobre fondo transparente.
 * El color de la pared lo pone el vértice; la textura solo tapa donde hay algo dibujado (ver `materialFachadas`).
 */
export const ATLAS = 1024;
const CW = 128, CH = 176;

/** Rectángulo del atlas en UV: [u0, v0, u1, v1] (v hacia arriba). */
export type Uv = readonly [number, number, number, number];
const uv = (x: number, y: number, w: number, h: number): Uv => [x / ATLAS, 1 - (y + h) / ATLAS, (x + w) / ATLAS, 1 - y / ATLAS];
const celda = (col: number, fila: number): Uv => uv(col * CW, fila * CH, CW, CH);

export const ALTAS = ['rect', 'postigoVerde', 'postigoCafe', 'arco', 'balcon', 'balconArco', 'reja', 'moderna'] as const;
export const BAJAS = ['puertaMadera', 'puertaArco', 'puertaVerde', 'ventanaReja', 'vidriera', 'cortina', 'puertaVidrio', 'porton'] as const;
export const LETREROS = ['ALMACÉN', 'FARMACIA', 'PANADERÍA', 'BAZAR', 'LIBRERÍA', 'ÓPTICA', 'HELADERÍA', 'BOUTIQUE', 'CELULARES', 'FERRETERÍA', 'PENSIÓN', 'ARTESANÍAS', 'JOYERÍA', 'CAFÉ', 'ZAPATERÍA', 'IMPRENTA'] as const;

export type Alta = (typeof ALTAS)[number];
export type Baja = (typeof BAJAS)[number];

export const UV = {
  alta: Object.fromEntries(ALTAS.map((n, i) => [n, celda(i, 0)])) as Record<Alta, Uv>,
  baja: Object.fromEntries(BAJAS.map((n, i) => [n, celda(i, 1)])) as Record<Baja, Uv>,
  letrero: LETREROS.map((_, i) => uv((i % 4) * 256, 2 * CH + Math.floor(i / 4) * 64, 256, 64)),
  /** Rayas de teja: oscurecen el color del vértice. */
  teja: uv(0, 640, 256, 256),
  /** Zona transparente: se ve el color del vértice tal cual. */
  liso: uv(960, 960, 8, 8),
};

const MARCOS = '#f7f2e6', VIDRIO = '#2c3c4a', REFLEJO = '#4d6577';

function dibujar(g: CanvasRenderingContext2D): void {
  const rect = (x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const arco = (x: number, y: number, w: number, h: number, c: string) => {
    g.fillStyle = c; g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + w / 2); g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w, y + h); g.closePath(); g.fill();
  };
  const vidrio = (x: number, y: number, w: number, h: number) => { rect(x, y, w, h, VIDRIO); rect(x + 4, y + 4, w * 0.3, h * 0.45, REFLEJO); };
  const cruz = (x: number, y: number, w: number, h: number, c: string) => { rect(x + w / 2 - 2, y, 4, h, c); rect(x, y + h * 0.35, w, 4, c); };

  // ── ventanas de planta alta (fila 0) ──
  ALTAS.forEach((n, i) => {
    const X = i * CW, Y = 0;
    if (n === 'moderna') { rect(X, Y + 30, CW, 110, VIDRIO); rect(X, Y + 30, CW, 6, '#cfd3d6'); rect(X, Y + 134, CW, 6, '#cfd3d6'); rect(X + 62, Y + 30, 4, 110, '#cfd3d6'); rect(X + 8, Y + 40, 30, 60, REFLEJO); return; }
    if (n === 'balcon' || n === 'balconArco') {
      // puerta balcón alta de madera: llega hasta el piso de la celda
      const dib = n === 'balconArco' ? arco : rect;
      dib(X + 28, Y + 12, 72, 164, MARCOS); dib(X + 34, Y + 19, 60, 157, '#6e4126');
      dib(X + 40, Y + 26, 48, 96, VIDRIO); rect(X + 63, Y + 30, 3, 140, '#3f2415'); rect(X + 40, Y + 132, 20, 36, '#59331d'); rect(X + 68, Y + 132, 20, 36, '#59331d');
      return;
    }
    if (n === 'arco') { arco(X + 30, Y + 18, 68, 138, MARCOS); arco(X + 37, Y + 26, 54, 124, '#7a4a2b'); arco(X + 42, Y + 32, 44, 112, VIDRIO); cruz(X + 42, Y + 40, 44, 104, '#7a4a2b'); rect(X + 24, Y + 154, 80, 8, MARCOS); return; }
    rect(X + 30, Y + 22, 68, 134, MARCOS); rect(X + 24, Y + 154, 80, 8, MARCOS);
    vidrio(X + 37, Y + 29, 54, 120); cruz(X + 37, Y + 29, 54, 120, '#8a5a36');
    if (n === 'postigoVerde' || n === 'postigoCafe') {
      const c = n === 'postigoVerde' ? '#3f6b4c' : '#7a4a2b';
      for (const x of [X + 12, X + 92]) { rect(x, Y + 29, 24, 120, c); for (let y = 36; y < 144; y += 10) rect(x + 3, Y + y, 18, 3, '#00000055'); }
    }
    if (n === 'reja') for (let x = 40; x < 92; x += 9) rect(X + x, Y + 29, 3, 120, '#1f1c19');
  });

  // ── planta baja (fila 1): todo llega al borde inferior ──
  BAJAS.forEach((n, i) => {
    const X = i * CW, Y = CH, fin = Y + CH;
    const hoja = (c: string, dib: typeof rect, ancho = 76) => {
      const x = X + (CW - ancho) / 2;
      dib(x - 8, Y + 10, ancho + 16, CH - 10, MARCOS); dib(x, Y + 18, ancho, CH - 18, c);
      rect(X + 62, Y + 40, 4, CH - 40, '#00000066');
      for (const px of [x + 8, x + ancho - 30]) { rect(px, fin - 100, 22, 40, '#00000040'); rect(px, fin - 50, 22, 36, '#00000040'); }
      rect(X + 55, fin - 66, 5, 5, '#d9b45a'); rect(X + 68, fin - 66, 5, 5, '#d9b45a');
    };
    if (n === 'puertaMadera') hoja('#7b4a29', rect);
    else if (n === 'puertaArco') hoja('#5d3520', arco);
    else if (n === 'puertaVerde') hoja('#37664f', rect);
    else if (n === 'ventanaReja') {
      rect(X + 22, Y + 34, 84, 116, MARCOS); vidrio(X + 30, Y + 42, 68, 100); rect(X + 18, Y + 148, 92, 9, MARCOS);
      for (let x = 34; x < 96; x += 10) rect(X + x, Y + 42, 3, 100, '#1f1c19'); rect(X + 30, Y + 88, 68, 3, '#1f1c19');
    } else if (n === 'vidriera') {
      rect(X + 6, Y + 34, 116, CH - 34, '#3a3f45'); vidrio(X + 12, Y + 40, 104, CH - 58); rect(X + 62, Y + 40, 4, CH - 58, '#3a3f45');
      const cols = ['#e5484d', '#f2c230', '#4aa3df', '#8fd07a'];
      for (let k = 0; k < 4; k++) rect(X + 18 + k * 25, fin - 46 - (k % 2) * 12, 16, 28 + (k % 2) * 12, cols[k]);
    } else if (n === 'cortina') {
      rect(X + 8, Y + 30, 112, CH - 30, '#8d9296'); for (let y = 38; y < CH; y += 9) rect(X + 8, Y + y, 112, 3, '#6c7175'); rect(X + 8, Y + 30, 112, 12, '#55595d');
    } else if (n === 'puertaVidrio') {
      rect(X + 24, Y + 30, 80, CH - 30, '#4a4f55'); vidrio(X + 30, Y + 36, 68, CH - 42); rect(X + 62, Y + 36, 4, CH - 36, '#4a4f55'); rect(X + 55, fin - 70, 4, 22, '#d8d8d8'); rect(X + 69, fin - 70, 4, 22, '#d8d8d8');
    } else {
      rect(X + 6, Y + 24, 116, CH - 24, MARCOS); rect(X + 14, Y + 32, 100, CH - 32, '#6a4a33'); for (let x = 26; x < 112; x += 14) rect(X + x, Y + 32, 3, CH - 32, '#00000055');
    }
  });

  // ── letreros ──
  const FONDOS = ['#9b2d2a', '#1f5c45', '#214d7a', '#b0662a', '#5a3a6b', '#2f2f33', '#a8324f', '#2c6e73'];
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 32px sans-serif';
  LETREROS.forEach((t, i) => {
    const x = (i % 4) * 256, y = 2 * CH + Math.floor(i / 4) * 64;
    rect(x + 4, y + 6, 248, 52, FONDOS[i % FONDOS.length]); g.fillStyle = '#fff6dc'; g.fillText(t, x + 128, y + 33, 232);
  });

  // ── teja: canales oscuros a lo largo de la pendiente y sombra entre hiladas ──
  for (let x = 0; x < 256; x += 16) rect(x, 640, 5, 256, 'rgba(0,0,0,0.28)');
  for (let y = 640; y < 896; y += 32) rect(0, y, 256, 4, 'rgba(0,0,0,0.2)');
}

/** Material único de todas las fachadas generadas: pared = color del vértice, detalles = atlas. */
export function materialFachadas(): THREE.MeshLambertMaterial {
  const c = document.createElement('canvas'); c.width = c.height = ATLAS;
  dibujar(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.premultiplyAlpha = true;
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, map: t });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader
      .replace('#include <map_fragment>', '')
      .replace('#include <color_fragment>', 'vec4 det = texture2D( map, vMapUv );\n\tdiffuseColor.rgb = vColor.rgb * ( 1.0 - det.a ) + det.rgb;');
  };
  return m;
}
