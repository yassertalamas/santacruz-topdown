import Phaser from 'phaser';
import { CHUNK_SIZE, COLORS } from './config';
import { MapData, Polygon } from './MapData';

/**
 * Pre-renderiza el mapa en texturas (chunks) con Canvas 2D una sola vez.
 * En ejecución solo se dibujan sprites estáticos: coste por frame mínimo.
 */
export function renderMap(scene: Phaser.Scene, map: MapData): void {
  const cols = Math.ceil(map.width / CHUNK_SIZE);
  const rows = Math.ceil(map.height / CHUNK_SIZE);

  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const ox = cx * CHUNK_SIZE, oy = cy * CHUNK_SIZE;
      const w = Math.min(CHUNK_SIZE, map.width - ox);
      const h = Math.min(CHUNK_SIZE, map.height - oy);
      const key = `chunk_${cx}_${cy}`;
      const tex = scene.textures.createCanvas(key, w, h);
      if (!tex) continue;
      drawChunk(tex.getContext(), map, ox, oy, w, h);
      tex.refresh();
      scene.add.image(ox, oy, key).setOrigin(0, 0).setDepth(0);
    }
  }
}

function drawChunk(ctx: CanvasRenderingContext2D, map: MapData, ox: number, oy: number, w: number, h: number): void {
  const margin = 40; // para que anchos de calle cruzando bordes de chunk no se corten
  const inView = (p: { minX: number; minY: number; maxX: number; maxY: number }) =>
    p.maxX + margin >= ox && p.minX - margin <= ox + w && p.maxY + margin >= oy && p.minY - margin <= oy + h;

  ctx.fillStyle = COLORS.ground;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.translate(-ox, -oy);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const path = (pts: number[], close: boolean) => {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    if (close) ctx.closePath();
  };
  const fillPoly = (p: Polygon, fill: string, edge: string, lw: number) => {
    path(p.pts, true);
    for (const h of p.holes ?? []) {
      ctx.moveTo(h[0], h[1]);
      for (let i = 2; i < h.length; i += 2) ctx.lineTo(h[i], h[i + 1]);
      ctx.closePath();
    }
    ctx.fillStyle = fill; ctx.fill('evenodd');
    ctx.strokeStyle = edge; ctx.lineWidth = lw; ctx.stroke();
  };

  for (const p of map.parks) if (inView(p)) fillPoly(p, COLORS.park, COLORS.park, 1);
  if (inView(map.plaza)) fillPoly(map.plaza, COLORS.plaza, COLORS.plazaEdge, 3);

  // Calles visibles en este chunk, ordenadas de menor a mayor ancho (las grandes quedan encima).
  const roads = map.roads
    .filter((r) => {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (let i = 0; i < r.pts.length; i += 2) {
        minX = Math.min(minX, r.pts[i]); maxX = Math.max(maxX, r.pts[i]);
        minY = Math.min(minY, r.pts[i + 1]); maxY = Math.max(maxY, r.pts[i + 1]);
      }
      return inView({ minX: minX - r.width, minY: minY - r.width, maxX: maxX + r.width, maxY: maxY + r.width });
    })
    .sort((a, b) => a.width - b.width);

  // Primero todos los bordes, luego los rellenos: las intersecciones se funden.
  for (const r of roads) {
    if (r.width < 8) continue; // senderos sin borde
    path(r.pts, false);
    ctx.strokeStyle = COLORS.roadCasing; ctx.lineWidth = r.width + 3; ctx.stroke();
  }
  for (const r of roads) {
    path(r.pts, false);
    ctx.strokeStyle = r.width < 8 ? COLORS.footway : r.width < 14 ? COLORS.roadMinor : COLORS.road;
    ctx.lineWidth = r.width; ctx.stroke();
  }

  for (const b of map.buildings) if (inView(b)) fillPoly(b, COLORS.building, COLORS.buildingEdge, 1.5);

  ctx.restore();
}
