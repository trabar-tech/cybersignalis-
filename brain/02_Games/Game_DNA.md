---
type: game-dna
status: verified
updated: 2026-12-15
tags: [dna, pillars, anti-goals, shared]
---

# Game DNA — what both 2D games are (and refuse to be)

> Source: `raw/hollow-vessel/m3.0/public/vault/00_Master_GDD.md` §§1–3, mirrored in `raw/dead-shift/build-a/vault/00_Master_GDD.md`.

## Weighted DNA

| Weight | Touchstone | Contribution |
|---|---|---|
| 70% | *Project Zomboid* | Grounded isometric locomotion, stamina, fatigue, encumbrance (kg), wall cutaway, acoustic ripples, raycast vision cones + decaying memory ghosts, moodle pills, channelled barricading/repairs, looting, scarce loud firearms, quick shove |
| 25% | *SIGNALIS* | Brutalist ship, CRT/analog telemetry, converging focus reticle, stress/sync aim wander, biomechanical dread, deliberate pacing |
| 5% | *Space Station 13* | LOS-honest forensic `Examine` prose + tactile body verbs (grab, choke, shove, throw, restrain, drag, airlock eject) |

**Anti-goals (locked):** no twin-stick arcade shooting; no social deduction/disguise in M1/M2; no omniscient minimap or manifest leaks; no floating MMO quest arrows.

## Pillars (they match word-for-word across both games' vaults)

1. **Mass before spectacle** — every strike, shove, grab, barricade, repair, surgery has wind-up/channel time, stamina cost, noise radius, aftermath.
2. **Sight is finite; memory decays** — raycasted cone + 2.2 m peripheral halo; occluded NPCs never leak live HP/coords, only sound ripples + decaying (~14 s) silhouettes.
3. **Containment over annihilation** — the rogue Replika outclasses any human in melee; answers are luring, trapping, restraint, airlock ejection.
4. **Ship-first crew ecology** — crew NPCs run ship maintenance via GOAP instead of orbiting the player.
5. **Readable psychology** — NPCs evaluate Threat Intent on a ladder; restraint breeds hesitation, brutality breeds panic.

## Shared setting & cast

- A failing industrial salvage ship on one shift (Dead Shift: **ISV Kestrel-9**, 30-min shift; HOLLOW VESSEL: **Pale Horse Mk.II**).
- One tall biomechanical **Replika** loose aboard: **Unit 07** — `LSTR-R9` in Dead Shift, `LSTR-07` in HOLLOW VESSEL (`raw/hollow-vessel/m3.0/src/game/catalog.ts:161`).
- Player is either crew (Dead Shift: `ENG/SEC/MED/CIV` + roster `OPS`; HOLLOW VESSEL: `engineer/surgeon/security/quartermaster`) **or** the Replika (`role: "rogue"` / `faction: "threat"`).
- The airlock is the themed weapon: **LOCK-07** (Dead Shift) / **D-AIRLOCK** (HOLLOW VESSEL).

## Shared simulation contract

- **Fixed timestep 1/30 s** (`FIXED_DT = 1/30` HV `src/game/catalog.ts:15`; `SIM_DT:1/30` DS `CFG`, build-a:1435).
- Tactical pause + `1× / 2× / 4×` speed + hitstop (HV; DS: `setSpeed`/`togglePause`-style via `TAB`/speed controls).
- Moodles/needs: bleed, stress, O₂, fatigue, stamina, encumbrance; wounds by body part; fractures+splints.
- Cyberware/implant slots with **sync drift** as the cost of augmentation.
- Radio/comms, acoustic model, memory ghosts, vents/ducts, barricades, surgery/harvest/morgue, endings + localStorage persistence.

## Related

- [[HOLLOW_VESSEL]] · [[Dead_Shift]] · [[Feature_Matrix]] · [[Glossary]]
