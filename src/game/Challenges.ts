import challengesJson from '../../data/challenges.json';
import type { LandingClass } from '../flight/state';
import type { LandingZoneRegistry } from './LandingZoneRegistry';
import type { EndReason, RunOutcome } from './RunController';
import { DataError, root } from './validate';

const FILE = 'data/challenges.json';

export type Medal = 'bronze' | 'silver' | 'gold';
/** Worst to best, so a medal's index is its rank. */
export const MEDALS: readonly Medal[] = ['bronze', 'silver', 'gold'];
export type ChallengeLevel = 'easy' | 'medium' | 'hard';
export const CHALLENGE_LEVELS: readonly ChallengeLevel[] = ['easy', 'medium', 'hard'];

/**
 * What a challenge measures. Distance and time are better when lower; the rest when higher.
 * `zoneDistanceM` and `flightTimeS` need a `zoneId`: the run must land in that zone to count.
 */
export type ChallengeMetric = 'zoneDistanceM' | 'flightTimeS' | 'total' | 'proximity' | 'nearMisses' | 'airTimeS';
const METRICS: readonly ChallengeMetric[] = ['zoneDistanceM', 'flightTimeS', 'total', 'proximity', 'nearMisses', 'airTimeS'];
const LOWER_IS_BETTER: ReadonlySet<ChallengeMetric> = new Set(['zoneDistanceM', 'flightTimeS']);

export interface Challenge {
  id: string;
  exitId: string;
  name: string;
  level: ChallengeLevel;
  /** One short line for the exit-select card. */
  goal: string;
  metric: ChallengeMetric;
  /** The run must land (not crash, not water) in this zone. */
  zoneId: string | null;
  /** The run must earn this style bonus (an id from scoring-tuning.ts, e.g. 'gorge'). */
  bonus: string | null;
  thresholds: Record<Medal, number>;
  /** Gold is meant for a skilled human: the autopilot and a first flight do not get there. */
  goldSkilled: boolean;
}

export function lowerIsBetter(metric: ChallengeMetric): boolean {
  return LOWER_IS_BETTER.has(metric);
}

/** References the challenges may name; unknown ones fail the load rather than make a challenge impossible. */
export interface ChallengeRefs {
  exitIds: ReadonlySet<string>;
  zoneIds: ReadonlySet<string>;
  bonusIds: ReadonlySet<string>;
}

export function parseChallenges(json: unknown, refs?: ChallengeRefs, file: string = FILE): Challenge[] {
  const top = root(file, json);
  top.object();
  const seen = new Set<string>();
  return top
    .child('challenges')
    .array()
    .map((r): Challenge => {
      const id = r.child('id').string();
      if (seen.has(id)) throw new DataError(`${file}: ${r.path}.id: duplicate challenge id "${id}"`);
      seen.add(id);
      const exitId = r.child('exitId').string();
      const metric = r.child('metric').oneOf(METRICS);
      const zoneId = r.optional('zoneId')?.string() ?? null;
      const bonus = r.optional('bonus')?.string() ?? null;
      const t = r.child('thresholds');
      t.object();
      const thresholds = {
        bronze: t.child('bronze').number(0),
        silver: t.child('silver').number(0),
        gold: t.child('gold').number(0),
      };
      const sign = lowerIsBetter(metric) ? -1 : 1;
      if (!(sign * thresholds.silver > sign * thresholds.bronze && sign * thresholds.gold > sign * thresholds.silver)) {
        throw new DataError(`${file}: ${r.path}.thresholds: bronze, silver and gold must get strictly ${sign < 0 ? 'lower' : 'higher'}`);
      }
      if (lowerIsBetter(metric) && !zoneId) {
        throw new DataError(`${file}: ${r.path}: metric "${metric}" needs a zoneId`);
      }
      if (refs) {
        if (!refs.exitIds.has(exitId)) throw new DataError(`${file}: ${r.path}.exitId: unknown exit "${exitId}"`);
        if (zoneId && !refs.zoneIds.has(zoneId)) throw new DataError(`${file}: ${r.path}.zoneId: unknown zone "${zoneId}"`);
        if (bonus && !refs.bonusIds.has(bonus)) throw new DataError(`${file}: ${r.path}.bonus: unknown bonus "${bonus}"`);
      }
      const skilled = r.optional('goldSkilled');
      return {
        id,
        exitId,
        name: r.child('name').string(),
        level: r.child('level').oneOf(CHALLENGE_LEVELS),
        goal: r.child('goal').string(),
        metric,
        zoneId,
        bonus,
        thresholds,
        goldSkilled: skilled ? skilled.boolean() : false,
      };
    });
}

