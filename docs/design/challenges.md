# Challenges and medals

Owner: Stage 10. Data: `data/challenges.json`, loaded and checked by `src/game/Challenges.ts` (unknown exits, zones or bonuses, a missing zone for a distance or time goal, or tiers that do not improve stop the load). Research note 2.1: a flight sim needs a hook, and the lightest hook is a few named goals per exit with medals, not more physics.

## 1. Rules

- Three optional challenges per exit: one easy, one medium, one hard. Each has a bronze, silver and gold threshold.
- A challenge measures one thing the game already measures (the `metric`), with up to two conditions:
  - `zoneId`: the run must land (not crash, not splash down) in that zone.
  - `bonus`: the run must earn that style bonus (`docs/design/scoring.md` section 2).
- Metrics: `zoneDistanceM` (touchdown to the zone centre) and `flightTimeS` (exit to touchdown) are better when lower; `total`, `proximity` (proximity plus near misses, as `RunResult.proximityScore` holds them), `nearMisses` and `airTimeS` are better when higher.
- Medals are evaluated when the run ends. The best medal per challenge persists under `tmw.medals.v1`; a worse medal never replaces a better one.
- Medals never gate exit unlocks (`docs/design/exits.md` section 1 still decides those).
- Zen mode runs are out of competition: no medals and no high-score entry.
- `goldSkilled: true` marks a gold meant for a skilled human: neither the autopilot nor a first flight is expected to reach it.

## 2. Where they show

- **Exit select:** under the best score, one row per challenge with its best medal (G, S, B on gold, silver, bronze, or an empty slot) and the name; the selected card also shows each goal in one line.
- **Results:** after the tally finishes, one line per medal this run earned, e.g. `GOLD  GLEN PINPOINT  4 M  NEW` (`NEW` when it beats the stored best). No new screen.
- **Copy result:** the line lists the medals this run earned (`gold: Glen pinpoint`).

## 3. The nine challenges

Autopilot column: the best medal the headless autopilot reaches (`npx tsx tools/challenge-check.ts`, which flies every exit line toward every recommended or challenge zone; output in `docs/status/stage-10/challenge-check.txt`).

| Exit | Level | Challenge | Goal and metric | Bronze | Silver | Gold | Autopilot | Why these numbers |
|---|---|---|---|---|---|---|---|---|
| The Table | easy | Beach landing | land on Camps Bay Beach, distance to centre | 120 m | 60 m | 25 m | silver (31 m) | bronze is the zone's own 120 m radius: any landing on the beach counts, which a first flight with the autopilot's line does; 25 m is the inner fifth |
| The Table | medium | Apostles traverse | earn the Apostles bonus, total score | 6,000 | 8,500 | 11,000 (skilled) | bronze (7,634) | 6,000 is a beach run with the traverse; 8,500 needs a little proximity or a tidier landing; 11,000 is near the expert line (scoring.md section 5: 12,000 to 15,000) |
| The Table | hard | Glen pinpoint | land at The Glen, distance to centre | 25 m | 12 m | 5 m (skilled) | silver (8 m) | The Glen is a 60 m circle; bronze needs the inner 40 percent, gold a touchdown on the spot; the autopilot homes on the centre with a canopy spiral, which a person does not |
| Platteklip | easy | City field | land on Upper Orange Road field, distance to centre | 55 m | 30 m | 12 m | silver (26 m) | bronze is the zone's 55 m radius; Platteklip is the hardest exit, so its easy goal is simply landing where the blurb says |
| Platteklip | medium | Through the gorge | earn the gorge bonus, total score | 2,500 | 5,000 | 7,500 (skilled) | bronze (2,551) | the autopilot's UCT line passes the gorge box but lands short of any zone, 2,551; gorge plus a zone landing is about 5,000; 7,500 adds proximity in the gully |
| Platteklip | hard | Gully skimmer | proximity points (with near misses) | 400 | 1,000 | 2,000 (skilled) | none | Stage 9 measured about 87 points a second at 10 m in the gully: bronze is about 5 s low in it, gold a long low pass with near misses; open-slope skimming pays about 20 a second, so it does not get there |
| Lion's Head | easy | Clifton landing | land on Clifton Fourth Beach, distance to centre | 50 m | 25 m | 10 m | gold (7 m) | bronze is the zone's 50 m radius; the Clifton line is the one the autopilot and a first flight make |
| Lion's Head | medium | Clifton express | land on Clifton, exit to touchdown | 90 s | 72 s | 60 s (skilled) | bronze (75 s) | the autopilot's Clifton line takes 75 s, 31.8 s of it in the suit and the rest a canopy spiral over the zone; 60 s means a direct line, a pull near 150 m and no circling; estimated, not flown by a person |
| Lion's Head | hard | Close calls | near misses (within 6 m of terrain at 40 m/s or more) | 1 | 2 | 4 (skilled) | none | one pass is one near miss (scoring.md section 1b: re-arms after 20 m of clearance and 4 s), and Lion's Head is a short flight, so four is several deliberate passes |

The easy bronzes are all reached by the autopilot. Every hard challenge and every medium gold is for a person; the autopilot never flies low enough for proximity or near misses.

## 4. Adding or changing a challenge

Edit `data/challenges.json`, run `npm test` (the schema test checks one easy, one medium and one hard per exit and that every reference exists) and `npx tsx tools/challenge-check.ts`, and update the table above. Ids are the persistence keys: renaming one drops players' medals for it, so add a new id rather than reuse an old one for a different goal.
