---
type: comparison
status: verified
updated: 2026-12-15
tags: [deltas, gaps, ports]
---

# Deltas — exactly what must be ported, and where it should land

> The concrete port list derived from [[Feature_Matrix]]. "HV" = `raw/hollow-vessel/m3.0/src/game/`, "DS-a/b" = `raw/dead-shift/build-a|b/index.html`. Line numbers are the source of truth; re-grep before coding.

## A. Dead Shift → HOLLOW VESSEL (content & sim features to port INTO the typed spine)

| # | Feature | DS source (fork:line) | Proposed HV target module | Notes / risk |
|---|---|---|---|---|
| A1 | Seeded RNG (`mulberry32`+`hashSeed`) | a,b ~1113; `seed` config a:8111 | new `src/game/rng.ts`; replace 41 `Math.random()` in `ai.ts` etc. | Determinism prerequisite for save/replay + tests |
| A2 | Mid-run snapshot save/restore | a:3048 `snapshotRun`, 3075 `validSnapshot`, 3092 `restoreWorld`, 1175 `SAVE_KEY` | new `src/game/save.ts` | HV has **no** mid-run save today; keep `hollow_vessel_archive_v1` key separate |
| A3 | 46×32 map with 19 rooms (bridge/spine/quarters/medbay/engineering/cargo/LOCK-07/trunks/ducts/morgue) | a:1449 `ROOM_DEFS` | `ship.ts` (replace 30×20 Pale Horse with big hull, or add hull #2 via blueprint) | Ties to HV roadmap **M3.1 Multi-Hull** — see [[Unification_Plan]] Phase 3 |
| A4 | 6 named crew w/ bio/mates + OPS occupation | a:1576 `CREW_ROSTER` | `catalog.ts` (`CREW_POOL` grows, or a second DS roster preset) | HV already has 12-name pool — reconcile rosters |
| A5 | Stance verbs: `toggleProne`, `toggleWalk`, `tryTackle`, `quickSwap` | a:3597–3633 | `engine.ts` actions + `types.ts` (`Entity.prone/walkMode`) | Needs `models.ts` prone pose (exists for corpses) & `sim.ts` speed table |
| A6 | `slamDoor` (player) + flee door-slam | a:3633; b:2121 (`thruDoor`) | `engine.ts` + `ai.ts` flee branch | — |
| A7 | Watch-mate grief/bonds (`mates`, `grief/vengeful/broken/morale`) **or** `friendId/affinity/griefFloor`+`triggerGrief` | a:1576+; b:2795 | `social.ts` + `types.ts` | Pick one model → [[Open_Questions]] Q4 |
| A8 | `chooseGift`/`giveItem` hand-off | b:4257,4272 | `engine.ts` action + `ai.ts` receiver | — |
| A9 | Claims blackboard | a:4690,4701; b:4823,4825 | `ai.ts` + `Game` state | — |
| A10 | NPC scavenging | a:4754; b:4907–4912, 5406–5435, 8577–8583 | `ai.ts` goal | ✓ P2.3 merged (c=a0c34ae) — `Game.loot` remainder model; protected key/cyber/suit; weapon SEC/brave; `scav:<id>` ttl 25 |
| A11 | Crew coordinated ejection (state machine **or** `eject_rogue` goal) | a:4963 `beginCrewContainment`; b:4952 | `ai.ts` | HV has a crew Contain branch already (`ai.ts:447` → `state="eject"`) — check parity → Q2 |
| A12 | Rogue stalk state | a:5439 `e.stalking`; b:5535 `stalkT` | `ai.ts` threat branch | — |
| A13 | `vaultOver`, `overclockNode`, `stashBody` | b:3514,3533,3546 | `engine.ts` actions | `overclockNode` needs cyberware (HV has it) |
| A14 | Escape pod + launch interlock | `pod` fixture in both | `ship.ts` prop + `engine.ts` ending | DS ending `pod` |
| A15 | 30-min shift timer + `endless` | `SHIFT_LEN:1800` | `engine.ts` timer + `GameOptions` | HV has no hard timer today |
| A16 | 11 narrative endings | `endGame` map (a ~4540–4560) | `catalog.ts` `ALL_ENDINGS` + `engine.ts` `checkEndings` | Reconcile with HV 7 endings |
| A17 | `npcAimAndFire`, friendly-fire blame | b:3623 | `ai.ts` / `sim.ts` | HV already has line-of-fire discipline test |
| A18 | An in-browser `#selftest` harness (`runDeckChecks`) | a:8253 (19) / b (17) | port list as `tsx` tests instead | HV's tests are scripts; keep both styles |

## B. HOLLOW VESSEL → Dead Shift (what DS lacks that HV already has, if DS features are harvested)

- Modular typed architecture, `tsc` gate, 24+23 scripted tests.
- Rotating duty shifts (`social.ts:32–76`, `SHIFT_PHASE_SECONDS=60`), 12-name roster & 12 spawns (11 HANDS).
- Vents / crawlspace network (9 vents, conceal 55%, BFS flanking).
- 2.2 m peripheral vision halo, negative visual evidence / `sweepOrigin`, comms relay sabotage, 5-tactic adaptive window.
- First-person CRT visor (`Tab`), bundle-to-single-HTML toolchain, in-app Vault browser.

## C. Known HV defects to fix while touching it

1. `scripts/simtest.ts` crashes at line 620 on `require()` (also lines 657, 899, 952) → replace with static imports; then suite finishes. → [[Open_Questions]] Q1
2. `scripts/simtest.ts` also calls `startDrag` on line 657 via `require(...)`; check it is exported from `engine.ts` once converted.
3. 42 `Math.random()` calls in `src/game/*.ts` → seeded RNG (A1).
4. m2.9 had bunk-reservation tests that m3.0's suite dropped → confirm the duty-shift rework didn't lose bunk exclusivity → Q3.

## Related

- [[Feature_Matrix]] · [[Unification_Plan]] · [[Open_Questions]]
