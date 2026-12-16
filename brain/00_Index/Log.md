---
type: log
status: append-only
updated: 2026-12-15
tags: [log, chronology]
---

# Log — append-only

> One entry per work session/turn. Newest at the bottom. Greppable heading format: `## [YYYY-MM-DD] <kind> | <title>`.

## [2026-12-15] ingest | repo inspected — six zips, two 2D games + 3D family
- Read `README.md`, listed all 6 zips (each pair = two different builds — not duplicates).
- `sci-fi-survival-game-architecture*.zip` → two single-file Three.js **3D first-person** prototypes (HULL-09, Vesper) → out of scope per user.

## [2026-12-15] ingest | extracted all six archives → `raw/`
- Mapping (via `tools/extract.sh`): `dead-shift/build-a` ← `systemic-sci-fi-survival-design.zip`; `dead-shift/build-b` ← `…design (1).zip`; `hollow-vessel/m2.9` ← `systemic-sci-fi-survival-game (1).zip`; `hollow-vessel/m3.0` ← `…game.zip`; `3d-family/hull-09` ← `sci-fi-survival-game-architecture.zip`; `3d-family/vesper` ← `…architecture (1).zip`.
- Checksums recorded in [[Archive_Manifest]].

## [2026-12-15] analysis | lineage + feature matrix written
- Dead Shift A vs B = divergent forks (A: stance verbs/slamDoor/containment state machine/scavenge/claimOwner; B: giveItem/grief-affinity/vault-overclock-stash/eject_rogue) → union needed. [[Lineage]]
- HV m2.9 → m3.0 sequential (m3.0 = 11 vault docs, duty shifts, +6 ai-regression tests). [[HOLLOW_VESSEL]]
- Wrote [[Game_DNA]], [[Dead_Shift]], [[ThreeD_Family]], [[Feature_Matrix]], [[Deltas]], [[API_Map_HOLLOW_VESSEL]], [[API_Map_Dead_Shift]], [[Glossary]].

## [2026-12-15] gate | measured HOLLOW VESSEL m3.0 from a clean copy
- `npm ci` ✅ · `tsc --noEmit` ✅ · `npm run build` ✅ (889.32 kB single-file) · `ai-regression.ts` ✅ 24 PASS + ALL PASS · `simtest.ts` ⚠️ 23 PASS then crash `require is not defined` @ line 620 (also 657/899/952). [[Test_Gates]]
- `node --check` OK on all 4 single-file builds. Dead Shift `#selftest` not run (browser-only).

## [2026-12-15] research | .md brain, Rust-for-web, agent environment
- [[Markdown_Brain_Obsidian]] — Karpathy LLM-wiki pattern (raw/wiki/schema, index+log, wikilinks, immutable raw). Mapped onto `raw/` + `brain/` + `AGENTS.md`.
- [[Rust_For_Web_Games]] — not CPU-bound → stay TypeScript; Rust/WASM cost list; revisit only if profiled.
- [[Agent_Environment_Design]] — checkpoints, HANDOFF, citations, frozen plan, escape valves.

## [2026-12-15] setup | brain built
- Created `AGENTS.md`, `CLAUDE.md`, `.gitignore`, `tools/extract.sh`, `tools/verify.sh`; vault under `brain/` (renamed from `vault/` to avoid colliding with the games' own `vault/` docs in `raw/`).
- Wrote [[index]], [[HANDOFF]], [[Unification_Plan]], [[Architecture_Options]], [[Decision_Log]], [[Open_Questions]].
- Status: waiting on user "go" + answers to Q1–Q5. No game code written yet.

## [2026-12-15] gate | tools/verify.sh executed end-to-end
- tsc PASS · ai-regression ALL PASS · build 889.32 kB · simtest known crash @620 · node --check OK ×4. `tools/extract.sh` re-run skips existing `raw/` and prints checksums matching [[Archive_Manifest]].
- Fixed counts in notes: 42 `Math.random()` in HV `src/game` (not 41); HV crew Contain branch is `ai.ts:447` (`state="eject"`, `goalId="airlock"`), not a goal named CONTAIN.
- `brain/` made an Obsidian vault (`.obsidian/app.json`, short wikilinks).
