import Phaser from 'phaser';
import { MapData } from '../map/MapData';
import { renderMap } from '../map/MapRenderer';

const ZOOM = 1.5;

export class GameScene extends Phaser.Scene {
  private map!: MapData;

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
    cam.centerOn(px, py);

  }
}
