---
type: game-family-out-of-scope
status: verified-noted
updated: 2026-12-15
tags: [3d, threejs, excluded, out-of-scope]
---

# 3D family — HULL-09 and Vesper (EXCLUDED from unification)

> Per user decision: "expect the 3d one which is too different from one another". These two prototypes live in `raw/3d-family/`. **Do not merge them.** They are noted here only so nobody mistakes them for variants of the 2D games.

## `raw/3d-family/hull-09/` — `VESSEL // HULL-09 — M3.5 Survival Sandbox`

- Single `index.html`, 11,129 lines. `three@0.160.0` via `<script type="importmap">` → `three.module.js`.
- **First-person 3D** survival sandbox: `WebGLRenderer`, `PerspectiveCamera`, stance (`[Z] STANCE`), Cypher psychosis, Netrunning (`NETRUN // LOS SCAN`), CPR compressions QTE, pointer lock, `M` schematic, roles (Rogue Replika R6 / Crewmember), cyberware, `M3.5: SQUAD CONTAINMENT & DOPPELGÄNGER SOCIAL EVIDENCE`, `doppel` ×78, `Persona` ×29, drone/LSTR-09.
- Visible title-screen text: "VESSEL // HULL-09 — Systemic 3D first-person survival sandbox."

## `raw/3d-family/vesper/` — `Vesper: Rogue Protocol | Vessel Vault` (BUILD 0.11.1)

- Single `index.html`, 5,148 lines. `three@0.170.0` loaded by dynamic `import()` (renderer created in `buildThree` — `new T.WebGLRenderer`, `PerspectiveCamera`, `BoxGeometry`, `InstancedMesh`).
- First-person 3D, cameras `1P/3P/ISO` (`camNames=['1P','3P','ISO']`), sandbox `config` (`role:'rogue'|'crew'`, `threat`, `scenario` incl. `doppel`, `ship:'vesper'|'atlas'`, `seed:'ATLAS-19'`, `crew:4`, `power`, `psychosis`, `adapt`, `mutate`, `lockdown`…), 4 occupations (`SEC/ENG/MED/NET`), `LSTR`/Replika, "Vessel Vault" navigation.

## What they share with the 2D games (and still don't get merged)

Same fiction vocabulary (Replika "Unit 07" analogue, doppelgänger, vault, drift/sync, cyberware, crew/rogue roles) and a 1/30 s sim (`const DT=1/30` in Vesper). **Different** renderer (Three.js/WebGL vs Canvas 2D isometric), perspective (first-person 3D vs isometric 2.5D), control scheme, and no shared modules. Merging them would be a rewrite, not a unification.

## Why recorded at all

So a future session doesn't re-open the question ("maybe Vesper/HULL-09 is the newest variant?"). It is not: they are separate prototypes in a separate render family. See [[Open_Questions]] Q6 for the one open question (keep them as a reference fork or archive out of the repo?).

## Related

- [[Archive_Manifest]] · [[Lineage]] · [[Feature_Matrix]]
