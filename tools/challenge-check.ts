// Flies every exit line headless with the Autopilot toward each recommended or challenge zone and
// prints the medal each challenge would get: which tiers a hands-off pilot reaches.
// Usage: npx tsx tools/challenge-check.ts [exitId]
import { fileURLToPath } from 'node:url';
import { Autopilot } from '../src/game/Autopilot';
import { ChallengeRegistry, evaluateChallenge, betterMedal, runFacts, type Medal, type RunFacts } from '../src/game/Challenges';
import { ExitRegistry } from '../src/game/ExitRegistry';
import { LandingZoneRegistry } from '../src/game/LandingZoneRegistry';
import { RunController } from '../src/game/RunController';
import { TriggerRegistry } from '../src/game/TriggerRegistry';
import { TerrainSamplerImpl } from '../src/world/TerrainSamplerImpl';
import type { FlightInput } from '../src/types/flight';

(globalThis as unknown as { __dirname: string }).__dirname = fileURLToPath(new URL('../src/world/terrain', import.meta.url));
const { loadFullStore } = await import('../src/world/terrain/testFixtures');
const terrain = new TerrainSamplerImpl(await loadFullStore());
const exits = ExitRegistry.fromData();
const zones = LandingZoneRegistry.fromData();
const triggers = TriggerRegistry.fromData();
const challenges = ChallengeRegistry.fromData();
const only = process.argv[2];

for (const exit of exits.exits) {
  if (only && exit.id !== only) continue;
  const list = challenges.forExit(exit.id);
  const zoneIds = [...new Set([...exit.recommendedLandingZones, ...list.flatMap((c) => (c.zoneId ? [c.zoneId] : []))])];
  const headings = exit.altHeadings.length ? exit.altHeadings.map((a) => a.headingDeg) : [exit.headingDeg];
  const flights: { label: string; facts: RunFacts }[] = [];
  for (const zid of zoneIds) {
    const zone = zones.get(zid);
    if (!zone) throw new Error(`zone ${zid}`);
    for (const h of headings) {
      const run = new RunController({ exit, headingDeg: h, terrain, zones, triggers });
      run.start();
      const ap = new Autopilot({ target: zone.centre });
      const input: FlightInput = { pitch: 0, roll: 0, yaw: 0, deploy: false, flare: false, brake: false };
      for (let i = 0; i < 120 * 400 && !run.ended; i++) {
        ap.update(run.state, input);
        run.step(1 / 120, input);
      }
      if (!run.outcome) continue;
      const f = runFacts(run.outcome);
      flights.push({ label: `h${h} -> ${zid}`, facts: f });
      console.log(
        `${exit.id} h${h} -> ${zid}: ${f.reason} ${f.landingClass ?? ''} zone=${f.landingZoneId} ` +
          `flight=${f.flightTimeS.toFixed(1)}s air=${f.airTimeS}s total=${f.total} prox=${f.proximity} nm=${f.nearMisses} bonuses=${f.bonusIds.join(',')}`,
      );
    }
  }
  for (const c of list) {
    let best: Medal | null = null;
    let bestValue: number | null = null;
    let from = '';
    for (const fl of flights) {
      const r = evaluateChallenge(c, fl.facts, zones);
      if (betterMedal(r.medal, best) || (best === null && bestValue === null && r.value !== null)) {
        best = r.medal;
        bestValue = r.value;
        from = fl.label;
      }
    }
    const t = c.thresholds;
    console.log(
      `  ${c.level.padEnd(6)} ${c.name.padEnd(20)} ${c.metric.padEnd(13)} B ${t.bronze} S ${t.silver} G ${t.gold}${c.goldSkilled ? ' (skilled)' : ''}` +
        `  autopilot: ${best ?? 'none'}${bestValue !== null ? ` (${bestValue.toFixed(1)}, ${from})` : ''}`,
    );
  }
}
