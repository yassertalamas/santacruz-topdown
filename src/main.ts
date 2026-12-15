import { Game } from './game/Game';

new Game(document.getElementById('game')!).start().catch((e) => {
  document.getElementById('loading')!.textContent = `Error: ${e}`;
  throw e;
});
