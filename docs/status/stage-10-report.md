# Stage 10 report — Challenges, Zen mode and Copy result

**Agent:** Stage 10 engineer (challenges, Zen, share) · **Model/effort:** Opus 5.5 / high, auto mode · **Branch:** stage-10-challenges-zen-share · **Date:** 2026-12-22

## What was built

- **Per-exit challenges as data.** [data/challenges.json](../../data/challenges.json) holds nine challenges, three per exit (easy, medium, hard), each with bronze, silver and gold thresholds. [Challenges.ts](../../src/game/Challenges.ts) parses and validates them like the other data files (unknown exit, zone or bonus, a distance or time goal with no zone, tiers that do not improve: the load fails with the file and path), turns a `RunOutcome` into plain `RunFacts`, and evaluates a medal per challenge. Six metrics, all things the game already measured: distance to a zone centre, exit-to-touchdown time, total, proximity (with near misses), near-miss count, air time; optional conditions: land in a named zone, earn a named style bonus. `goldSkilled` marks golds meant for a skilled human.
- **Medal persistence.** [Profile.ts](../../src/game/Profile.ts) keeps the best medal per challenge under `tmw.medals.v1` (`medal`, `offerMedal`); a worse medal never replaces a better one, corrupt or unknown entries are dropped. Medals never touch unlocks.
- **Exit-select card.** [ExitSelectScreen.ts](../../src/ui/ExitSelectScreen.ts): under BEST, one row per challenge with a medal chip (G, S, B, or an empty slot) and the name; the selected card also shows each goal in one line.
- **Results.** [ResultsScreen.ts](../../src/ui/ResultsScreen.ts): after the tally finishes, one line per medal earned (`SILVER  BEACH LANDING  31 M  NEW`), with the stamp sound. No new screen.
- **Zen mode.** `Settings.zenMode` ([Settings.ts](../../src/core/Settings.ts)), a ZEN MODE (NO SCORE) row in Settings. One flag: the [Hud](../../src/ui/Hud.ts) reads it (`hud.zen`: no running score, no proximity bar, `addStamp` shows nothing and returns false so the Game skips the stamp sound), the results read it (`tallyRows(b, zen, zone)`: exit, LANDING ZONE and AIR TIME only, no points, no medal lines, no NEW HIGH SCORE), and the Game reads it once at the end of the run (no high-score entry, no medals).
- **Copy result.** A COPY RESULT item beside FEEDBACK on every results panel. The line comes from a pure [shareLine](../../src/ui/share.ts) (`Table Mountain Wingsuit v0.2.0-alpha.6 · The Table · 7,634 · landed soft at Camps Bay Beach · silver: Beach landing, bronze: Apostles traverse · https://toastseagers.github.io/table-mountain-wingsuit/`); Zen leaves out the score, near misses and medals. `navigator.clipboard.writeText` shows `COPIED` for 2 s; when there is no clipboard or it refuses, the panel shows `COPY THIS LINE:` and the line, selected and selectable by hand.
- **Probe and docs.** [tools/challenge-check.ts](../../tools/challenge-check.ts) flies every exit line toward every recommended or challenge zone with the autopilot and prints the medal each challenge gets; [docs/design/challenges.md](../design/challenges.md) has the rules, the table and the reason for every threshold; pointers in `exits.md` and `scoring.md`; the brief is [10-challenges-zen-share.md](../agents/10-challenges-zen-share.md).

## How to run and verify

```
npm test                                   # 41 files, 327 tests
npm run lint && npm run typecheck && npm run build
npx tsx tools/challenge-check.ts           # autopilot medals per challenge (output in docs/status/stage-10/challenge-check.txt)
npm run dev                                # then ?dev=1 and __tmw.fly('the-table', true) in the console
```

What the Orchestrator should see: fly The Table with the autopilot; after the tally, `SILVER BEACH LANDING 31 M NEW` and `BRONZE APOSTLES TRAVERSE 7,634 NEW`; CHANGE EXIT shows S and B chips on The Table's card. COPY RESULT in the in-app browser pane shows the fallback (the pane denies `clipboard-write`); in a normal Chrome tab it shows `COPIED`. Settings → ZEN MODE ON, fly again: no score, bar or stamps in flight, results show LANDING ZONE and AIR TIME only, no NEW HIGH SCORE, medals unchanged.

## Gate results

