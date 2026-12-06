import Phaser from 'phaser';
import type { GameNetwork } from './network';
import type { Economy } from './economy/Economy';
import type { Couple } from './economy/Couple';
import { BootScene } from './scenes/BootScene';
import { WorldScene } from './scenes/WorldScene';

export async function createGame(parent: HTMLElement, network: GameNetwork, economy?: Economy, couple?: Couple): Promise<Phaser.Game> {
  try {
    // Name tags are rendered with the pixel font; make sure it's ready first.
    await document.fonts.load('8px "Pixelify Sans"');
  } catch {
    // Fall back to the monospace font.
  }
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: '#3f6e3a',
    pixelArt: true,
    roundPixels: true,
    banner: false,
    disableContextMenu: true,
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: parent.clientWidth || window.innerWidth,
      height: parent.clientHeight || window.innerHeight,
    },
    physics: { default: 'arcade', arcade: { debug: false } },
    input: { activePointers: 3 },
    callbacks: {
      preBoot: (game) => {
        game.registry.set('network', network);
        if (economy) game.registry.set('economy', economy);
        if (couple) game.registry.set('couple', couple);
      },
    },
    scene: [BootScene, WorldScene],
  });
  if (import.meta.env.DEV) (window as unknown as { __game?: Phaser.Game }).__game = game;
  return game;
}
