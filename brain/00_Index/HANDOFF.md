---
type: handoff
status: current
updated: 2026-12-16
tags: [handoff, state, next]
---

# HANDOFF — state for the next session

## Where things stand (2026-12-16, end of P2.3)

- **Analysis: DONE.** Six archives extracted to `raw/`; analysed → this vault. Baseline commit `4468478`.
- **User said "defaults are fine, go!"** → D8. Q1–Q8 all resolved; executing [[Unification_Plan]].
- **Phase 0: DONE.** Working project at `game/` = file-for-file copy of `raw/hollow-vessel/m3.0/` (D7). `simtest.ts` `require()` fixed. npm scripts added. `tools/verify.sh` rewritten.
- **Phase 1: DONE.** Seeded RNG (`game/src/game/rng.ts`, `g.rng` on every sim draw — 42 `Math.random()` replaced), mid-run snapshot save (`game/src/game/save.ts`, `hollow_vessel_save_v1`), UI: TitleScreen CONTINUE SHIFT / DISCARD, PauseMenu SAVE & QUIT, `setEnding` clears save. New `scripts/determinism.test.ts` (8 checks).
- **Phase 2.1 (P2.1 Stance & weapon verbs): DONE** (2026-12-16). DS door machine (`Door.open/openT/closeT/hp`, `Game.doors`, `updateDoors`, closed hatches block movement+sight, `findPath` plans through + auto-open), verbs `doQuickSwap`/`doStowWeapon`/`doToggleProne`/`doToggleWalk`/`doTackle`/`doSlamDoor`/`doToggleDoor`/`doDoorAction` (keys **J/K/Z/L/I/O**), `stunT`/`downT` gates, stealth modifiers in `canSeePoint`, player footsteps (DS loudN/radN), `thruDoor` flee-slam, `stats.slams/tackles`, ActionBar chips. 6 parity tests (DS selftests 8426–8458). Details in [[Log]].
- **Phase 2.2 (P2.2 Claims blackboard): DONE** (2026-12-16). `Game.claims` + `claimFree/claimTask/clearClaims` (build-b 4822–4825, TTL + JSON-safe), released on death/ejection/replan; wired into `decideCrew` picks (`node:*`, `aid:*`, `door:*`, `scav:*`, `rogue:*`). 4 parity tests (DS-B 8559–8574). Details in [[Log]].
- **Phase 2.3 (P2.3 NPC scavenging): DONE** (2026-12-16). `Game.loot` remainder model (`LootKey` contents per container; player interact grants what's left), `npcWants` + `takeContainerLoot` (sim.ts; `key`/`cyber`/`suit` protected; weaponlocker = SEC/brave + unarmed), decideCrew `scavengeCandidate` + `scav:<id>` ttl 25 + 1.8s channel. 4 tests (DS-B 8577–8583 parity + protected-gear). Details in [[Log]].
- **Latest gate: `tools/verify.sh` exit 0** — typecheck · ai-regression (24 PASS, stress 33.3s) · simtest (**55 PASS**, 9 banners) · test:det (8/8 PASS) · build 905.25 kB · node --check ×4. Full numbers in [[Test_Gates]].
- **Working tree:** P2.1 changes on branch `arena/f60d4d64-cybersignalis` (see git log; baseline `4468478`, Phase 0+1 `453ae4f`).

## Hard rules (do not break)

1. `raw/` is read-only. `*.zip` at repo root: never move/delete. `raw/3d-family/`: out of scope, never merge.
2. Cite `raw/<game>/<build>/<path>:<line>` for every code claim; grep before naming APIs.
3. Gates are truth: `tools/verify.sh` (typecheck, ai-regression, simtest, test:det, build, node --check).
4. One checkpoint at a time per [[Unification_Plan]]; stop and report at the review points.
5. No Rust rewrite. No new brain — this vault is the memory; update [[Log]] and this file each session.
6. Sim randomness goes through `g.rng` (never `Math.random()`); cosmetic-only jitter may stay unseeded (see comments in examine.ts/camera.ts/render.ts/audio.ts).

## Next task — Phase 2 of [[Unification_Plan]] (next checkpoint: P2.4)

Port Dead Shift systems into the typed spine, per feature, each its own checkpoint. Order & source lines in [[Deltas]]; accepted answers in [[Decision_Log]] D8:
- Q2 → DS = union A∪B (B bonds model, A stance verbs)
- Q4 → port build-b bonds; Q5 → both hulls (Pale Horse default, Kestrel-9 large, Phase 3); Q6 → 3D archived; Q7 → no Rust; Q8 → start now.

Next: **P2.4 bonds & grief** (build-b 5840–5860; [[Deltas]] A11 — `Game.bonds`, mission-end deaths → post-mission beat, survivor flags) (see [[Unification_Plan]] for the line — check it before starting) → P2.5 hand-off → P2.6 rogue ejection → P2.7 rogue stalking → P2.8 vault/overclock/stash → P2.9 pod+endings → P2.10 roster merge. Gate per checkpoint: typecheck + build + ai-regression + simtest + test:det + a new regression test for the feature. P2.1 keys are J SWAP+ / K STOW / Z PRONE / L WALK / I TACKLE / O SLAM-DOOR (free-letter pool z,j,k,l,i,o,u — u still free). P2.2 claim keys: `node:*`, `aid:*`, `door:*`, `scav:*`, `rogue:*`.

## Decisions already made (with why)

- **D1/D8 (accepted):** unify on HOLLOW VESSEL m3.0 spine, port Dead Shift union A∪B as typed modules.
- **D2 (accepted):** 3D family excluded. [[ThreeD_Family]]
- **D3 (done):** `raw/` + `brain/` + `AGENTS.md`/`CLAUDE.md` + `tools/`.
- **D4/D8:** zip→folder mapping ([[Archive_Manifest]]); `(1)` is not "newer".
- **D5 (accepted):** no Rust. [[Rust_For_Web_Games]]
- **D6 (accepted):** gates measured, not assumed.
- **D7:** working project at repo-root `game/` (not `src/`).
- **D8:** Q1–Q8 defaults accepted (2026-12-15).

## Deferred / not started

- Phase 2: feature ports P2.1–P2.10 ([[Deltas]] A1–A18).
- Phase 3: Kestrel-9 large-hull blueprint (REVIEW POINT 4 before Phase 3 — confirm Pale Horse stays default).
- Phase 4: HUD/screens for new verbs, final parity table, disposition of DS builds.
- Doppelgänger mode (HV M3.2, architected only in `vault/06_Milestones_Roadmap.md:58`).
- Headless run of Dead Shift `#selftest` (browser-only today).