- [x] Branch `stage-10-challenges-zen-share` pushed.
- [x] Tests: [challenges.test.ts](../../src/game/challenges.test.ts) (15: the real data file loads with every reference known, one easy, medium and hard per exit, no skilled-only easy; parser rejects bad tiers, missing zones, unknown references, duplicates; evaluation for distance, zone conditions, crash and water, bonus condition, time and count metrics; `runFacts`; medal persistence, no downgrade, corrupt data), [zen.test.ts](../../src/ui/zen.test.ts) (5: HUD with and without Zen on a minimal fake DOM, tally rows with and without Zen, medal lines), [share.test.ts](../../src/ui/share.test.ts) (4), `core.test.ts` (Zen setting persists, old saves default off). `npm test` 327 passing, lint, typecheck and build green. One run, the first after the browser session, reported one file failed with 4 tests skipped; it did not reproduce in the next five runs and the failing file was not captured; the dev server and browser were running at the time.
- [x] This report, with the challenge table and screenshots below.
- [x] One line appended to `docs/status/STATUS.md`.

### Challenge table

Autopilot column from `tools/challenge-check.ts` (headless, real DEM, autopilot with its default options toward each zone; best result across lines). Reasons per threshold are in [challenges.md](../design/challenges.md) section 3.

| Exit | Level | Challenge | Metric | Bronze | Silver | Gold | Autopilot reaches |
|---|---|---|---|---|---|---|---|
| The Table | easy | Beach landing | land Camps Bay Beach, m from centre | 120 | 60 | 25 | bronze, silver (31 m) |
| The Table | medium | Apostles traverse | Apostles bonus, total | 6,000 | 8,500 | 11,000 (skilled) | bronze (7,634) |
| The Table | hard | Glen pinpoint | land The Glen, m from centre | 25 | 12 | 5 (skilled) | bronze, silver (8 m) |
| Platteklip | easy | City field | land Upper Orange, m from centre | 55 | 30 | 12 | bronze, silver (26 m) |
| Platteklip | medium | Through the gorge | gorge bonus, total | 2,500 | 5,000 | 7,500 (skilled) | bronze (2,551) |
| Platteklip | hard | Gully skimmer | proximity with near misses | 400 | 1,000 | 2,000 (skilled) | none |
| Lion's Head | easy | Clifton landing | land Clifton, m from centre | 50 | 25 | 10 | all three (7 m) |
| Lion's Head | medium | Clifton express | land Clifton, s exit to touchdown | 90 | 72 | 60 (skilled) | bronze (75 s) |
| Lion's Head | hard | Close calls | near misses | 1 | 2 | 4 (skilled) | none |

Every easy bronze is reached by the autopilot. The in-game autopilot (`?auto=1`) deploys at 45 m and lands a little differently from the probe's default (Platteklip City field came out bronze in the browser, silver headless).

### Screenshots (in [stage-10/](stage-10/))

| What | File | Notes |
|---|---|---|
| Exit select with medals | [exit-select-medals-1024x768.jpg](stage-10/exit-select-medals-1024x768.jpg) | medals from real autopilot flights: The Table silver and bronze, Platteklip bronze; selected card shows goals |
| Exit select, touch layout | [exit-select-touch-812x375.jpg](stage-10/exit-select-touch-812x375.jpg) | emulated phone, `?touch=1` |
| Results awarding medals | [results-medals-1024x768.jpg](stage-10/results-medals-1024x768.jpg) | The Table, two medal lines with NEW, COPY RESULT beside FEEDBACK |
| COPIED confirmation | [copied-1024x768.jpg](stage-10/copied-1024x768.jpg) | the pane denies `clipboard-write`, so `navigator.clipboard.writeText` was stubbed to resolve for this shot; the line it received was checked to be the share line |
| Clipboard refused (fallback) | [copy-refused-fallback-1024x768.jpg](stage-10/copy-refused-fallback-1024x768.jpg) | the real pane: `NotAllowedError`, line shown and selected |
| Zen mode results | [zen-results-touch-812x375.jpg](stage-10/zen-results-touch-812x375.jpg) | LANDING ZONE and AIR TIME only, no NEW HIGH SCORE on a run that qualified, medals unchanged in storage |
| Zen mode in flight | [zen-hud-touch-812x375.jpg](stage-10/zen-hud-touch-812x375.jpg) | 33 s into The Table with the Apostles bonus earned: no score, bar or stamp |
| Zen copy fallback | [zen-copy-fallback-touch-812x375.jpg](stage-10/zen-copy-fallback-touch-812x375.jpg) | the Zen line has no score |
| Settings toggle on touch | [settings-zen-touch-812x375.jpg](stage-10/settings-zen-touch-812x375.jpg) | the row measures 44 px and toggles by tap; persisted in `tmw.settings.v1` |