/** The facts of one finished run that challenges look at. Pure data, built from a RunOutcome. */
export interface RunFacts {
  reason: EndReason;
  landingZoneId: string | null;
  landingClass: LandingClass | null;
  /** Where the run ended, world metres. */
  endX: number;
  endZ: number;
  /** Exit to touchdown, seconds (wingsuit and canopy). */
  flightTimeS: number;
  airTimeS: number;
  total: number;
  /** Proximity plus near misses, as RunResult.proximityScore holds them. */
  proximity: number;
  nearMisses: number;
  bonusIds: readonly string[];
}

export function runFacts(out: RunOutcome): RunFacts {
  const r = out.result;
  const last = r.replay[r.replay.length - 1];
  return {
    reason: out.reason,
    landingZoneId: r.landingZoneId,
    landingClass: out.landingClass,
    endX: last?.p.x ?? 0,
    endZ: last?.p.z ?? 0,
    flightTimeS: last?.t ?? 0,
    airTimeS: out.breakdown.airTimeS,
    total: r.total,
    proximity: r.proximityScore,
    nearMisses: out.breakdown.nearMissCount,
    bonusIds: r.styleBonuses.map((b) => b.id),
  };
}

export interface ChallengeResult {
  challenge: Challenge;
  /** The measured value, or null when the run did not meet the challenge's conditions. */
  value: number | null;
  medal: Medal | null;
}

export function evaluateChallenge(ch: Challenge, f: RunFacts, zones: LandingZoneRegistry): ChallengeResult {
  const none = { challenge: ch, value: null, medal: null };
  if (ch.zoneId && !(f.reason === 'landed' && f.landingZoneId === ch.zoneId)) return none;
  if (ch.bonus && !f.bonusIds.includes(ch.bonus)) return none;
  let value: number;
  switch (ch.metric) {
    case 'zoneDistanceM': {
      const zone = ch.zoneId ? zones.get(ch.zoneId) : undefined;
      if (!zone) return none;
      value = zones.distanceTo(zone, f.endX, f.endZ);
      break;
    }
    case 'flightTimeS':
      value = f.flightTimeS;
      break;
    case 'total':
      value = f.total;
      break;
    case 'proximity':
      value = f.proximity;
      break;
    case 'nearMisses':
      value = f.nearMisses;
      break;
    case 'airTimeS':
      value = f.airTimeS;
      break;
  }
  const sign = lowerIsBetter(ch.metric) ? -1 : 1;
  let medal: Medal | null = null;
  for (const m of MEDALS) if (sign * value >= sign * ch.thresholds[m]) medal = m;
  return { challenge: ch, value, medal };
}

export type EarnedMedal = ChallengeResult & { medal: Medal; value: number };

/** True when `a` is a better medal than `b` (any medal beats none). */
export function betterMedal(a: Medal | null, b: Medal | null): boolean {
  return (a ? MEDALS.indexOf(a) : -1) > (b ? MEDALS.indexOf(b) : -1);
}

export class ChallengeRegistry {
  constructor(readonly challenges: readonly Challenge[]) {}

  static fromData(refs?: ChallengeRefs): ChallengeRegistry {
    return new ChallengeRegistry(parseChallenges(challengesJson, refs));
  }

  /** An exit's challenges, easy first. */
  forExit(exitId: string): Challenge[] {
    return this.challenges
      .filter((c) => c.exitId === exitId)
      .sort((a, b) => CHALLENGE_LEVELS.indexOf(a.level) - CHALLENGE_LEVELS.indexOf(b.level));
  }

  /** Every challenge of the exit that this run earned a medal in, easy first. */
  evaluate(exitId: string, facts: RunFacts, zones: LandingZoneRegistry): EarnedMedal[] {
    return this.forExit(exitId)
      .map((c) => evaluateChallenge(c, facts, zones))
      .filter((r): r is EarnedMedal => r.medal !== null);
  }
}
