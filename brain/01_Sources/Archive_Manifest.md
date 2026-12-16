---
type: source-manifest
status: verified
updated: 2026-12-15
tags: [sources, zips, manifest, raw]
---

# Archive Manifest — what the six zips actually are

> Six zip archives at repo root → six extracted folders under `raw/`. Measured, not guessed. Re-extract at any time with `tools/extract.sh --force`.

| Zip (root) | sha256 | Extracts to | What it is |
|---|---|---|---|
| `systemic-sci-fi-survival-design.zip` | `ca3c4819…5f` | `raw/dead-shift/build-a/` | **Dead Shift** build A (verbs/stance/containment fork) — `index.html` 8,677 lines + `vault/` (9 docs, incl. `07_Social_Tactical_Overhaul.md`, `Design_QA.md`) |
| `systemic-sci-fi-survival-design (1).zip` | `e3b6084d…91` | `raw/dead-shift/build-b/` | **Dead Shift** build B (social/hand-off fork) — `index.html` 8,653 lines + `vault/` (8 docs) + `ENHANCEMENT_ROADMAP.md` |
| `systemic-sci-fi-survival-game (1).zip` | `fcdc0fd3…cf` | `raw/hollow-vessel/m2.9/` | **HOLLOW VESSEL** at M2.9 — React+Vite+TS project, 10 vault docs |
| `systemic-sci-fi-survival-game.zip` | `ff996ae3…63` | `raw/hollow-vessel/m3.0/` | **HOLLOW VESSEL** at M3.0 (newest) — same project, 11 vault docs, duty shifts |
| `sci-fi-survival-game-architecture.zip` | `8186e679…a5` | `raw/3d-family/hull-09/` | **VESSEL // HULL-09** (M3.5) — Three.js first-person prototype, single HTML (11,129 lines) — **excluded** |
| `sci-fi-survival-game-architecture (1).zip` | `31e31130…2c` | `raw/3d-family/vesper/` | **Vesper: Rogue Protocol** (BUILD 0.11.1) — Three.js first-person prototype, single HTML (5,148 lines) — **excluded** |

Full checksums: run `sha256sum *.zip` or `tools/extract.sh`.

## Key mapping rule

The `(1)` suffix does **not** mean a copy. Each pair is **two different builds of the same game**:

- Dead Shift pair → two **divergent forks** of one Overhaul-III base (A did stance verbs + containment state machine; B did social hand-off + vault/overclock verbs). See [[Lineage]].
- HOLLOW VESSEL pair → two **sequential milestones** (m2.9 → m3.0, per the project's own `00_Master_GDD.md` status line).
- 3D pair → two **different prototypes** (HULL-09 and Vesper) sharing only the "Vessel Vault / Replika" theme. Out of scope.

## Related

- [[Lineage]] · [[Game_DNA]] · [[Feature_Matrix]]
