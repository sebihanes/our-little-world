import Phaser from 'phaser';
import { TEX } from '../art/textures';
import { DEPTH } from '../depth';
import type { RGB } from '../time/worldClock';
import type { GameSystem, WorldContext } from './GameSystem';
import type { LightSource } from './LightRegistry';

/**
 * Dynamic lighting. Each frame a low-resolution light map is filled with the ambient colour
 * (sky, weather, interior) and every visible light is stamped into it additively; the map is
 * then multiplied over the world. A second, additive pass adds a soft bloom around lights.
 */

const RES = 2;
const MARGIN = 24;

function toHex([r, g, b]: RGB): number {
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
}

function mixRGB(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export class LightingSystem implements GameSystem {
  readonly id = 'lighting';
  private ctx!: WorldContext;
  private lightMap!: Phaser.GameObjects.RenderTexture;
  private bloom!: Phaser.GameObjects.RenderTexture;
  private stamp!: Phaser.GameObjects.Image;
  private flash = 0;
  private playerLights: LightSource[] = [];
  private removers: Array<() => void> = [];
  private readonly visible: Array<{ x: number; y: number; scale: number; color: number; k: number }> = [];

  create(ctx: WorldContext): void {
    this.ctx = ctx;
    const { scene } = ctx;
    this.allocate(32, 32);
    this.stamp = scene.make.image({ key: TEX.light, add: false }).setOrigin(0.5);
    this.stamp.setBlendMode(Phaser.BlendModes.ADD);

    // A soft personal light around each player so nobody gets lost at night.
    const own: LightSource = { x: 0, y: 0, radius: 54, color: 0xffe2b8, intensity: 0.75, seed: 1 };
    this.playerLights.push(own);
    this.removers.push(ctx.lights.addDynamic(own));
  }

  /**
   * (Re)creates the light buffers. Phaser render textures stop accepting draws after a
   * resize, so they are allocated with slack and only rebuilt when the view outgrows them.
   */
  private allocate(w: number, h: number): void {
    const { scene } = this.ctx;
    this.lightMap?.destroy();
    this.bloom?.destroy();
    this.lightMap = scene.add.renderTexture(0, 0, w, h).setOrigin(0).setDepth(DEPTH.light).setScale(RES);
    this.lightMap.setBlendMode(Phaser.BlendModes.MULTIPLY);
    this.bloom = scene.add.renderTexture(0, 0, w, h).setOrigin(0).setDepth(DEPTH.light + 1).setScale(RES);
    this.bloom.setBlendMode(Phaser.BlendModes.ADD);
    // smooth light falloff even though the world itself is drawn with crisp pixels
    this.lightMap.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.bloom.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
  }

  /** Lightning: briefly brighten everything. */
  strike(): void {
    this.flash = 1;
  }

  private ambient(): { color: RGB; lightScale: number; bloomScale: number } {
    const { env } = this.ctx;
    const { sky, weather, zone } = env;
    if (zone === 'cave') return { color: [104, 94, 150], lightScale: 1, bloomScale: 0.9 };
    if (zone === 'house') {
      const day: RGB = [255, 244, 226];
      const night: RGB = [120, 100, 132];
      return { color: mixRGB(day, night, Math.min(1, sky.darkness * 1.35)), lightScale: 1, bloomScale: 0.5 + sky.darkness * 0.5 };
    }
    let color = sky.ambient;
    if (weather.rain > 0 || weather.clouds > 0.5) {
      const grey: RGB = [color[0] * 0.72, color[1] * 0.76, color[2] * 0.88];
      color = mixRGB(color, grey, Math.min(1, weather.rain * 0.9 + Math.max(0, weather.clouds - 0.5) * 0.4));
    }
    const darkness = 1 - (color[0] * 0.3 + color[1] * 0.55 + color[2] * 0.15) / 255;
    // lights only start to matter once the sun is low; at golden hour they stay subtle
    const t = Math.max(0, Math.min(1, (darkness - 0.22) / 0.3));
    const s = t * t * (3 - 2 * t);
    return { color, lightScale: s, bloomScale: s };
  }

  update(time: number, delta: number): void {
    const { env, local } = this.ctx;

    // personal lights follow the players
    this.playerLights[0].x = local.sprite.x;
    this.playerLights[0].y = local.sprite.y - 10;

    let { color, lightScale, bloomScale } = this.ambient();
    if (this.flash > 0) {
      color = mixRGB(color, [255, 255, 255], this.flash);
      this.flash = Math.max(0, this.flash - delta / 260);
    }
    const active = color[0] < 252 || color[1] < 252 || color[2] < 252;
    this.lightMap.setVisible(active);
    this.bloom.setVisible(active && bloomScale > 0.05);
    if (!active) return;

    const view = env.view;
    const w = Math.ceil((view.width + MARGIN * 2) / RES);
    const h = Math.ceil((view.height + MARGIN * 2) / RES);
    if (this.lightMap.width < w || this.lightMap.height < h) {
      this.allocate(Math.ceil(w / 64) * 64 + 64, Math.ceil(h / 64) * 64 + 64);
      this.bloom.setVisible(bloomScale > 0.05);
    }
    const ox = Math.floor((view.x - MARGIN) / RES) * RES;
    const oy = Math.floor((view.y - MARGIN) / RES) * RES;
    this.lightMap.setPosition(ox, oy);
    this.bloom.setPosition(ox, oy);

    this.lightMap.clear();
    this.lightMap.fill(toHex(color), 1);
    this.bloom.clear();

    const t = time / 1000;
    const visible = this.visible;
    visible.length = 0;
    this.ctx.lights.forEachIn(view.x - MARGIN, view.y - MARGIN, view.width + MARGIN * 2, view.height + MARGIN * 2, (l) => {
      let k = l.intensity;
      if (l.flicker) k *= 0.82 + Math.sin(t * 9.3 + l.seed) * 0.08 + Math.sin(t * 23.7 + l.seed * 2) * 0.06;
      visible.push({ x: (l.x - ox) / RES, y: (l.y - oy) / RES, scale: (l.radius * 2) / 64 / RES, color: l.color, k });
    });

    // Pass 1: lights open holes of colour in the ambient darkness.
    this.lightMap.beginDraw();
    for (const l of visible) {
      this.stamp.setTint(l.color).setScale(l.scale).setAlpha(Math.min(1, l.k * lightScale));
      this.lightMap.batchDraw(this.stamp, l.x, l.y);
    }
    this.lightMap.endDraw();

    // Pass 2: a soft additive bloom around the brightest lights.
    if (this.bloom.visible && visible.length) {
      this.bloom.beginDraw();
      for (const l of visible) {
        this.stamp.setTint(l.color).setScale(l.scale * 0.55).setAlpha(Math.min(1, l.k * 0.32 * bloomScale));
        this.bloom.batchDraw(this.stamp, l.x, l.y);
      }
      this.bloom.endDraw();
    }
  }

  destroy(): void {
    this.removers.forEach((r) => r());
    this.lightMap.destroy();
    this.bloom.destroy();
    this.stamp.destroy();
  }
}
