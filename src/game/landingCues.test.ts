import { describe, expect, it } from 'vitest';
import { lastFrame } from '../flight/metrics';
import { runScenario, stubScenario } from '../flight/scripting';
import type { LandingZone } from '../types/game';
import { canopyPrompt, FLARE_NOW_AGL_M, FLARE_READY_AGL_M, zoneHint } from './landingCues';

const ring: LandingZone = {
  id: 'r',
  name: 'Ring',
  centre: { x: 0, y: 0, z: 0 },
  radiusM: 50,
  surface: 'sand',
  difficulty: 1,
};

describe('landing cues', () => {
  it('holding the flare from the cue height lands soft', () => {
    const frames = runScenario(
      stubScenario('cue-flare', 240, (t, st, input) => {
        input.deploy = t >= 10;
        if (st.phase === 'canopy' && st.aglM < FLARE_NOW_AGL_M) input.flare = true;
      }),
    );
    const end = lastFrame(frames);
    expect(end.phase).toBe('landed');
    expect(end.landing).toBe('soft');
  });

  it('says wait, then hold now, per device', () => {
    expect(canopyPrompt(FLARE_READY_AGL_M + 1, 'keyboard')).toBeNull();
    expect(canopyPrompt(20, 'keyboard')).toBe('FLARE SOON: HOLD SPACE ON THE BEEP');
    expect(canopyPrompt(3, 'keyboard')).toBe('HOLD SPACE NOW!');
    expect(canopyPrompt(3, 'touch')).toBe('HOLD FLARE NOW!');
    expect(canopyPrompt(3, 'gamepad')).toBe('HOLD A NOW!');
  });

  it('points at the nearest ring against the ground track', () => {
    // Flying north (-Z) from 300 m south of the ring: ahead, 250 m to the edge.
    expect(zoneHint([ring], 0, 300, 0, -10)).toBe('LAND IN THE RING: 250 M AHEAD');
    // Flying east from the same spot: the ring is to the north, which is left.
    expect(zoneHint([ring], 0, 300, 10, 0)).toBe('LAND IN THE RING: 250 M LEFT');
    expect(zoneHint([ring], 0, 300, -10, 0)).toBe('LAND IN THE RING: 250 M RIGHT');
    expect(zoneHint([ring], 0, 300, 0, 10)).toBe('LAND IN THE RING: 250 M BEHIND');
    expect(zoneHint([ring], 10, 10, 0, -10)).toBe('OVER THE RING: LAND HERE');
    expect(zoneHint([], 0, 0, 0, 0)).toBeNull();
  });
});
