import { describe, expect, it } from 'vitest';
import { GAME_URL, shareLine, type ShareContext } from './share';

const ctx: ShareContext = {
  version: '0.2.0-alpha.7',
  exitName: 'The Table',
  total: 8045,
  reason: 'landed',
  landingClass: 'soft',
  zoneName: 'The Glen',
  nearMisses: 2,
  medals: [{ medal: 'gold', name: 'Glen pinpoint' }],
  zen: false,
  url: GAME_URL,
};

describe('shareLine', () => {
  it('builds the one-line result', () => {
    expect(shareLine(ctx)).toBe(
      'Table Mountain Wingsuit v0.2.0-alpha.7 · The Table · 8,045 · landed soft at The Glen · 2 near misses · gold: Glen pinpoint · https://toastseagers.github.io/table-mountain-wingsuit/',
    );
  });

  it('leaves out the score, near misses and medals in Zen mode', () => {
    expect(shareLine({ ...ctx, zen: true })).toBe(
      'Table Mountain Wingsuit v0.2.0-alpha.7 · The Table · landed soft at The Glen · https://toastseagers.github.io/table-mountain-wingsuit/',
    );
  });

  it('says how the run ended', () => {
    const end = (c: Partial<ShareContext>): string => shareLine({ ...ctx, nearMisses: 0, medals: [], ...c }).split(' · ')[3];
    expect(end({ landingClass: 'ok' })).toBe('landed at The Glen');
    expect(end({ landingClass: 'hard', zoneName: null })).toBe('landed hard outside the zones');
    expect(end({ reason: 'crashed', landingClass: null })).toBe('wiped out');
    expect(end({ reason: 'water' })).toBe('splashed down in the sea');
    expect(end({ reason: 'out-of-bounds' })).toBe('flew off the map');
  });

  it('counts one near miss in the singular and lists several medals', () => {
    const line = shareLine({
      ...ctx,
      nearMisses: 1,
      medals: [
        { medal: 'silver', name: 'Beach landing' },
        { medal: 'bronze', name: 'Apostles traverse' },
      ],
    });
    expect(line).toContain(' · 1 near miss · silver: Beach landing, bronze: Apostles traverse · ');
  });
});
