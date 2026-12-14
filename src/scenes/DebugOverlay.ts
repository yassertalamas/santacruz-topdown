import Phaser from 'phaser';
import { CollisionGrid } from '../map/Collision';
import { RADIUS } from '../player/Player';

/** F1: dibuja encima del mapa los polígonos REALES de colisión y el círculo del jugador. */
export class DebugOverlay {
  private readonly g: Phaser.GameObjects.Graphics;
  private on = false;

  constructor(private readonly scene: Phaser.Scene, private readonly grid: CollisionGrid) {
    this.g = scene.add.graphics().setDepth(50).setVisible(false);
    scene.input.keyboard!.addCapture('F1');
    scene.input.keyboard!.on('keydown-F1', () => {
      this.on = !this.on;
      this.g.setVisible(this.on);
      if (!this.on) this.g.clear();
    });
  }

  update(px: number, py: number): void {
    if (!this.on) return;
    const v = this.scene.cameras.main.worldView;
    const g = this.g;
    g.clear();
    g.lineStyle(1.5, 0xff0000, 1);
    for (const p of this.grid.polygons) {
      if (p.maxX < v.x || p.minX > v.right || p.maxY < v.y || p.minY > v.bottom) continue;
      g.beginPath();
      g.moveTo(p.pts[0], p.pts[1]);
      for (let i = 2; i < p.pts.length; i += 2) g.lineTo(p.pts[i], p.pts[i + 1]);
      g.closePath();
      g.strokePath();
    }
    g.lineStyle(1.5, 0x00ffff, 1);
    g.strokeCircle(px, py, RADIUS);
  }
}
