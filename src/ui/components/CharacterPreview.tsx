import { useEffect, useMemo, useRef } from 'react';
import { buildCharacterSheet, FRAME_H, FRAME_W, frameRect } from '../../game/art/characterArt';
import type { Appearance, Direction } from '../../shared/types';

interface Props {
  appearance: Appearance;
  dir?: Direction;
  walking?: boolean;
  scale?: number;
  className?: string;
}

const WALK_CYCLE = [2, 3, 4, 5, 6, 7];

/** Renders the exact in-game sprite, scaled up with crisp pixels. */
export function CharacterPreview({ appearance, dir = 'down', walking = false, scale = 6, className }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sheet = useMemo(() => buildCharacterSheet(appearance), [appearance]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.imageSmoothingEnabled = false;
    let step = 0;
    const draw = () => {
      const col = walking ? WALK_CYCLE[step % WALK_CYCLE.length] : 0;
      const r = frameRect(dir, col);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(sheet, r.x, r.y, r.w, r.h, 0, 0, FRAME_W * scale, FRAME_H * scale);
    };
    draw();
    if (!walking) return;
    const id = window.setInterval(() => {
      step++;
      draw();
    }, 125);
    return () => window.clearInterval(id);
  }, [sheet, dir, walking, scale]);

  return (
    <canvas
      ref={canvasRef}
      className={`pixel-canvas ${className ?? ''}`}
      width={FRAME_W * scale}
      height={FRAME_H * scale}
      aria-hidden
    />
  );
}
