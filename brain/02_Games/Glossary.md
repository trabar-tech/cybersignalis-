---
type: glossary
status: verified
updated: 2026-12-15
tags: [glossary, terms]
---

# Glossary — names to use consistently

The two games use different proper nouns for the same concepts. Pick one canonical name per concept before writing unified code; the **suggested canonical** column follows HOLLOW VESSEL (the spine).

| Concept | HOLLOW VESSEL (m3.0) | Dead Shift (A/B) | Suggested canonical |
|---|---|---|---|
| Ship | **Pale Horse Mk.II** (30×20) | **ISV Kestrel-9** (46×32, "salvage tender") | keep hull name per hull blueprint; default hull = Pale Horse (small) or Kestrel-9 (large) — [[Open_Questions]] Q5 |
| The rogue Replika | **Unit 07** / `LSTR-07` | `LSTR-R9` / "the Rogue" | **Unit 07** (LSTR-07) |
| The airlock weapon | `D-AIRLOCK` (hermetic airlock) | **LOCK-07** / `AIRLOCK-07` (L-07) | airlock room `lock-07` |
| Threat role | `faction:"threat"`, `role:"rogue"` | `kind:"rogue"`, `RG()` | `faction:"threat"` (HV type) |
| Crew roles | engineer / surgeon / security / quartermaster | ENG / SEC / MED / CIV (+ roster OPS) | HV `RoleId` + add `operations` if porting OPS |
| Focus aim | SIGNALIS converging reticle, `FOCUS_TIME` | `updateAim` aim cone | unchanged |
| Moodles | five channels (HP, Bleed, Stress, O₂, Fatigue) + pills | same needs model | unchanged |
| Sync drift | `syncBase + syncDrift`, bands 25/50/75/90 | `syncDrift`, `cyberDriftLoad` | unchanged |
| Memory ghost | `MemoryEntry`, `GHOST_LIFETIME=14` | `mem` + decaying ghost | unchanged |
| Intent/psychology | `HesitationRung` 4 rungs (`PANIC/WARY/HESITATE/COMPLY`) | `intentBand`, `applyIntentCue` | HV `HesitationRung` |
| Duty rotation | `DutyWatch alpha/beta/gamma` × `watch/mess/rest` every 60 s | `onDuty` flag only | HV |
| Claims | absent | `W.claims[key] = {by,t,ttl}` (`claimTask/claimFree`) | port as `g.claims` |
| Vents | `VENTS` crawlspaces (9), 55% detection | airlock decompression ("vent") | say **crawlspace vents** for HV feature, **decompression** for airlock |
| Save | archive + relationships (localStorage) | `snapshotRun` → `SAVE_KEY` | **snapshot** = mid-run; **archive** = run history |
| Seeded run | absent | `seed` (e.g. `KESTREL-7741`) | port `seed` |
| Restoration | `restored` ending (ship systems) | `restore` / `crewRestored` | `restored` |
| Escape | `escape` (shuttle to Bridge) | `pod` (escape pod launch) | `escape` (accept both sources) |
| Ceasefire | `understood` → label `CEASEFIRE` | (no direct equivalent; mercy via intent) | `understood` |
| Endings enum | 7 kinds (`EndingKind`) | 11 narrative keys (`endGame` map) | extend `EndingKind` |

## Related

- [[Game_DNA]] · [[Feature_Matrix]]
