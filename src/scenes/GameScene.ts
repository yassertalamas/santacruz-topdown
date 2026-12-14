import Phaser from 'phaser';

export class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
  }

  create(): void {
    this.add.text(20, 20, 'Santa Cruz Top-Down', { color: '#ffffff' });
  }
}
