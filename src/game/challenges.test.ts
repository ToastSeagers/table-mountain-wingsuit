import { describe, expect, it } from 'vitest';
import challengesJson from '../../data/challenges.json';
import { MemoryStore, Persistence } from '../core/Persistence';
import {
  betterMedal,
  CHALLENGE_LEVELS,
  ChallengeRegistry,
  evaluateChallenge,
  parseChallenges,
  runFacts,
  type Challenge,
  type RunFacts,
} from './Challenges';
import { ExitRegistry } from './ExitRegistry';
import { LandingZoneRegistry } from './LandingZoneRegistry';
import { Profile } from './Profile';
import type { RunOutcome } from './RunController';
import { SCORING } from './scoring-tuning';
import { DataError } from './validate';

const zones = LandingZoneRegistry.fromData();
const exits = ExitRegistry.fromData();
const refs = {
  exitIds: new Set(exits.exits.map((e) => e.id)),
  zoneIds: zones.ids(),
  bonusIds: new Set(Object.keys(SCORING.bonuses)),
};

const base = {
  id: 'c',
  exitId: 'the-table',
  level: 'easy',
  name: 'C',
  goal: 'g',
  metric: 'total',
  thresholds: { bronze: 1, silver: 2, gold: 3 },
};

const glen = zones.get('the-glen')!;
const facts = (over: Partial<RunFacts> = {}): RunFacts => ({
  reason: 'landed',
  landingZoneId: 'the-glen',
  landingClass: 'soft',
  endX: glen.centre.x + 8,
  endZ: glen.centre.z,
  flightTimeS: 90,
  airTimeS: 60,
  total: 8000,
  proximity: 300,
  nearMisses: 2,
  bonusIds: ['clean', 'apostles'],
  ...over,
});

const pinpoint: Challenge = parseChallenges({
  challenges: [{ ...base, metric: 'zoneDistanceM', zoneId: 'the-glen', thresholds: { bronze: 25, silver: 12, gold: 5 } }],
})[0];

describe('data/challenges.json', () => {
  const list = parseChallenges(challengesJson, refs);

  it('loads with every exit, zone and bonus it names known', () => {
    expect(list.length).toBe(9);
    expect(() => ChallengeRegistry.fromData(refs)).not.toThrow();
  });

  it('gives every exit one easy, one medium and one hard challenge', () => {
    const reg = new ChallengeRegistry(list);
    for (const e of exits.exits) expect(reg.forExit(e.id).map((c) => c.level)).toEqual(CHALLENGE_LEVELS);
  });

  it('keeps every easy bronze free of the skilled-only mark', () => {
    for (const c of list.filter((x) => x.level === 'easy')) expect(c.goldSkilled).toBe(false);
  });
});

describe('parseChallenges', () => {
  const bad = (c: object): (() => unknown) => () => parseChallenges({ challenges: [{ ...base, ...c }] }, refs);

  it('rejects thresholds that do not improve tier by tier', () => {
    expect(bad({ thresholds: { bronze: 3, silver: 2, gold: 1 } })).toThrow(/strictly higher/);
    expect(bad({ metric: 'zoneDistanceM', zoneId: 'the-glen', thresholds: { bronze: 5, silver: 12, gold: 25 } })).toThrow(/strictly lower/);
  });

  it('needs a zone for distance and time metrics', () => {
    expect(bad({ metric: 'flightTimeS', thresholds: { bronze: 90, silver: 70, gold: 60 } })).toThrow(/needs a zoneId/);
  });

  it('rejects unknown exits, zones, bonuses, metrics and duplicate ids', () => {
    expect(bad({ exitId: 'nope' })).toThrow(/unknown exit/);
    expect(bad({ zoneId: 'nope' })).toThrow(/unknown zone/);
    expect(bad({ bonus: 'nope' })).toThrow(/unknown bonus/);
    expect(bad({ metric: 'style' })).toThrow(DataError);
    expect(bad({ goldSkilled: 'yes' })).toThrow(/true or false/);
    expect(() => parseChallenges({ challenges: [base, base] })).toThrow(/duplicate/);
  });
});

