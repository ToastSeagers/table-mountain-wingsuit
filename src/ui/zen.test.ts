import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { WingsuitFlightState } from '../flight/state';
import { EventBus } from '../core/EventBus';
import type { ScoreBreakdown } from '../game/Scoring';
import { Hud } from './Hud';
import type { RunOutcome } from '../game/RunController';
import { medalText, resultNote, tallyRows } from './ResultsScreen';

/** Just enough DOM for the HUD: Vitest runs in node and the project has no DOM library. */
class FakeEl {
  readonly classes = new Set<string>();
  readonly classList = {
    add: (c: string): void => void this.classes.add(c),
    remove: (c: string): void => void this.classes.delete(c),
    contains: (c: string): boolean => this.classes.has(c),
    toggle: (c: string, force?: boolean): boolean => {
      const on = force ?? !this.classes.has(c);
      if (on) this.classes.add(c);
      else this.classes.delete(c);
      return on;
    },
  };
  children: (FakeEl | string)[] = [];
  style: Record<string, string> = {};
  private text = '';
  set className(v: string) {
    this.classes.clear();
    for (const c of v.split(' ')) if (c) this.classes.add(c);
  }
  get textContent(): string {
    return this.text + this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join('');
  }
  set textContent(v: string) {
    this.text = v;
    this.children = [];
  }
  append(...n: (FakeEl | string)[]): void {
    this.children.push(...n);
  }
  appendChild(n: FakeEl): FakeEl {
    this.children.push(n);
    return n;
  }
  remove(): void {}
}

const g = globalThis as unknown as { document?: unknown };
beforeAll(() => {
  g.document = { createElement: (): FakeEl => new FakeEl() };
});
afterAll(() => {
  delete g.document;
});

const st = { airspeedMps: 50, aglM: 20, sinkMps: 15, glideRatio: 3, elapsedS: 20, phase: 'wingsuit' } as WingsuitFlightState;

interface HudParts {
  score: FakeEl;
  proximity: FakeEl;
  stamps: FakeEl;
  speed: FakeEl;
}

function fly(zen: boolean): { hud: Hud; parts: HudParts; stamped: boolean } {
  const hud = new Hud({ bus: new EventBus() });
  hud.zen = zen;
  hud.show();
  const info = { score: 100, proximity: 0.8, prompt: null, mouseHint: false };
  hud.render(st, info, 1 / 60);
  hud.render(st, { ...info, score: 400 }, 1 / 60);
  const stamped = hud.addStamp('NEAR MISS', 190);
  return { hud, parts: hud as unknown as HudParts, stamped };
}

describe('Zen mode on the HUD', () => {
  it('shows the score, proximity bar and stamps normally', () => {
    const { parts, stamped } = fly(false);
    expect(parts.score.classList.contains('on')).toBe(true);
    expect(parts.proximity.classList.contains('on')).toBe(true);
    expect(stamped).toBe(true);
    expect(parts.stamps.children.length).toBe(1);
  });

  it('hides the score, proximity bar and stamps and keeps the flight readouts', () => {
    const { parts, stamped } = fly(true);
    expect(parts.score.classList.contains('on')).toBe(false);
    expect(parts.proximity.classList.contains('on')).toBe(false);
    expect(stamped).toBe(false);
    expect(parts.stamps.children.length).toBe(0);
    expect(parts.speed.textContent).toBe('SPEED KM/H180');
  });
});

const b: ScoreBreakdown = {
  distanceM: 3010,
  airTimeS: 63.4,
  distanceScore: 3010,
  airTimeScore: 2536,
  proximityScore: 120,
  nearMissScore: 190,
  nearMissCount: 1,
  landingScore: 2400,
  bonuses: [],
  bonusScore: 600,
  total: 8856,
  landingZoneId: 'the-glen',
  surface: 'zone',
};

describe('Zen mode on the results tally', () => {
  it('counts every component normally', () => {
    const rows = tallyRows(b, false, 'The Glen');
    expect(rows.map((r) => r.points)).toEqual([3010, 2536, 120, 190, 2400, 600]);
    expect(rows.every((r) => r.text === undefined)).toBe(true);
  });

  it('shows the landing zone and air time only, with no points', () => {
    expect(tallyRows(b, true, 'The Glen')).toEqual([
      { label: 'LANDING ZONE', points: 0, text: 'THE GLEN' },
      { label: 'AIR TIME', points: 0, text: '63.4 S' },
    ]);
    expect(tallyRows({ ...b, surface: 'land' }, true, null)[0].text).toBe('NONE');
  });

  it('writes one short line per medal', () => {
    expect(medalText({ medal: 'gold', name: 'Glen pinpoint', metric: 'zoneDistanceM', value: 4.4, isNew: true })).toBe('GOLD  GLEN PINPOINT  4 M  NEW');
    expect(medalText({ medal: 'bronze', name: 'Clifton express', metric: 'flightTimeS', value: 75.04, isNew: false })).toBe('BRONZE  CLIFTON EXPRESS  75.0 S');
    expect(medalText({ medal: 'silver', name: 'Apostles traverse', metric: 'total', value: 8856, isNew: true })).toBe('SILVER  APOSTLES TRAVERSE  8,856  NEW');
  });
});

describe('landing cues on the HUD and results (playtest notes 25 and 26)', () => {
  it('blinks the flare prompt and shows the ring hint under canopy', () => {
    const hud = new Hud({ bus: new EventBus() });
    hud.show();
    const parts = hud as unknown as { prompt: FakeEl; zoneHint: FakeEl };
    const canopy = { ...st, phase: 'canopy', aglM: 3 } as WingsuitFlightState;
    hud.render(canopy, { score: 0, proximity: 0, prompt: 'HOLD SPACE NOW!', urgent: true, zoneHint: 'LAND IN THE RING: 120 M AHEAD', mouseHint: false }, 1 / 60);
    expect(parts.prompt.classList.contains('blink')).toBe(true);
    expect(parts.zoneHint.textContent).toBe('LAND IN THE RING: 120 M AHEAD');
    hud.render(canopy, { score: 0, proximity: 0, prompt: 'FLARE SOON: HOLD SPACE ON THE BEEP', mouseHint: false }, 1 / 60);
    expect(parts.prompt.classList.contains('blink')).toBe(false);
    expect(parts.zoneHint.textContent).toBe('');
  });

  it('says why a canopy touchdown crashed', () => {
    const o = (over: Partial<RunOutcome>): RunOutcome =>
      ({ reason: 'crashed', breakdown: b, landingClass: 'crash', lowPull: false, deployed: true, touchdown: { verticalMps: 2, forwardMps: 11 }, inWater: false, ...over }) as RunOutcome;
    expect(resultNote(o({}), false)).toBe('TOO FAST UNDER CANOPY. HOLD FLARE ON THE BEEP.');
    expect(resultNote(o({ deployed: false }), false)).toBe('HARD CUT TO BLACK. DISTANCE COUNTED HALF.');
    expect(resultNote(o({ lowPull: true }), true)).toBe('HARD CUT TO BLACK.');
    expect(resultNote(o({ reason: 'landed', landingClass: 'hard' }), false)).toBe('HARD LANDING. HOLD FLARE ON THE BEEP.');
  });
});