Browser checks ran in the in-app pane (visible, 55 to 60 fps on desktop), flights driven by `__tmw.fly` and `__tmw.advance`; no console errors.

## Interface or shared-file changes

- `src/core/Settings.ts`: new `zenMode` field (default off; old saves load with it off). `src/core/core.test.ts`: one test.
- `src/game/validate.ts`: `Reader.boolean()` for `goldSkilled`.
- `src/game/Game.ts`: challenge registry, medals and Zen at the end of a run, results view and share line, `hud.zen` from settings, stamp sound only when the HUD shows the stamp.
- `src/ui/SettingsScreen.ts`: ZEN MODE row; the GAMEPAD row is now found by label instead of index 8, since the new row shifted it.
- `src/ui/ResultsScreen.ts`: `present` takes a `ResultsView` (exit name, zone, qualifies, zen, medals, share text) instead of `(exitName, qualifies)`.
- `src/ui/ui.css`: card challenge rows and medal chips, medal lines, copy note and fallback.
- `src/types/`, `src/flight/`: untouched. No exit or landing zone moved. No new dependency. `RunResult` unchanged; challenge facts come from `RunOutcome` and the last replay frame.

## Tuning changes

No existing constant changed. New values, each with its reason in [challenges.md](../design/challenges.md) section 3 or beside it in code:

| constant | old | new | why |
|---|---|---|---|
| challenge thresholds (9 challenges, 27 values) | none | table above | easy bronzes at the zone radius so any landing counts; golds for the skilled marked; score golds below the 15,000 expert target |
| `COPIED_SHOW_S` (ResultsScreen) | none | 2 s | long enough to read on a phone, gone before the next tap |
| `GAME_URL` (share.ts) | none | the GitHub Pages URL | the line is shared off-site, so it links the live game rather than `location`, which may be localhost or an in-app wrapper |

## Known issues and deferred items

- **Clifton express gold (60 s) and every hard tier are estimates**, not flown by a person; the autopilot cannot pull late or skim. A human pass on Lion's Head and the Platteklip gully should confirm or move them. Owner or next balance pass.
- **Real clipboard success was not seen in a browser this stage**: the in-app pane denies `clipboard-write`, so the COPIED path was shown with a stubbed `writeText`. A tap of COPY RESULT on a phone (Chrome and Safari) and in a WhatsApp or Instagram in-app browser is the check. Owner.
- **The share line says v0.2.0-alpha.6** until the Orchestrator bumps the version at release; nothing in this branch bumps it.
- **On a 1024x768 desktop the cards column scrolls** to reach Lion's Head's challenge rows, and the results panel scrolls when the clipboard fallback is open on a short phone; both panels already scroll.
- **Zen applies to the exit-select card only by omission**: BEST and medals still show there, since they are the player's record rather than score pressure in flight.
- Leaving a hover-capable pointer over the results menu while the copy note opens shifts the highlighted item (the menu moves under the pointer); harmless.

## Decisions made

- **Challenge mix per exit:** a zone landing for every easy (the zone radius is bronze, so a first landing earns it), a bonus-plus-score medium on The Table and Platteklip, a time limit on Lion's Head, and proximity or near-miss hards. UCT fields and Sea Point were not used: the autopilot cannot reach them and no one has shown a person can.
- **A run must land in the named zone** for distance and time challenges (a crash, a splash or another zone earns nothing); score, proximity, near-miss and air-time challenges count on any run, crashes included, as the tally does.
- **Proximity challenges use `RunResult.proximityScore`** (proximity plus near misses), the same number the tally shows split.
- **Zen runs earn no medals and skip high-score entry**; their best-run replay is still offered for the attract mode, and unlocks still count.
- **Zen hides all points stamps**, not only near misses: style bonus stamps carry points too.
- **Medal lines appear when the tally finishes**, as its payoff, not while it counts.
- **COPY RESULT is on every results panel**, Zen included, and handled inside the results screen; the clipboard call runs in the press handler so it has the user gesture.
- **The exit name in the share line carries the line** for exits with several (`Lion's Head (Clifton)`).
- **HUD Zen test uses a 40-line fake DOM** in the test file; the project has no DOM library and none was added.
- The gh CLI account check and push are recorded in the STATUS line.

## Suggested next step

Orchestrator: Gate 10, then bump to v0.2.0-alpha.7 so the share line reads right. Owner: on the phone, earn a medal on The Table, tap COPY RESULT and paste it into a chat; fly Lion's Head to Clifton fast and the Platteklip gully low to test the hard tiers.
