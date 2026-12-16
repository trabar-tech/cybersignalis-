---
type: index
status: current
updated: 2026-12-15
tags: [index, map]
---

# brain/index.md — start here

> Catalog of every note with a one-line summary. Read this first when answering or acting. Raw truth lives in `raw/`; this vault is the curated layer.

## Orientation for a new session

1. `AGENTS.md` (repo root) — the operating contract.
2. This file → then [[HANDOFF]] (state + next task) → then [[Log]] tail (what happened).
3. Before naming any API: `grep` in `raw/` or check [[API_Map_HOLLOW_VESSEL]] / [[API_Map_Dead_Shift]].

## 01 · Sources (`brain/01_Sources/`)

- [[Archive_Manifest]] — the 6 zips, sha256, mapping to `raw/` folders, what each archive is.
- [[Lineage]] — how builds relate: DS forks A vs B (union, not versions); HV m2.9 → m3.0; design vault ancestry; 3D separate.

## 02 · Games (`brain/02_Games/`)

- [[Game_DNA]] — shared 70/25/5 DNA, 5 pillars, anti-goals, setting, cast, sim contract.
- [[HOLLOW_VESSEL]] — the React/Vite/TS twin: module map, systems at M3.0, gates, gaps.
- [[Dead_Shift]] — the single-file twin: forks A/B, 19-room map, roster, 11 endings, save, self-test.
- [[ThreeD_Family]] — HULL-09 + Vesper: what they are, why excluded.
- [[API_Map_HOLLOW_VESSEL]] — grep-verified symbols + line numbers for `src/game/*`.
- [[API_Map_Dead_Shift]] — grep-verified function index + config lines for `index.html`.
- [[Glossary]] — canonical names per concept (ship, Unit 07, LOCK-07, claims, states…).

## 03 · Comparisons (`brain/03_Comparisons/`)

- [[Feature_Matrix]] — ✅/⚠️/❌ per feature across HV m3.0, DS-a, DS-b (+ measured counts).
- [[Deltas]] — port list: DS → HV (A1–A18), HV → DS (B), HV defects to fix (C).
- [[Architecture_Options]] — Option 1 (HV spine) vs 2 (DS base) vs 3 (fresh core) vs Rust; recommendation.

## 04 · Decisions (`brain/04_Decisions/`)

- [[Decision_Log]] — D1 (spine choice) … D6 (gates are truth).
- [[Open_Questions]] — Q1–Q8 awaiting answers; defaults proposed.

## 05 · Roadmap (`brain/05_Roadmap/`)

- [[Unification_Plan]] — the frozen plan: Phase 0 hygiene → 1 determinism/save → 2 port features → 3 large hull → 4 consolidate, with review points.
- [[Test_Gates]] — measured gate results (tsc ✅, build ✅, ai-regression 24 PASS ✅, simtest ⚠️ crash @620).
- [[HANDOFF]] — current state, next task, decisions locked.
- [[Log]] — append-only work log.

## 06 · Research (`brain/06_Research/`)

- [[Markdown_Brain_Obsidian]] — the ".md brain" pattern (raw/wiki/schema, index+log, wikilinks) + how it maps here.
- [[Rust_For_Web_Games]] — Rust/WASM/engines for web: evidence → stay TypeScript.
- [[Agent_Environment_Design]] — how to shape the environment to avoid getting lost/hallucinating.

## Files outside the vault

- `AGENTS.md` / `CLAUDE.md` — contract (authoritative) / pointer.
- `tools/extract.sh` — rebuild `raw/` from the zips (checksums printed).
- `tools/verify.sh` — run all gates.
- `raw/` — immutable extracted archives. `*.zip` at root — originals, untouched.
