import { MapData } from '../map/MapData';
import { StreetFinder } from '../map/StreetFinder';
import { COLORS } from '../map/config';

const MINI_W = 260;

/** HUD en DOM: nombre de calle cercana y minimapa (tecla M). */
export class Hud {
  private readonly street: HTMLElement;
  private readonly mini: HTMLElement;
  private readonly dot: HTMLElement;
  private readonly finder: StreetFinder;
  private readonly scale: number;
  private lastCheck = 0;

  constructor(private readonly map: MapData) {
    this.finder = new StreetFinder(map);
    this.scale = MINI_W / map.width;

    this.street = document.getElementById('street')!;
    this.mini = document.getElementById('minimap')!;
    this.dot = document.getElementById('minidot')!;

    const canvas = document.getElementById('minicanvas') as HTMLCanvasElement;
    canvas.width = MINI_W;
    canvas.height = Math.ceil(map.height * this.scale);
    this.drawOverview(canvas.getContext('2d')!);

    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyM' && !e.repeat) this.mini.classList.toggle('hidden');
    });
  }

  update(time: number, px: number, py: number): void {
    this.dot.style.left = `${px * this.scale}px`;
    this.dot.style.top = `${py * this.scale}px`;
    if (time - this.lastCheck < 200) return;
    this.lastCheck = time;
    this.street.textContent = this.finder.nearest(px, py) ?? '—';
  }

  private drawOverview(ctx: CanvasRenderingContext2D): void {
    const k = this.scale;
    ctx.fillStyle = COLORS.ground;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.scale(k, k);
    ctx.lineJoin = 'round';
    const poly = (pts: number[]) => {
      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    };
    ctx.fillStyle = COLORS.park;
    for (const p of [...this.map.parks, this.map.plaza]) { poly(p.pts); ctx.fill(); }
    ctx.strokeStyle = '#c9c9c9';
    for (const r of this.map.roads) {
      if (r.width < 8) continue;
      poly(r.pts);
      ctx.lineWidth = Math.max(r.width, 2 / k);
      ctx.stroke();
    }
    ctx.fillStyle = COLORS.building;
    for (const b of this.map.buildings) { poly(b.pts); ctx.fill(); }
  }
}
