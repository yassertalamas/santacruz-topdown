import { MapData, Polygon } from '../map/MapData';
import { COLORS } from '../map/config';

const PX_PER_M = 1; // resolución del mapa pre-renderizado
const SIZE = 240; // px en pantalla
const LOCAL_RADIUS = 140; // m visibles en la vista cercana
type Mode = 'local' | 'full' | 'off';

/** Minimapa 2D (norte arriba): vista cercana centrada en el jugador, mapa completo, u oculto (tecla M). */
export class Minimap {
  private readonly root = document.getElementById('minimap')!;
  private readonly canvas = document.getElementById('minicanvas') as HTMLCanvasElement;
  private readonly ctx = this.canvas.getContext('2d')!;
  private readonly base: HTMLCanvasElement;
  private mode: Mode = 'local';

  constructor(private readonly map: MapData) {
    this.base = this.renderBase();
    this.setMode('local');
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'KeyN' || e.repeat) return;
      this.setMode(this.mode === 'local' ? 'full' : this.mode === 'full' ? 'off' : 'local');
    });
  }

  private setMode(m: Mode): void {
    this.mode = m;
    this.root.classList.toggle('hidden', m === 'off');
    const w = SIZE;
    const h = m === 'full' ? Math.round((SIZE * this.map.height) / this.map.width) : SIZE;
    this.canvas.width = w; this.canvas.height = h;
  }

  /** Dibuja todo el mapa una sola vez (1 px = 1 m). */
  private renderBase(): HTMLCanvasElement {
    const m = this.map;
    const c = document.createElement('canvas');
    c.width = Math.ceil(m.width * PX_PER_M); c.height = Math.ceil(m.height * PX_PER_M);
    const g = c.getContext('2d')!;
    g.scale(PX_PER_M, PX_PER_M);
    g.fillStyle = COLORS.ground; g.fillRect(0, 0, m.width, m.height);
    g.lineJoin = 'round'; g.lineCap = 'round';
    const path = (pts: number[], close: boolean) => {
      g.beginPath(); g.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
      if (close) g.closePath();
    };
    const fill = (p: Polygon, color: string) => {
      path(p.pts, true);
      for (const h of p.holes ?? []) { g.moveTo(h[0], h[1]); for (let i = 2; i < h.length; i += 2) g.lineTo(h[i], h[i + 1]); g.closePath(); }
      g.fillStyle = color; g.fill('evenodd');
    };
    for (const p of m.parks) fill(p, COLORS.park);
    fill(m.plaza, COLORS.plaza);
    const roads = [...m.roads].sort((a, b) => a.width - b.width);
    for (const r of roads) {
      path(r.pts, false);
      g.strokeStyle = r.width < 4 ? COLORS.footway : '#d9d9d9';
      g.lineWidth = Math.max(r.width, 1.5);
      g.stroke();
    }
    for (const b of m.buildings) { fill(b, COLORS.building); path(b.pts, true); g.strokeStyle = COLORS.buildingEdge; g.lineWidth = 0.5; g.stroke(); }
    return c;
  }

  /** @param yaw hacia dónde mira la cámara (0 = norte; adelante = (-sin yaw, -cos yaw)) */
  update(x: number, z: number, yaw: number, markers: { x: number; z: number }[] = [], objetivo: { x: number; z: number; entrega: boolean } | null = null): void {
    if (this.mode === 'off') return;
    const g = this.ctx, W = this.canvas.width, H = this.canvas.height;
    g.clearRect(0, 0, W, H);
    let sx: number, sy: number; // posición del jugador en pantalla
    if (this.mode === 'local') {
      const side = LOCAL_RADIUS * 2 * PX_PER_M;
      const x0 = x * PX_PER_M - side / 2, y0 = z * PX_PER_M - side / 2;
      g.fillStyle = COLORS.ground; g.fillRect(0, 0, W, H);
      g.drawImage(this.base, x0, y0, side, side, 0, 0, W, H);
      sx = W / 2; sy = H / 2;
    } else {
      g.drawImage(this.base, 0, 0, W, H);
      sx = (x / this.map.width) * W; sy = (z / this.map.height) * H;
      // Plaza 24 de Septiembre marcada
      const [px, pz] = this.map.plazaCenter;
      g.fillStyle = '#fff'; g.strokeStyle = '#1d3a12'; g.lineWidth = 2;
      g.beginPath(); g.arc((px / this.map.width) * W, (pz / this.map.height) * H, 4, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    // Vehículos (cuadrito cian).
    g.fillStyle = '#19d3ff'; g.strokeStyle = '#003a4d'; g.lineWidth = 1.5;
    for (const m of markers) {
      const mx = this.mode === 'local' ? sx + (m.x - x) * PX_PER_M * (W / (LOCAL_RADIUS * 2 * PX_PER_M)) : (m.x / this.map.width) * W;
      const my = this.mode === 'local' ? sy + (m.z - z) * PX_PER_M * (H / (LOCAL_RADIUS * 2 * PX_PER_M)) : (m.z / this.map.height) * H;
      if (mx < 4 || my < 4 || mx > W - 4 || my > H - 4) continue;
      g.fillRect(mx - 4, my - 4, 8, 8); g.strokeRect(mx - 4, my - 4, 8, 8);
    }
    // Encargo (círculo amarillo = oferta, verde = entrega); fuera de la vista se queda en el borde para dar la dirección.
    if (objetivo) {
      const mx = this.mode === 'local' ? sx + (objetivo.x - x) * (W / (LOCAL_RADIUS * 2)) : (objetivo.x / this.map.width) * W;
      const my = this.mode === 'local' ? sy + (objetivo.z - z) * (H / (LOCAL_RADIUS * 2)) : (objetivo.z / this.map.height) * H;
      g.fillStyle = objetivo.entrega ? '#46e06a' : '#ffd23f'; g.strokeStyle = '#000'; g.lineWidth = 2;
      g.beginPath(); g.arc(Math.max(7, Math.min(W - 7, mx)), Math.max(7, Math.min(H - 7, my)), 5, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    // Flecha del jugador apuntando hacia donde mira la cámara.
    g.save();
    g.translate(sx, sy);
    g.rotate(-yaw);
    g.fillStyle = '#ff3b30'; g.strokeStyle = '#fff'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, -10); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath();
    g.fill(); g.stroke();
    g.restore();
    // Norte
    g.fillStyle = '#fff'; g.font = 'bold 12px sans-serif'; g.textAlign = 'center';
    g.strokeStyle = '#000'; g.lineWidth = 3; g.strokeText('N', W / 2, 13); g.fillText('N', W / 2, 13);
  }
}
