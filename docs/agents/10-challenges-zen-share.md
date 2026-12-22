# Agent brief 10 — Challenges, Zen and Share Engineer (Stage 10, v0.2)

**Recommended settings:** Opus 5.5, effort high, permission mode auto, fresh session in the main checkout.

**Depends on:** v0.2.0-alpha.6 on `main` (Stages 0 to 9 and 7b). **Runs alone**; nothing else writes to the repo during this stage.

**Owns:** `data/challenges.json` (new), `src/game/` (challenge loading and evaluation, medal persistence in `Profile`, results wiring), `src/core/Settings.ts` (the Zen flag), `src/ui/` (exit-select card, results screen, HUD, settings row, share line), `tools/`, `docs/`. `src/flight/` is not changed. Any other folder touched is noted in the report.

## Background

Table Mountain Wingsuit is a browser wingsuit game on real Table Mountain terrain (Vite, TypeScript strict, Three.js, Vitest), live at https://toastseagers.github.io/table-mountain-wingsuit/ as v0.2.0-alpha.6. It was built in staged agent sessions (0 to 9, plus 7b), each from a brief in `docs/agents/` and gated by the Orchestrator before merging; `CLAUDE.md` conventions are binding: `src/flight/` imports nothing from Three.js, shared types in `src/types/` are frozen, exits and landing zones are data, tuning constants carry reasons, Three.js objects are created only in `src/world/` and `src/fx/`, git identity is the repo's local ToastSeagers config. Stage 9 added instant restart, phone dynamic resolution and risk-weighted proximity with near-miss stamps; v0.2.0-alpha.5 added a scoring hint, exit choices on a qualifying tally and a first-flight controls hold after the first tester response. A feedback round with friends and Reddit has produced one form response so far (Mac, Safari: flying 4/5, play again 1/5), so the owner wants more reasons to replay and an easy way for players to share runs. This stage takes the research note's priority-2 hook items (per-exit challenges with medals, Zen mode) plus a Copy result button. The owner has delegated plan approvals to the Orchestrator: decide open questions yourself from the specs and record each decision in the report rather than asking.

## Mission

The research note's top lesson is that a flight sim needs a hook (Volo Airsport's developer said his never had one), and the only tester so far rated flying 4 of 5 but "would play again" 1 of 5. Give players reasons to fly each exit again, a way to play without score pressure, and a way to share a run.

## Deliverables

1. **Per-exit challenges with medals.** Three optional challenges per exit, authored as data in a new `data/challenges.json` (loaded and validated like `data/exits.json` and `data/triggers.json`, with a schema test), each with bronze, silver and gold thresholds. Pick challenges that use what the game already measures: landing in a named zone, landing within a distance of a zone centre, total or proximity score, near misses, air time or a time limit, a trigger bonus such as the Platteklip gorge or the Apostles, a clean or soft landing. Design them per exit so each exit has one easy, one medium and one hard challenge, and make sure the bronze of every easy challenge is reachable by the autopilot or a first-time human (prove the autopilot ones with `tools/exit-check.ts` or a new probe; mark any gold that only a skilled human can reach as such in the data). Show them on the exit-select card (challenge name and best medal per challenge), award medals on the results screen with a short line per medal earned (no new screen), and persist best medals per challenge through the existing `Persistence`/`Profile` pattern under a new versioned key. Medals never gate exit unlocks. Document the challenges and thresholds in `docs/design/exits.md` or a new `docs/design/challenges.md`.

2. **Zen mode.** A Settings toggle (persisted with the other settings) that hides the score, proximity bar, near-miss stamps and the results tally's points while keeping flight, landing feedback and replays. Results in Zen mode show the exit, the landing zone and air time only, and skip high-score entry. The research note calls Superflight's Zen toggle a strength and the project brief says points are not the point. Keep it one flag read by the HUD, results and stamps, not a parallel code path.

3. **Copy result.** A COPY RESULT item on the results screen (next to FEEDBACK) that copies one line to the clipboard, such as `Table Mountain Wingsuit v0.2.0-alpha.7 · The Table · 8,045 · landed soft at The Glen · 2 near misses · gold: Glen pinpoint · https://toastseagers.github.io/table-mountain-wingsuit/`, using `navigator.clipboard.writeText` with a short on-screen "COPIED" confirmation and a graceful fallback (select-able text in the panel) when the clipboard is refused, as in some in-app browsers. Put the line builder in a pure function with a unit test, like `techSummary` in `src/ui/feedback.ts`. In Zen mode the line leaves out the score.

## Constraints

`src/flight/` is not changed. Do not move exits or landing zones. Do not add dependencies. Touch controls must work for every new menu item and toggle (44 px targets, the existing touch-ui rules). Keep `npm test`, `npm run lint`, `npm run typecheck` and `npm run build` green; CI runs them on push. Every new constant or threshold gets a reason. Commit small in imperative mood. Never change the repo's git identity. Do not merge to `main` and do not push `main`; you may push your own branch, and if the gh CLI is on the other GitHub login, switch with `gh auth switch --user ToastSeagers` first. Leave out the anonymous play counter, beginner assist, tutorial overlay and radial blur; they are later candidates.

## Gate 10 (checked by the Orchestrator)

- [ ] Branch `stage-10-challenges-zen-share` pushed.
- [ ] Tests for the challenge data and evaluation, medal persistence, the Zen flag's effect on HUD and results, and the share line; `npm test`, lint, typecheck, build green.
- [ ] `docs/status/stage-10-report.md` from the template in `docs/03-handoff-protocol.md` with the challenge table (exit, challenge, bronze, silver, gold, and which tiers the autopilot reaches), screenshots of the exit-select card with medals, a results screen awarding a medal, Zen mode results, and the COPIED confirmation.
- [ ] One line appended to `docs/status/STATUS.md`. Then stop.

## Kickoff prompt (paste into a new session, effort high, auto mode)

```
You are the Stage 10 engineer on Table Mountain Wingsuit. Read, in order: CLAUDE.md, PLAN.md, docs/status/STATUS.md, docs/03-handoff-protocol.md, docs/research/wingsuit-sims.md (sections 2.1, 2.3 and 3), docs/design/scoring.md, docs/design/exits.md, docs/status/stage-9-report.md, and docs/status/playtest-notes.md (items 20 to 24 are the tester feedback so far). First save this prompt as the stage brief at docs/agents/10-challenges-zen-share.md in the same shape as the other briefs in docs/agents/, then work on a new branch stage-10-challenges-zen-share cut from main. Deliver the three items above (per-exit challenges with medals, Zen mode, Copy result) under the constraints above. Done means: branch pushed, tests for the challenge data and evaluation, medal persistence, the Zen flag's effect on HUD and results, and the share line; docs/status/stage-10-report.md from the template in docs/03-handoff-protocol.md with the challenge table (exit, challenge, bronze, silver, gold, and which tiers the autopilot reaches), screenshots of the exit-select card with medals, a results screen awarding a medal, Zen mode results, and the COPIED confirmation, plus one line appended to docs/status/STATUS.md. Then stop.
```
