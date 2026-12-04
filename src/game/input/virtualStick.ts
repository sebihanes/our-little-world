/**
 * Shared state written by the React on-screen joystick and read by the game's
 * InputController. x/y are in [-1, 1]; magnitude is clamped to 1.
 */
export const virtualStick = {
  x: 0,
  y: 0,
  active: false,
};

export function resetVirtualStick(): void {
  virtualStick.x = 0;
  virtualStick.y = 0;
  virtualStick.active = false;
}
