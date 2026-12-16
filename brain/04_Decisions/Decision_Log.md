---
type: decision-log
status: active
updated: 2026-12-15
tags: [decisions, log, adr]
---

# Decision Log (ADR-style, append-only)

> Add new decisions at the bottom. Format: **D# · date · status** — decision — why — evidence/links.

## D1 · 2026-12-15 · ACCEPTED by user ("defaults are fine, go!")
**Unify the two 2D games on the HOLLOW VESSEL (m3.0) typed React/Vite/TS spine, porting Dead Shift's systems as typed modules (Option 1).** Why: HV has types, module boundaries and real tests; DS has content breadth. Rejected: DS single-file base (Option 2, no types/build, fork merge by hand), fresh core rewrite (Option 3, big-bang), Rust/WASM rewrite, merging the 3D family. See [[Architecture_Options]], [[Deltas]].

## D2 · 2026-12-15 · accepted (user)
**The 3D family (`raw/3d-family/`) is out of scope.** User: "expect the 3d one which is too different from one another". Recorded in [[ThreeD_Family]] so it isn't re-litigated.

## D3 · 2026-12-15 · accepted (done this session)
**Layout: `raw/` immutable extraction + `brain/` Obsidian-style vault + `AGENTS.md`/`CLAUDE.md` contract + `tools/` scripts.** Zips at repo root untouched. Why: grounded, checkable memory; see [[Markdown_Brain_Obsidian]] and [[Agent_Environment_Design]]. Renamed the vault folder from `vault/` to `brain/` to avoid collision with each game's own `vault/` docs inside `raw/`.

## D4 · 2026-12-15 · accepted (defaults approved)
**Pin the fork mapping:** `raw/dead-shift/build-a` ← `systemic-sci-fi-survival-design.zip` (no suffix); `raw/dead-shift/build-b` ← `systemic-sci-fi-survival-design (1).zip`; `raw/hollow-vessel/m3.0` ← `systemic-sci-fi-survival-game.zip` (no suffix); `m2.9` ← `(1)`; `raw/3d-family/hull-09` ← `sci-fi-survival-game-architecture.zip`; `vesper` ← `(1)`. Evidence: `tools/extract.sh` + [[Archive_Manifest]] checksums. (The `(1)` is not "newer" — for DS it's a different fork, for HV it's the *older* milestone.)

## D5 · 2026-12-15 · accepted
**No Rust for this project.** Evidence: [[Rust_For_Web_Games]] — workload not CPU-bound; TS baseline recommended; Rust only for CPU-bound workloads after profiling. Revisit only per Q7.

## D6 · 2026-12-15 · accepted
**Gates are the truth; record measured results, never assume.** Measured today (see [[Test_Gates]]): tsc ✅, build ✅ (889.32 kB single file), ai-regression ✅ 24 PASS, simtest ⚠️ 23 PASS then crash at :620. Scripts: `tools/verify.sh`.

## Related

- [[Open_Questions]] · [[Unification_Plan]]

## D7 · 2026-12-15 · accepted (execution deviation, recorded)
**Working project lives at `game/` (repo root), not `src/` as the plan's P0.1 draft said.** Why: the Vite/TS project brings its own `src/` and `public/`, so placing it at repo `src/` would create `src/src/game/…`. `game/` = file-for-file copy of `raw/hollow-vessel/m3.0/` (later the unified game). `raw/` untouched. AGENTS.md layout updated.

## D8 · 2026-12-15 · accepted (user defaults, answered Q1–Q8)
- Q1 ✅ fix `simtest.ts` `require()` → static imports (Phase 0).
- Q2 ✅ Dead Shift = union A∪B; per-subsystem: **B's bonds model** (`friendId/affinity/griefFloor`), **A's stance verbs** (`toggleProne/toggleWalk/tryTackle/quickSwap/slamDoor`), union for containment/stalk/claims/scavenge.
- Q3 ✅ verify m2.9's bunk-reservation parity under m3.0 duty shifts (low risk; checked in Phase 2 if not before).
- Q4 ✅ port build-b bonds/grief model when Phase 2.4 starts.
- Q5 ✅ both hulls: Pale Horse (compact default) + Kestrel-9 (large, blueprint #2 in Phase 3).
- Q6 ✅ 3D family stays archived under `raw/3d-family/`, untouched.
- Q7 ✅ no Rust; revisit only if profiled.
- Q8 ✅ start executing Phase 0 → Phase 1 now; stop at review point 2.
