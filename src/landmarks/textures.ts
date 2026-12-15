import * as THREE from 'three';

const loader = new THREE.TextureLoader();
const cache = new Map<string, THREE.Texture>();

/** Textura de `public/assets/<path>` (sRGB, anisotropía). `meters`: si se da, se repite cada tantos metros (UV en metros). */
export function loadAsset(path: string, meters?: number): THREE.Texture {
  const key = `${path}|${meters ?? 0}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const t = loader.load(`assets/${path}`);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (meters) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / meters, 1 / meters); }
  cache.set(key, t);
  return t;
}

/** Textura de fachada real (webp) con color sRGB y anisotropía. */
export function loadFacade(osmId: number, renderer?: THREE.WebGLRenderer): THREE.Texture {
  const key = String(osmId);
  const hit = cache.get(key);
  if (hit) return hit;
  const t = loader.load(`assets/facades/${osmId}.webp`);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;
  cache.set(key, t);
  return t;
}

export interface FacadeStyle {
  /** metros reales que representa la textura */
  w: number; h: number;
  floors: number;
  wall: string; trim: string; window: string; glass: string;
  /** 'arch' = ventanas con arco, 'rect' = rectangulares, 'strip' = fajas modernas */
  windows: 'arch' | 'rect' | 'strip';
  bays: number;
  /** alto (m) de la planta baja; si `groundDark`, el muro de planta baja se pinta oscuro (para arcadas) */
  groundH?: number; groundDark?: boolean;
  balconyColor?: string;
  /** fila de arcos pequeños bajo la cornisa (galería superior) */
  topGallery?: boolean;
  door?: boolean;
  pxPerM?: number;
}

/** Fachada procedural: pared, cornisas, ventanas por plantas y puerta central. */
export function proceduralFacade(s: FacadeStyle): THREE.CanvasTexture {
  const ppm = s.pxPerM ?? 22;
  const W = Math.min(1024, Math.round(s.w * ppm)), H = Math.min(1024, Math.round(s.h * ppm));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const px = W / s.w, py = H / s.h;
  g.fillStyle = s.wall; g.fillRect(0, 0, W, H);
  const groundH = s.groundH ?? s.h / s.floors;
  const upperH = (s.h - groundH) / Math.max(1, s.floors - 1);
  // cornisa y zócalo
  g.fillStyle = s.trim; g.fillRect(0, 0, W, 0.5 * py); g.fillRect(0, H - 0.35 * py, W, 0.35 * py);
  const bayW = s.w / s.bays;
  const win = (cx: number, yTop: number, wm: number, hm: number, arch: boolean) => {
    const x = (cx - wm / 2) * px, y = yTop * py, w = wm * px, h = hm * py;
    g.fillStyle = s.trim; g.fillRect(x - 0.12 * px, y - 0.12 * py, w + 0.24 * px, h + 0.24 * py);
    g.fillStyle = s.glass;
    if (arch) {
      g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + w / 2); g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w, y + h); g.closePath(); g.fill();
      g.strokeStyle = s.window; g.lineWidth = Math.max(1, 0.07 * px); g.beginPath(); g.moveTo(x + w / 2, y); g.lineTo(x + w / 2, y + h); g.stroke();
    } else {
      g.fillRect(x, y, w, h);
      g.strokeStyle = s.window; g.lineWidth = Math.max(1, 0.07 * px); g.strokeRect(x, y, w, h);
      g.beginPath(); g.moveTo(x + w / 2, y); g.lineTo(x + w / 2, y + h); g.stroke();
    }
  };
  for (let fl = 1; fl < s.floors; fl++) {
    const yFloor = fl === 1 ? s.h - groundH - upperH : s.h - groundH - upperH * fl; // top of this floor from top of image
    const yBottomOfFloor = s.h - groundH - upperH * (fl - 1);
    const top = yBottomOfFloor - upperH; void yFloor;
    if (s.windows === 'strip') {
      g.fillStyle = s.glass; g.fillRect(0.6 * px, (top + 0.45) * py, (s.w - 1.2) * px, (upperH - 1.1) * py);
      g.fillStyle = s.trim; for (let i = 1; i < s.bays * 2; i++) g.fillRect((i / (s.bays * 2)) * s.w * px - 1, (top + 0.45) * py, 2, (upperH - 1.1) * py);
      g.fillRect(0, (top + upperH - 0.45) * py, W, 0.3 * py);
    } else {
      for (let b = 0; b < s.bays; b++) {
        const cx = (b + 0.5) * bayW;
        win(cx, top + 0.5, Math.min(s.windows === 'arch' ? 1.7 : 1.2, bayW * 0.5), upperH - 1.1, s.windows === 'arch');
        if (s.balconyColor && fl === 1) { g.fillStyle = s.balconyColor; g.fillRect((cx - 0.75) * px, (top + upperH - 0.75) * py, 1.5 * px, 0.14 * py); }
      }
      g.fillStyle = s.trim; g.fillRect(0, (top + upperH - 0.18) * py, W, 0.2 * py);
    }
  }
  // planta baja
  const gTop = (s.h - groundH) * py;
  g.fillStyle = s.trim; g.fillRect(0, gTop - 0.1 * py, W, 0.2 * py);
  if (s.groundDark) { g.fillStyle = '#3b2c25'; g.fillRect(0, gTop, W, groundH * py); }
  else {
    for (let b = 0; b < s.bays; b++) {
      const cx = (b + 0.5) * bayW; const isDoor = s.door && b === Math.floor(s.bays / 2);
      if (isDoor) { win(cx, s.h - groundH + 0.3, Math.min(2.2, bayW * 0.7), groundH - 0.5, true); g.fillStyle = '#2a211c'; g.fillRect((cx - 0.8) * px, (s.h - groundH + 1.2) * py, 1.6 * px, (groundH - 1.4) * py); }
      else win(cx, s.h - groundH + 0.7, Math.min(1.2, bayW * 0.45), Math.max(1, groundH - 1.8), false);
    }
  }
  if (s.topGallery) {
    const gy = 0.7, gh = 1.6, n = Math.max(4, Math.round(s.w / 1.8));
    g.fillStyle = '#3a3a3a';
    for (let i = 0; i < n; i++) {
      const cx = ((i + 0.5) / n) * s.w, ww = (s.w / n) * 0.55;
      g.beginPath(); g.moveTo((cx - ww / 2) * px, (gy + gh) * py); g.lineTo((cx - ww / 2) * px, (gy + ww / 2) * py);
      g.arc(cx * px, (gy + ww / 2) * py, (ww / 2) * px, Math.PI, 0); g.lineTo((cx + ww / 2) * px, (gy + gh) * py); g.closePath(); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** Textura repetible de ladrillo visto (1 tile = `tile` metros). */
export function brickMaterial(base: string, mortar = '#6e4430', tile = 3): THREE.MeshLambertMaterial {
  const key = `brick:${base}:${mortar}:${tile}`;
  const hit = matCache.get(key);
  if (hit) return hit;
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = mortar; g.fillRect(0, 0, S, S);
  const col = new THREE.Color(base);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rows = 16, bh = S / rows;
  for (let r = 0; r < rows; r++) {
    const bw = S / 6, off = (r % 2) * bw / 2;
    for (let i = -1; i < 7; i++) {
      const k = 0.88 + rnd() * 0.24;
      g.fillStyle = `rgb(${Math.min(255, col.r * 255 * k) | 0},${Math.min(255, col.g * 255 * k) | 0},${Math.min(255, col.b * 255 * k) | 0})`;
      g.fillRect(i * bw + off + 1, r * bh + 1, bw - 2, bh - 2);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  t.repeat.set(1 / tile, 1 / tile);
  const m = new THREE.MeshLambertMaterial({ map: t });
  matCache.set(key, m);
  return m;
}
const matCache = new Map<string, THREE.MeshLambertMaterial>();
