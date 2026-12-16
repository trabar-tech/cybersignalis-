---
type: open-questions
status: answered (defaults approved 2026-12-15) — see Decision_Log D8
updated: 2026-12-15
tags: [questions, decisions, blockers]
---

# Open Questions — answer by number, short answers are enough

> **Answered: user said "defaults are fine, go!" — all Q1–Q8 defaults accepted (Decision_Log D8).** Kept below as the decision record; resolutions noted inline.

**Q1 — HOLLOW VESSEL `scripts/simtest.ts` crash.**
**RESOLVED (default):** fix the 4 `require()` → static imports; done in Phase 0. The suite passes 23 checks + 3 suite banners, then dies at line 620 (`require is not defined in ES module scope`); 3 more `require()` calls at 657, 899, 952. `ai-regression.ts` passes fully (24 PASS). *Proposed default:* fix `simtest.ts` by converting the 4 `require()` calls to static imports from `../src/game/ai|engine|sim`, re-run, record in [[Test_Gates]]. It's a 4-line fix, Phase 0 item 1.

**Q2 — Dead Shift forks A vs B: which is canonical?**
**RESOLVED (default):** union; B's bonds model, A's stance verbs; union elsewhere. Evidence: A = verbs/stance/containment-state-machine/`slamDoor`/`maybeCrewScavenge`/`claimOwner`; B = `giveItem`/`triggerGrief`/friends-affinity/`vaultOver`/`overclockNode`/`stashBody`/`eject_rogue` goal. Each carries an overlapping but different half of the Overhaul III list; both carry some version of containment, stalking, claims, grief, scavenge. *Proposed default:* **treat them as one feature union** — pick per subsystem the better implementation after reading both: containment → ? (A's state machine actually moves a dragger+operator to LOCK-07; B's `eject_rogue` is a plain GOAP goal, likely lighter); bonds → B's `friendId/affinity/griefFloor` is the newer social model (has 17 `friendId` hits vs A's `mates[]`); verbs → A's stance verbs (`tryTackle/toggleProne/toggleWalk/quickSwap`) on top; B's vault/overclock/stash verbs too. Confirm or state a preferred fork.

**Q3 — m2.9 bunk-reservation tests dropped in m3.0.**
**RESOLVED (default):** verify parity under rotating duty model. m2.9 `ai-regression.ts` had `CREW REST & BUNK RESERVATION` and `BUNK RESERVATION EXCLUSIVITY`; m3.0's list replaces rest logic with duty shifts (`dutyBunkPos`, `SHIFT_PHASE_SECONDS=60`). *Proposed default:* verify bunk exclusivity still holds under the rotating duty model (add a test) before relying on m3.0 as spine. Low risk.

**Q4 — Bonds model when porting to HOLLOW VESSEL.**
**RESOLVED (default):** port build-b's model. A: `mates[]` + `grief/vengeful/broken/morale`. B: `friendId/affinity/griefFloor` + `triggerGrief` (asymmetric affinity, grief persistence, partner-aware flee). HV has only simple `mourning`. *Proposed default:* port **B's** model (it matches Overhaul item 1.5's spec: "asymmetric affinity, grief persistence (stress floor…)").

**Q5 — Ship identity in the unified game.**
**RESOLVED (default):** both hulls as blueprints — Pale Horse default, Kestrel-9 large. HV = *Pale Horse Mk.II* 30×20, 6 rooms; DS = *ISV Kestrel-9* 46×32, 19 rooms + morgue. *Proposed default:* keep **both as hull blueprints** — Pale Horse = compact hull, Kestrel-9 = large hull (HV's own roadmap already has `M3.1 Multi-Hull / Modular Assembler`, `vault/06_Milestones_Roadmap.md:56`). Names stay per-hull.

**Q6 — 3D family disposition.**
**RESOLVED (default):** stays archived in `raw/3d-family/`. `raw/3d-family/{hull-09,vesper}` = 2 separate Three.js first-person prototypes, excluded from unification by user. *Proposed default:* leave untouched under `raw/3d-family/` as reference; do not port or maintain. Confirm they can stay as an archive folder (they're ~1 MB of HTML).

**Q7 — Rust / WASM revisit trigger.**
**RESOLVED (default):** no Rust; revisit only if profiled. Research says stay TypeScript (see [[Rust_For_Web_Games]]). *Proposed default:* no Rust; revisit only if profiling on the merged game shows the sim dominating frame time (not the case at <20 entities/30 Hz). Optional future: one WASM hot kernel behind `wasm-bindgen`.

**Q8 — Scope of the next turn.**
**RESOLVED (default):** execute Phase 0 + Phase 1, stop at review point 2. After you answer Q1–Q5 (or say "use defaults"), do I start executing [[Unification_Plan]] Phase 0+1 (tests fixed, seeded RNG, snapshot save) as the first code checkpoint, or do you want more analysis notes first?

## Related

- [[Decision_Log]] · [[Unification_Plan]] · [[HANDOFF]]
