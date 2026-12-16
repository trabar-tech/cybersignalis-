# AGENTS.md — operating contract for this repository

Read this before doing anything. It is the only entry point; everything else hangs off it.

## What this repo is

Two sibling games that share one design DNA (70% *Project Zomboid* × 25% *SIGNALIS* × 5% *SS13*, isometric 2.5D, fixed 1/30 s sim, GOAP crew, one rogue Replika called Unit 07 / LSTR-R9 / LSTR-07, one failing ship, one shift to contain or escape):

| Game | Raw builds | Modernised form |
|---|---|---|
| **HOLLOW VESSEL** — React 19 + Vite + TS 5.9, modular `src/game/*`, 10 vault docs, 2 test scripts | `raw/hollow-vessel/m2.9/`, `raw/hollow-vessel/m3.0/` | ✅ React + Vite + TS |
| **Dead Shift (ISV Kestrel-9)** — single-file HTML, vanilla JS, Canvas 2D, 19 rooms, 6 crew, reversible Rogue/crew role | `raw/dead-shift/build-a/`, `raw/dead-shift/build-b/` | ❌ single-file HTML |

Out of scope by user decision: `raw/3d-family/` (`HULL-09` and `Vesper`, two Three.js first-person prototypes — too different to merge).

## Layout

```
raw/                    IMMUTABLE — extracted zips. NEVER edit, only read.
  dead-shift/build-a    Dead Shift fork: verbs/overhaul III (slamDoor, tryTackle, prone, containment)
  dead-shift/build-b    Dead Shift fork: social (giveItem, triggerGrief, friends/affinity, eject_rogue, vault)
  hollow-vessel/m2.9    HOLLOW VESSEL before M3.0 (no duty shifts, 10 vault docs)
  hollow-vessel/m3.0    HOLLOW VESSEL at M3.0 (11-hands, shifts, 12-crew pool) ← newest
  3d-family/hull-09     Three.js first-person prototype — excluded
  3d-family/vesper      Three.js first-person prototype — excluded
brain/                  WIKI (Obsidian-style vault, agent-written). Start at brain/index.md.
  00_Index/ 01_Sources/ 02_Games/ 03_Comparisons/ 04_Decisions/ 05_Roadmap/ 06_Research/
tools/                  extraction scripts (unzip zips → raw/)
src/  games?            unified game goes here (see brain/05_Roadmap/Unification_Plan.md)
*.zip                   untouched originals at repo root — never move or delete them
```

## Rules of engagement

1. **`raw/` is read-only.** If a note and `raw/` disagree, `raw/` wins. Record every claim with a `file:line` or a grep-able symbol.
2. **Every fact goes somewhere** in `brain/` before it's relied on. Format: frontmatter (`type`, `status`, `updated`, `tags`), `[[wikilinks]]` between notes, one fact per note, sources cited as `raw/<game>/<build>/<path>:<line>`.
3. **The vault is the only memory.** New session → read `brain/index.md` → read `brain/00_Index/HANDOFF.md` → then work. Append decisions to `brain/04_Decisions/Decision_Log.md`; append work to `brain/00_Index/Log.md`.
4. **No hallucinated APIs.** Before naming a function/constant, `grep` it in `raw/`. Check `brain/02_Games/API_Map_HOLLOW_VESSEL.md` / `API_Map_Dead_Shift.md` first.
5. **The gates are the truth.** In `raw/hollow-vessel/m3.0`: `npm ci`, `npx tsc --noEmit`, `npm run build`, `npx tsx scripts/ai-regression.ts` must pass (they do today). `scripts/simtest.ts` passes 23 checks (+3 suite banners) then crashes on 4 leftover `require()` calls (lines 620/657/899/952) — see `brain/04_Decisions/Open_Questions.md`.
6. **Planning is the deliverable until the user says "go".** The latest request is analysis + unification *plan*, not a rewrite. The single checkpoint to start coding is `brain/05_Roadmap/Unification_Plan.md` → Phase 0.
7. **Don't touch the 3D family.** It is out of scope. Note it, don't merge it.

## Source-of-truth quick reference

- Game DNA, pillars, anti-goals → `brain/02_Games/Game_DNA.md`
- What each archive actually is → `brain/01_Sources/Archive_Manifest.md`
- Lineage (which zip is which, which fork is newer) → `brain/01_Sources/Lineage.md`
- Feature matrix across the 3 2D builds (HV m3.0 + Dead Shift A/B) → `brain/03_Comparisons/Feature_Matrix.md`
- Rust / .md-brain research → `brain/06_Research/`
- Decisions + Q&A → `brain/04_Decisions/`
