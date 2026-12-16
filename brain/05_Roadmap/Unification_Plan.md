---
type: plan
status: executing (Phase 0–1 done)
updated: 2026-12-15
tags: [plan, unification, phases, checkpoints]
---

# Unification Plan — the frozen plan (approve or amend before code)

> **Goal:** one typed codebase (HOLLOW VESSEL m3.0 spine) that contains the full 2D feature union of HOLLOW VESSEL + Dead Shift A ∪ B, with the Dead Shift builds preserved untouched under `raw/`. See [[Architecture_Options]] D1 and [[Deltas]].

> **Status: frozen once approved.** Executing phases one checkpoint at a time; stop after each and report. Deviations go in [[Log]]; decisions in [[Decision_Log]].

## Phase 0 — Hygiene & ground truth (≈1 checkpoint, no behaviour change)

- [x] P0.1 Fix `raw/…`? **No** — `raw/` is read-only. Instead: copy spine to a working location — actual `game/` (D7 — Vite project brings its own `src/`; repo-root working project) built from `raw/hollow-vessel/m3.0/` **once**, file-for-file.
- [x] P0.2 Fix `scripts/simtest.ts` 4× `require()` → static imports (lines 620, 657, 899, 952); re-run; expect full pass.
- [x] P0.3 Add npm scripts: `"test:ai": "tsx scripts/ai-regression.ts"`, `"test:sim": "tsx scripts/simtest.ts"`, `"test": "npm run test:ai && npm run test:sim"`; add `tsx` as devDependency (pin).
- [x] P0.4 Vault lint: check every `brain/` note link resolves; every `raw/…:line` citation exists.
- [ ] **Gate:** tsc + build + ai-regression + simtest all green → stop & report.

## Phase 1 — Determinism & persistence (infrastructure, tested against current game)

- [x] P1.1 `src/game/rng.ts`: seeded `mulberry32` + FNV `hashSeed` (port from DS build-a ~1113); add `seed: string` to `GameOptions`; replace the 42 `Math.random()` calls in `src/game/*.ts` with `g.rng()` (keep cosmetic-only uses clearly separated).
- [x] P1.2 `src/game/save.ts`: `snapshotRun(g)` → JSON-safe snapshot; `validSnapshot(s)`; `restoreWorld(g, s)`; `SAVE_KEY` = `"hollow_vessel_save_v1"` (separate from archive/relationships keys); wire to PauseMenu (Save & Quit / Continue).
- [x] P1.3 Tests: run-twice-same-seed → identical state after N ticks; snapshot → restore → identical state; add to `simtest.ts` / new `scripts/save.test.ts`.
- [ ] **Gate:** all suites green incl. new determinism/save tests → stop & report.

## Phase 2 — Port Dead Shift systems into the typed spine (per feature, each its own checkpoint)

Order by dependency & risk (see [[Deltas]] for source lines; resolve Q2/Q4 first):

