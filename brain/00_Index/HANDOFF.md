---
type: handoff
status: current
updated: 2026-12-15
tags: [handoff, state, next]
---

# HANDOFF — state for the next session

## Where things stand (2026-12-15, end of Phase 1)

- **Analysis: DONE.** Six archives extracted to `raw/`; analysed → this vault. Baseline commit `4468478`.
- **User said "defaults are fine, go!"** → D8. Q1–Q8 all resolved; executing [[Unification_Plan]].
- **Phase 0: DONE.** Working project at `game/` = file-for-file copy of `raw/hollow-vessel/m3.0/` (D7). `simtest.ts` `require()` fixed. npm scripts added. `tools/verify.sh` rewritten.
- **Phase 1: DONE.** Seeded RNG (`game/src/game/rng.ts`, `g.rng` on every sim draw — 42 `Math.random()` replaced), mid-run snapshot save (`game/src/game/save.ts`, `hollow_vessel_save_v1`), UI: TitleScreen CONTINUE SHIFT / DISCARD, PauseMenu SAVE & QUIT, `setEnding` clears save. New `scripts/determinism.test.ts` (8 checks).
- **Latest gate: `tools/verify.sh` exit 0** — typecheck · ai-regression (24 PASS) · simtest (41 PASS, exit 0) · test:det (8/8 PASS) · build 892.53 kB · node --check ×4. Full numbers in [[Test_Gates]].
- **Working tree (uncommitted unless noted):** `game/` (new), `tools/verify.sh`, brain edits. Branch `arena/f60d4d64-cybersignalis`; baseline `4468478`.

## Hard rules (do not break)

1. `raw/` is read-only. `*.zip` at repo root: never move/delete. `raw/3d-family/`: out of scope, never merge.
2. Cite `raw/<game>/<build>/<path>:<line>` for every code claim; grep before naming APIs.
3. Gates are truth: `tools/verify.sh` (typecheck, ai-regression, simtest, test:det, build, node --check).
4. One checkpoint at a time per [[Unification_Plan]]; stop and report at the review points.
5. No Rust rewrite. No new brain — this vault is the memory; update [[Log]] and this file each session.
6. Sim randomness goes through `g.rng` (never `Math.random()`); cosmetic-only jitter may stay unseeded (see comments in examine.ts/camera.ts/render.ts/audio.ts).

## Next task — Phase 2 of [[Unification_Plan]] (first checkpoint: P2.1)

Port Dead Shift systems into the typed spine, per feature, each its own checkpoint. Order & source lines in [[Deltas]]; accepted answers in [[Decision_Log]] D8:
- Q2 → DS = union A∪B (B bonds model, A stance verbs)
- Q4 → port build-b bonds; Q5 → both hulls (Pale Horse default, Kestrel-9 large, Phase 3); Q6 → 3D archived; Q7 → no Rust; Q8 → start now.

Start with **P2.1 Stance & weapon verbs** (`toggleProne`, `toggleWalk`, `tryTackle`, `quickSwap`, `slamDoor`; flee door-slam `thruDoor`; `Entity.prone/walkMode`; `models.ts` poses; speed table in `catalog.ts`), then P2.2 claims blackboard → … → P2.10 roster merge. Gate per checkpoint: typecheck + build + ai-regression + simtest + test:det + a new regression test for the feature.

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
