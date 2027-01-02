/**
 * Framerate-independent exponential damping (critically smooth across 60Hz-360Hz).
 */
export function damp(
  current: number,
  target: number,
  lambda: number,
  dt: number
): number {
  if (dt <= 0) return current;
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * Wrap radian angle into [-PI, PI].
 */
export function wrapAngleRad(angle: number): number {
  let r = angle;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}
