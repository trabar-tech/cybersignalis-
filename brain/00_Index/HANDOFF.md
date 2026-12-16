---
type: handoff
status: current
updated: 2026-12-15
tags: [handoff, state, next]
---

# HANDOFF — state for the next session

## Where things stand (2026-12-15)

- **Analysis: DONE.** All six archives extracted to `raw/` (zips untouched at root), inspected, and written into this vault. Gates measured ([[Test_Gates]]).
- **Decision pending:** [[Architecture_Options]] Option 1 (HV m3.0 spine + port DS systems) is *proposed*; the user hasn't said "go". Nothing in `src/` has been written yet.
- **Working tree:** new untracked files: `raw/`, `brain/`, `tools/`, `AGENTS.md`, `CLAUDE.md`, `.gitignore`. Branch `arena/f60d4d64-cybersignalis`.

## Hard rules (do not break)

1. `raw/` is read-only. `*.zip` at repo root: never move/delete. `raw/3d-family/`: out of scope, never merge.
2. Cite `raw/<game>/<build>/<path>:<line>` for every code claim; grep before naming APIs.
3. Gates are truth: `tools/verify.sh` (tsc, build, ai-regression, simtest, node --check).
4. One checkpoint at a time per [[Unification_Plan]]; stop and report at the review points.
5. No Rust rewrite. No new brain — this vault is the memory; update [[Log]] and this file each session.

## Next task (when user says go)

**Phase 0 of [[Unification_Plan]]** — first confirm answers to [[Open_Questions]] Q1–Q5 (or "use defaults"):

1. Copy spine: `raw/hollow-vessel/m3.0/` → `src/` (repo-level working project; git-tracked) — file-for-file.
2. Fix `scripts/simtest.ts` `require()` at lines 620, 657, 899, 952 → static imports; re-run.
3. Add npm scripts (`test:ai`, `test:sim`, `test`) + `tsx` devDep.
4. Re-run `tools/verify.sh`, record results in [[Test_Gates]] and [[Log]].

## Decisions already made (with why)

- **D1 (proposed):** unify on HOLLOW VESSEL m3.0 spine, port Dead Shift union A∪B as typed modules — why: HV has types/tests/architecture, DS has content. [[Architecture_Options]]
- **D2 (accepted):** 3D family excluded. [[ThreeD_Family]]
- **D3 (done):** `raw/` + `brain/` + `AGENTS.md`/`CLAUDE.md` + `tools/`. Vault folder named `brain/` to avoid clashing with each game's own `vault/` docs in `raw/`.
- **D4 (proposed):** zip→folder mapping (see [[Archive_Manifest]]). Note: `(1)` is not "newer".
- **D5 (accepted):** no Rust. [[Rust_For_Web_Games]]
- **D6 (accepted):** gates measured, not assumed.

## Deferred / not started

- Feature ports A1–A18 in [[Deltas]].
- Large-hull blueprint (Phase 3).
- Doppelgänger mode (HV M3.2, architected only in `vault/06_Milestones_Roadmap.md:58`).
- Headless run of Dead Shift `#selftest` (browser-only today).
- Vault lint (P0.4).