describe('evaluateChallenge', () => {
  it('measures the touchdown distance to the zone centre, lower is better', () => {
    expect(evaluateChallenge(pinpoint, facts(), zones)).toMatchObject({ medal: 'silver', value: 8 });
    expect(evaluateChallenge(pinpoint, facts({ endX: glen.centre.x + 3 }), zones).medal).toBe('gold');
    expect(evaluateChallenge(pinpoint, facts({ endX: glen.centre.x + 40 }), zones)).toMatchObject({ medal: null, value: 40 });
  });

  it('needs a landing in the named zone: a crash, splash or other zone earns nothing', () => {
    expect(evaluateChallenge(pinpoint, facts({ reason: 'crashed' }), zones)).toMatchObject({ medal: null, value: null });
    expect(evaluateChallenge(pinpoint, facts({ reason: 'water' }), zones).medal).toBeNull();
    expect(evaluateChallenge(pinpoint, facts({ landingZoneId: 'clifton' }), zones).medal).toBeNull();
  });

  it('needs the named bonus', () => {
    const [c] = parseChallenges({ challenges: [{ ...base, bonus: 'apostles', thresholds: { bronze: 6000, silver: 8500, gold: 11000 } }] });
    expect(evaluateChallenge(c, facts(), zones).medal).toBe('bronze');
    expect(evaluateChallenge(c, facts({ bonusIds: ['clean'] }), zones).medal).toBeNull();
  });

  it('counts score metrics on any run, crashes included, and times against the clock', () => {
    const [nm, time] = parseChallenges({
      challenges: [
        { ...base, id: 'a', metric: 'nearMisses', thresholds: { bronze: 1, silver: 2, gold: 4 } },
        { ...base, id: 'b', metric: 'flightTimeS', zoneId: 'the-glen', thresholds: { bronze: 90, silver: 72, gold: 60 } },
      ],
    });
    expect(evaluateChallenge(nm, facts({ reason: 'crashed', nearMisses: 2 }), zones).medal).toBe('silver');
    expect(evaluateChallenge(time, facts({ flightTimeS: 90 }), zones).medal).toBe('bronze');
    expect(evaluateChallenge(time, facts({ flightTimeS: 59.9 }), zones).medal).toBe('gold');
    expect(evaluateChallenge(time, facts({ flightTimeS: 91 }), zones).medal).toBeNull();
  });

  it('lists only the challenges a run earned, easy first', () => {
    const reg = ChallengeRegistry.fromData(refs);
    const won = reg.evaluate('the-table', facts(), zones).map((r) => [r.challenge.id, r.medal]);
    expect(won).toEqual([
      ['table-apostles', 'bronze'],
      ['table-glen', 'silver'],
    ]);
  });
});

describe('runFacts', () => {
  it('reads the touchdown point and flight time from the last replay frame', () => {
    const out = {
      reason: 'landed',
      landingClass: 'ok',
      breakdown: { airTimeS: 42.5, nearMissCount: 3 },
      result: {
        landingZoneId: 'clifton',
        total: 5000,
        proximityScore: 640,
        styleBonuses: [{ id: 'late', label: 'LATE PULL', points: 400 }],
        replay: [
          { t: 0, p: { x: 0, y: 600, z: 0 }, q: { x: 0, y: 0, z: 0, w: 1 }, phase: 'freefall' },
          { t: 75.2, p: { x: -3276, y: 2, z: -1003 }, q: { x: 0, y: 0, z: 0, w: 1 }, phase: 'landed' },
        ],
      },
    } as unknown as RunOutcome;
    expect(runFacts(out)).toEqual({
      reason: 'landed',
      landingZoneId: 'clifton',
      landingClass: 'ok',
      endX: -3276,
      endZ: -1003,
      flightTimeS: 75.2,
      airTimeS: 42.5,
      total: 5000,
      proximity: 640,
      nearMisses: 3,
      bonusIds: ['late'],
    });
  });
});

describe('medal persistence', () => {
  it('keeps the best medal per challenge across reloads and never downgrades', () => {
    const store = new MemoryStore();
    const p = new Profile(new Persistence(store));
    expect(p.medal('table-glen')).toBeNull();
    expect(p.offerMedal('table-glen', 'silver')).toBe(true);
    expect(p.offerMedal('table-glen', 'bronze')).toBe(false);
    expect(p.offerMedal('table-glen', 'silver')).toBe(false);
    expect(p.offerMedal('table-beach', 'gold')).toBe(true);
    const again = new Profile(new Persistence(store));
    expect(again.medal('table-glen')).toBe('silver');
    expect(again.medal('table-beach')).toBe('gold');
    expect(store.getItem('tmw.medals.v1')).toBe('{"table-glen":"silver","table-beach":"gold"}');
  });

  it('drops corrupt or unknown entries instead of failing', () => {
    const store = new MemoryStore();
    store.setItem('tmw.medals.v1', '{"a":"platinum","b":"gold","c":3}');
    expect(new Profile(new Persistence(store)).medal('b')).toBe('gold');
    expect(new Profile(new Persistence(store)).medal('a')).toBeNull();
    store.setItem('tmw.medals.v1', 'not json');
    expect(new Profile(new Persistence(store)).medal('b')).toBeNull();
  });

  it('ranks medals', () => {
    expect(betterMedal('gold', 'silver')).toBe(true);
    expect(betterMedal('bronze', null)).toBe(true);
    expect(betterMedal(null, 'bronze')).toBe(false);
    expect(betterMedal('silver', 'silver')).toBe(false);
  });
});
