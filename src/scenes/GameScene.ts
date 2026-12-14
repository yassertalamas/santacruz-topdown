import Phaser from 'phaser';
import { MapData } from '../map/MapData';
import { renderMap } from '../map/MapRenderer';
import { CollisionGrid } from '../map/Collision';
import { DebugOverlay } from './DebugOverlay';
import { Hud } from './Hud';
import { Player } from '../player/Player';

const ZOOM = 1.5;

export class GameScene extends Phaser.Scene {
  private map!: MapData;
  private player!: Player;
  private hud!: Hud;
  private debug!: DebugOverlay;

  constructor() {
    super('GameScene');
  }

  preload(): void {
    this.load.json('centro', 'data/centro.geojson');
  }

  create(): void {
    this.map = new MapData(this.cache.json.get('centro'));
    renderMap(this, this.map);

    const [px, py] = this.map.plazaCenter;
    this.add
      .text(px, py - 70, 'Plaza 24 de Septiembre', {
        fontFamily: 'sans-serif', fontSize: '22px', color: '#ffffff', stroke: '#1d3a12', strokeThickness: 5,
      })
      .setOrigin(0.5).setDepth(5);

    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.map.width, this.map.height);
    cam.setZoom(ZOOM);

    const collision = new CollisionGrid(this.map.buildings, this.map.width);
    this.player = new Player(this, px, py, collision, this.map);
    cam.startFollow(this.player.container, true, 0.15, 0.15);
    cam.roundPixels = true;

    this.hud = new Hud(this.map);
    this.debug = new DebugOverlay(this, collision);

    if (import.meta.env.DEV) (window as unknown as { __scene: GameScene }).__scene = this;

  }

  update(time: number, delta: number): void {
    this.player.update(delta);
    this.hud.update(time, this.player.x, this.player.y);
    this.debug.update(this.player.x, this.player.y);
  }
}
