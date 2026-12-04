import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { resetVirtualStick, virtualStick } from '../../game/input/virtualStick';

const RADIUS = 52;

function isTouchDevice(): boolean {
  return window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
}

/**
 * Floating thumbstick for phones: touch anywhere in the lower-left area, then drag.
 * Writes into the shared virtualStick which the game reads every frame.
 */
export function VirtualJoystick() {
  const [enabled] = useState(isTouchDevice);
  const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const pointerId = useRef<number | null>(null);

  useEffect(() => resetVirtualStick, []);

  if (!enabled) return null;

  const move = (clientX: number, clientY: number, o: { x: number; y: number }) => {
    let dx = clientX - o.x;
    let dy = clientY - o.y;
    const len = Math.hypot(dx, dy);
    if (len > RADIUS) {
      dx = (dx / len) * RADIUS;
      dy = (dy / len) * RADIUS;
    }
    setKnob({ x: dx, y: dy });
    virtualStick.x = dx / RADIUS;
    virtualStick.y = dy / RADIUS;
    virtualStick.active = true;
  };

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (pointerId.current !== null) return;
    pointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const o = { x: e.clientX, y: e.clientY };
    setOrigin(o);
    move(e.clientX, e.clientY, o);
  };

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerId.current || !origin) return;
    move(e.clientX, e.clientY, origin);
  };

  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerId.current) return;
    pointerId.current = null;
    setOrigin(null);
    setKnob({ x: 0, y: 0 });
    resetVirtualStick();
  };

  return (
    <div
      className="joystick-zone"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <div
        className={`joystick ${origin ? 'joystick--active' : ''}`}
        style={origin ? { left: origin.x, top: origin.y, position: 'fixed' } : undefined}
      >
        <div className="joystick__knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
      </div>
    </div>
  );
}
