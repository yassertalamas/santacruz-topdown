import Phaser from 'phaser';
import { CollisionGrid } from '../map/Collision';

export const RADIUS = 6;
const WALK_SPEED = 130; // px/s
const RUN_SPEED = 240;

/** Monigote top-down hecho con formas geométricas. Mira hacia +x en local. */
export class Player {
  readonly container: Phaser.GameObjects.Container;
  private readonly handL: Phaser.GameObjects.Arc;
  private readonly handR: Phaser.GameObjects.Arc;
  private readonly keys: {
    up: Phaser.Input.Keyboard.Key[]; down: Phaser.Input.Keyboard.Key[];
    left: Phaser.Input.Keyboard.Key[]; right: Phaser.Input.Keyboard.Key[];
    run: Phaser.Input.Keyboard.Key;
  };
  private walkPhase = 0;

  constructor(
    scene: Phaser.Scene,
    x: number, y: number,
    private readonly collision: CollisionGrid,
    private readonly bounds: { width: number; height: number },
  ) {
    const shadow = scene.add.ellipse(1, 2, 18, 22, 0x000000, 0.3);
    const body = scene.add.ellipse(0, 0, 9, 16, 0x2f6fb5).setStrokeStyle(1, 0x173a63);
    this.handL = scene.add.circle(0, -8, 2.6, 0xf1c27d);
    this.handR = scene.add.circle(0, 8, 2.6, 0xf1c27d);
    const head = scene.add.circle(0, 0, 4.8, 0x3b2a1e).setStrokeStyle(1, 0x000000);
    const nose = scene.add.triangle(5, 0, 0, -2, 0, 2, 3, 0, 0xf1c27d);
    this.container = scene.add.container(x, y, [shadow, body, this.handL, this.handR, head, nose]).setDepth(10);

    const kb = scene.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = {
      up: [kb.addKey(K.W), kb.addKey(K.UP)],
      down: [kb.addKey(K.S), kb.addKey(K.DOWN)],
      left: [kb.addKey(K.A), kb.addKey(K.LEFT)],
      right: [kb.addKey(K.D), kb.addKey(K.RIGHT)],
      run: kb.addKey(K.SHIFT),
    };
  }

  get x(): number { return this.container.x; }
  get y(): number { return this.container.y; }

  update(deltaMs: number): void {
    const dt = deltaMs / 1000;
    const down = (ks: Phaser.Input.Keyboard.Key[]) => (ks.some((k) => k.isDown) ? 1 : 0);
    const ix = down(this.keys.right) - down(this.keys.left);
    const iy = down(this.keys.down) - down(this.keys.up);

    if (ix === 0 && iy === 0) {
      this.walkPhase = 0;
      this.handL.y = -8; this.handR.y = 8; this.handL.x = this.handR.x = 0;
      return;
    }

    const running = this.keys.run.isDown;
    const speed = running ? RUN_SPEED : WALK_SPEED;
    const len = Math.hypot(ix, iy);
    const step = speed * dt;
    // Movimiento por ejes separados: permite deslizarse a lo largo de las paredes.
    const nx = this.clampX(this.x + (ix / len) * step);
    if (!this.collision.collides(nx, this.y, RADIUS)) this.container.x = nx;
    const ny = this.clampY(this.y + (iy / len) * step);
    if (!this.collision.collides(this.x, ny, RADIUS)) this.container.y = ny;

    // Rotar suavemente hacia donde camina.
    const target = Math.atan2(iy, ix);
    this.container.rotation = Phaser.Math.Angle.RotateTo(this.container.rotation, target, 0.35);

    // Balanceo de manos.
    this.walkPhase += dt * (running ? 16 : 10);
    const swing = Math.sin(this.walkPhase) * (running ? 5 : 3.5);
    this.handL.x = swing; this.handR.x = -swing;
  }

  private clampX(v: number): number { return Phaser.Math.Clamp(v, RADIUS, this.bounds.width - RADIUS); }
  private clampY(v: number): number { return Phaser.Math.Clamp(v, RADIUS, this.bounds.height - RADIUS); }
}
