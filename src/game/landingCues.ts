import type { LandingZone } from '../types/game';

/**
 * Below this AGL under canopy the HUD says "hold to flare now", blinks and beeps once. The
 * flare is a held, 3 s energy pool, and from full flight a hold started between 2 and 3.5 m
 * lands soft, 4 m ok, 5 to 10 m hard and 15 m or higher crashes (probed 2026-12-22; hard
 * reaches 10 m since LANDING.hardMaxVerticalMps went from 5 to 7.5). Cueing at the top of the soft window leaves a normal 0.2 to 0.3 s reaction
 * (about 1 m of sink) inside it; landingCues.test.ts holds the cue height to a soft landing.
 */
export const FLARE_NOW_AGL_M = 3.5;
/** From here down to FLARE_NOW_AGL_M the HUD tells the player to wait for the flare cue. */
export const FLARE_READY_AGL_M = 40;

export type CueDevice = 'keyboard' | 'gamepad' | 'touch';

/** The canopy prompt for this height, or null above FLARE_READY_AGL_M. */
export function canopyPrompt(aglM: number, device: CueDevice): string | null {
  if (aglM >= FLARE_READY_AGL_M) return null;
  const key = device === 'touch' ? 'FLARE' : device === 'gamepad' ? 'A' : 'SPACE';
  return aglM < FLARE_NOW_AGL_M ? `HOLD ${key} NOW!` : `FLARE SOON: HOLD ${key} ON THE BEEP`;
}

/**
 * Tells a canopy pilot where the nearest landing ring is: a tester took the green ring for a
 * points checkpoint and did not know it was where to land (playtest note 25).
 * Distance is to the ring's edge, rounded to 10 m; direction is against the ground track.
 */
export function zoneHint(
  zones: readonly LandingZone[],
  x: number,
  z: number,
  velX: number,
  velZ: number,
): string | null {
  let best: LandingZone | null = null;
  let bestEdgeM = Infinity;
  for (const zone of zones) {
    const edgeM = Math.hypot(zone.centre.x - x, zone.centre.z - z) - zone.radiusM;
    if (edgeM < bestEdgeM) {
      best = zone;
      bestEdgeM = edgeM;
    }
  }
  if (!best) return null;
  if (bestEdgeM <= 0) return 'OVER THE RING: LAND HERE';
  const dx = best.centre.x - x;
  const dz = best.centre.z - z;
  const speed = Math.hypot(velX, velZ);
  let where = '';
  if (speed > 1) {
    // X east, Z south: a positive cross product of track and target means the ring is to the right.
    const cross = velX * dz - velZ * dx;
    const dot = velX * dx + velZ * dz;
    const angleDeg = (Math.atan2(cross, dot) * 180) / Math.PI;
    const a = Math.abs(angleDeg);
    where = a < 30 ? ' AHEAD' : a > 135 ? ' BEHIND' : angleDeg > 0 ? ' RIGHT' : ' LEFT';
  }
  return `LAND IN THE RING: ${Math.max(10, Math.round(bestEdgeM / 10) * 10)} M${where}`;
}
