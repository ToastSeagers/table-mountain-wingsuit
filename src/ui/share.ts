import type { Medal } from '../game/Challenges';
import type { LandingClass } from '../flight/state';
import type { EndReason } from '../game/RunController';

/** The live game, linked from every shared result. */
export const GAME_URL = 'https://toastseagers.github.io/table-mountain-wingsuit/';

export interface ShareContext {
  version: string;
  /** Exit name, with the line for exits that have several, e.g. `Lion's Head (Clifton)`. */
  exitName: string;
  total: number;
  reason: EndReason;
  landingClass: LandingClass | null;
  zoneName: string | null;
  nearMisses: number;
  /** Medals this run earned. */
  medals: { medal: Medal; name: string }[];
  /** Zen mode leaves out the score and everything that is points (near misses, medals). */
  zen: boolean;
  url: string;
}

function ending(c: ShareContext): string {
  switch (c.reason) {
    case 'water':
      return 'splashed down in the sea';
    case 'crashed':
      return 'wiped out';
    case 'out-of-bounds':
      return 'flew off the map';
    case 'landed': {
      const how = c.landingClass === 'soft' ? 'landed soft' : c.landingClass === 'hard' ? 'landed hard' : 'landed';
      return c.zoneName ? `${how} at ${c.zoneName}` : `${how} outside the zones`;
    }
  }
}

/**
 * One line for COPY RESULT, e.g.
 * `Table Mountain Wingsuit v0.2.0-alpha.7 · The Table · 8,045 · landed soft at The Glen · 2 near misses · gold: Glen pinpoint · https://...`.
 */
export function shareLine(c: ShareContext): string {
  const parts = [`Table Mountain Wingsuit v${c.version}`, c.exitName];
  if (!c.zen) parts.push(Math.round(c.total).toLocaleString('en-US'));
  parts.push(ending(c));
  if (!c.zen && c.nearMisses > 0) parts.push(`${c.nearMisses} near miss${c.nearMisses === 1 ? '' : 'es'}`);
  if (!c.zen && c.medals.length > 0) parts.push(c.medals.map((m) => `${m.medal}: ${m.name}`).join(', '));
  parts.push(c.url);
  return parts.join(' · ');
}
