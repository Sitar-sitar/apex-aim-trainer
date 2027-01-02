/**
 * Compute next fire cooldown preserving sub-frame overshoot during continuous firing
 * so effective RPM stays consistent across 60Hz, 144Hz, and 240Hz displays.
 *
 * @param currentCooldown Current fireCooldown (<= 0 when firing)
 * @param intervalSec Ideal shot interval in seconds (e.g. 60 / rpm)
 * @param isContinuous True when firing continuously (full-auto / burst follow-up)
 */
export function advanceFireCooldown(
  currentCooldown: number,
  intervalSec: number,
  isContinuous: boolean
): number {
  const safeInterval = Math.max(0.01, intervalSec);
  if (!isContinuous) {
    return safeInterval;
  }
  // Carry over negative sub-frame overshoot up to 1 interval so spikes never fire infinitely
  const carried = Math.max(-safeInterval, Math.min(0, currentCooldown));
  return Math.max(0.001, safeInterval + carried);
}