- [x] P2.1 **Stance & weapon verbs** (2026-12-16, `game/`): `doToggleProne` (Z), `doToggleWalk` (L), `doTackle` (I, `updateTackles` lunge machine), `doQuickSwap` (J), `doStowWeapon` (K), `doSlamDoor`/`doToggleDoor`/`doDoorAction` (O), flee door-slam (`thruDoor` in `sim.ts` `followGoal` + `updateEntity`). Types: `Entity.prone/walkMode/stunT/downT/tackleT/thruDoorId`, `Door.open/openT/closeT/hp` + `Game.doors`; door machine (`updateDoors`, auto-open in `followGoal`); stealth modifiers in `canSeePoint`; player footsteps (DS loudN/radN); `models.ts` prone pose wired; 6 parity tests in `simtest.ts`.
- [x] P2.2 **Claims blackboard** (2026-12-16, `game/`): `Game.claims: Record<string, Claim>`; `claimFree/claimTask/clearClaims` in `sim.ts` (build-b 4822–4825, TTL + JSON-safe); release on death/ejection (`killEntity`) + replan (`decideCrew`); wired into picks: `node:*` repairs, `aid:*` rescue/casualty, `door:*` barricade, `scav:*` corpse salvage, `rogue:*` containment (one handler). 4 parity tests in `simtest.ts` (DS-B selftest 8559–8574).
- [x] P2.3 **NPC scavenging** goal (2026-12-16, `game/`) ✓ (c=217a6dc): `Game.loot` remainder model (player interact grants what's left); `npcWants` + `takeContainerLoot` in `sim.ts` (key/cyber/suit protected; weaponlocker = SEC/brave + unarmed); decideCrew `scavengeCandidate` + `scav:<id>` ttl 25 + 1.8s channel. 4 tests (DS-B 8577–8583 + protected-gear).
- [ ] P2.4 **Bonds & grief**: port build-b model (`friendId`, `affinity`, `griefFloor`, `triggerGrief`, partner-aware flee, vengeful bias) into `social.ts`; keep HV `mourning`.
- [ ] P2.5 **Item hand-off**: `chooseGift`/`giveItem` action + receiver auto-use + radio ack.
- [ ] P2.6 **Crew ejection of rogue**: choose one implementation (Q2); align with HV's existing crew Contain branch (`ai.ts:447`, `state="eject"`) + `doEject`/airlock.
- [ ] P2.7 **Rogue stalking**: quiet crouch approach when prey unaware (optic dimmed), lunge inside ~4 m.
- [ ] P2.8 **Vault / overclock / stash verbs**: `vaultOver` (J), `overclockNode` (K, needs cyberware), `stashBody` (locker/crate/morgue hide corpse).
- [ ] P2.9 **Pod + shift timer + endings merge**: add `pod` prop/ending, 30-min `SHIFT_LEN` timer with `endless` option, reconcile `ALL_ENDINGS` (7 → up to 11 + labels from DS `endGame` map).
- [ ] P2.10 **Roster merge**: keep HV 12-name pool + add DS named roster as a preset (or extend pool with OPS occupation) — decide in Q5.
- [ ] **Gate per checkpoint:** tsc + build + test suites + a new regression test per feature → stop & report.

## Phase 3 — Large hull: ISV Kestrel-9 as blueprint #2 (M3.1)

- [ ] P3.1 Port `ROOM_DEFS` (19 areas) + doors/fixtures/nodes (power, scrub, radio, cradle, pod, bunks, mess, morgue, LOCK-07 airlock) from DS into a hull blueprint (JSON: `exportBlueprintJson`/`validateBlueprintJson` already exist); add `parent` room semantics (trunk/connector rooms).
- [ ] P3.2 Hull selector on title screen: Pale Horse (compact, default) / Kestrel-9 (large). Rendering/lights per room style.
- [ ] P3.3 Tests: validator on the big hull (no spawn/hatch obstruction), BFS reachability, airlock/morgue/room queries.
- [ ] **Gate:** both hulls validate & play a headless smoke run → stop & report.

## Phase 4 — Consolidate

- [ ] P4.1 HUD/screens for the new verbs & states; vault browser picks up merged docs.
- [ ] P4.2 Update `AGENTS.md`/notes; finalize [[Feature_Matrix]] parity (every DS item ported or explicitly deferred).
- [ ] P4.3 Decide disposition of the original DS builds: keep in `raw/` as reference (default) — do not maintain two codebases.

## Explicitly out of scope

- `raw/3d-family/*` (HULL-09, Vesper) — not ported, not merged. [[ThreeD_Family]]
- Rust/WASM rewrite. [[Rust_For_Web_Games]]
- Server/backend, multiplayer, social deduction mode (M3.2 doppelgänger is architected in HV roadmap but not in this plan unless asked).

## Review points (write-down, same as elsewhere)

1. ✅ End of Phase 0 — tests green (incl. the simtest fix). Done 2026-12-15.
2. ✅ End of Phase 1 — determinism + save proven by tests. Done 2026-12-15 ([[Test_Gates]]).
3. End of Phase 2 — parity matrix complete.
4. Before Phase 3 — confirm Pale Horse stays default + Kestrel-9 as hull #2.

## Related

- [[Architecture_Options]] · [[Deltas]] · [[Open_Questions]] · [[Decision_Log]] · [[Test_Gates]]
