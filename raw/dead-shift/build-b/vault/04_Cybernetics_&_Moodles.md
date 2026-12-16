---
id: 04_Cybernetics_&_Moodles
title: Cybernetics, Survival, and Moodles
type: system-design
status: proposed
version: 0.1.0
updated: 2026-04-14
tags: [survival, cybernetics, moodles, sync-drift, surgery]
---

# [[04_Cybernetics_&_Moodles]]

## Survival readout

The player-facing status system is deliberately small. Five blocks carry the urgent state; detailed causes are available through examination and terminal logs rather than a second dashboard.

| Moodle | Range | Meaning | Main effects |
|---|---:|---|---|
| HP | 0..100 | Immediate physical capacity | At 0, human is incapacitated; wounds and recovery state persist |
| Bleed | 0..100 | Aggregated active blood loss | Drains HP over time and produces blood traces |
| Stress | 0..100 | Acute threat and strain response | Widens aim cone, biases AI reaction, impairs focus |
| O2 | 0..100 | Available oxygen reserve | Low value reduces action endurance; 0 risks collapse |
| Fatigue | 0..100 | Cumulative physical exhaustion | Lowers movement, recovery, and aim acquisition |

Display them as SIGNALIS-inspired phosphor blocks with short labels, a numeric/segmented value, and a restrained severity shift: green/neutral, amber/warning, rust-red/critical. Color is never the only cue. No stat strip of extra resources is added to the first viewport; ammunition, inventory weight, and cyberware appear contextually.

## Baseline survival updates

All rates are per simulated second. M1 tuning uses transparent formulas; avoid hidden rolls on routine depletion.

```text
oxygenDelta = breathable ? +2.0 : -6.0
stressDelta = calmRecovery - threatStress - injuryStress - syncStress
fatigueDelta = exertionRate - restRecovery
bleedDamagePerSecond = sum(activeWound.bleedPerSecond) * woundSeverityFactor
hpDelta = treatmentRecovery - bleedDamagePerSecond - otherDamage
```

`breathable` requires adequate room pressure and oxygen quality. A sealed suit/respirator can change that condition but does not supply infinite oxygen. The ship simulation exposes room pressure and scrubber state, while detailed decompression behavior is specified in [[05_Ship_Map_&_Tooling]].

Proposed moodle bands:

| Value | State |
|---:|---|
| 75..100 | Stable |
| 45..74 | Noticeable strain |
| 20..44 | Impaired |
| 1..19 | Critical |
| 0 | Incapacitated for HP/O2; fully exhausted for Fatigue; active bleeding only when wounds remain |

Fatigue decreases slowly during safe rest and more efficiently in Crew Quarters/Medbay. Stress eases when immediate threat evidence is absent and the actor is not in a dangerous room. Neither stat resets instantly on room transition.

## Encumbrance and stamina relationship

Stamina is a short-duration action pool and is not a sixth HUD moodle. Fatigue is the long arc. Carry weight is derived from equipped and carried item mass:

```text
loadRatio = carriedMass / maxCarryMass
moveMultiplier = clamp(1 - 0.28 * max(0, loadRatio - 0.5), 0.55, 1.0)
staminaCostMultiplier = 1 + 0.75 * max(0, loadRatio - 0.5)
```

Heavy load slows movement and makes combat actions expensive. The HUD can show a brief `LOAD` warning when capacity is exceeded, but the core five moodles remain visually primary.

## Cyberware data and slots

Cyberware is an item plus an installed effect. Installation is an action with time, location, tools, and risk. M1 supports a compact set that proves the loop rather than a large upgrade tree.

```ts
interface CyberwareDefinition {
  id: string;
  slot: "optic" | "neural" | "respiratory" | "limb";
  name: string;
  effects: Record<string, number | boolean>;
  syncLoad: number;               // 0..100 additive load before conditions
  installSeconds: number;
  requiresMedbay: boolean;
  condition: number;              // 0..1
  provenance: "loadout" | "surgery" | "harvested";
  donorId?: EntityId;
}
```

| Example implant | Effect | Trade-off |
|---|---|---|
| Targeting optic | Faster aim focus and reduced cone | Adds Sync Drift load; harvested optic may be damaged |
| Neural stabilizer | Slower stress-driven sway | Uses neural slot and has maintenance risk |
| Respiratory regulator | Improves O2 recovery in thin atmosphere | Does not replace ship air or a pressure suit |
| Reinforced limb | Stronger shove/grapple output | Higher exertion/fatigue and visible biomechanical profile |

Occupation/loadout may start with at most one small implant in the M1 slice. Additional hardware comes from a surgical table or the Morgue/ripperdoc loop. Installed effects are derived from inventory state; never bake a permanent bonus into a character prefab.

## Sync Drift / cyberpsychosis

`syncDrift` is a 0..100 instability value, separate from Stress. It represents mismatch between biological intent and installed signal hardware. Augmentation raises the baseline; damaging use, oxygen debt, and acute stress can push the current value higher. The exact trigger formula and threshold effects are a Q&A lock.

Proposed model for tuning:

```text
syncLoad = sum(installedCyberware.syncLoad * (1.2 - condition * 0.2))
baselineDrift = clamp(syncLoad * 0.45, 0, 55)
driftGainPerSecond = lowO2 * 0.06 + highStress * 0.04 + implantOveruse * 0.10
driftRecoveryPerSecond = safeRest * 0.08 + medbayStabilization * 0.25
syncDrift = clamp(max(baselineDrift, syncDrift + (gain - recovery) * dt), 0, 100)
```

Proposed presentation thresholds:

| Drift | Readout effect |
|---:|---|
| 25 | Brief CRT edge noise, diagnostic ticks in the terminal |
| 50 | Aim tremor/sway pulse and occasional false audio cue, clearly marked as unreliable |
| 75 | Stronger phosphor/geometry glitch; short action delay or focus interruption, never sustained input lock |
| 90+ | Critical sync warning and rare brief control disturbance; player retains a clear recovery action |

These are visual/decision pressures, not an excuse to remove player agency. No fabricated visual enemy is damage-capable or targetable. Auditory hallucinations are mixed separately from authoritative radio traffic. Medbay stabilization and safe rest reduce current drift toward the implant-set baseline, not below it.

## The corpse-to-cyberware loop

```text
Body in world -> examine condition -> choose spacing / drag / harvest
      |                                 |
      | leave as evidence               +-> spend time/tools at Medbay
      |                                      -> yield damaged/usable implant item
      +-> body can be found by crew,       -> install/repair/check provenance
          Rogue, or ship security          -> add Sync Drift load
```

- Harvesting requires a body state, a compatible tool, and an action window; it is never a free inventory pickup.
- A harvested part has condition, donor identity, and a provenance tag. Poor condition reduces effect or raises maintenance risk.
- Dragging a body consumes time, stamina, and movement speed, but can relocate evidence to the Morgue or remove it from a dangerous corridor.
- Body placement, examination, and harvest events can be perceived by witnesses and can change crew intent.
- There is no M1 reward for harvesting every corpse. The risk/reward is the point of the interaction.

## Examination output

Examine text is generated from known facts and observer context, following [[05_Ship_Map_&_Tooling]]. Example:

```text
The optic is seated behind a split brow plate. Its status LED hunts between green and amber.
You can identify a targeting interface, but not whether the neural bus is stable without a diagnostic tool.
```

Avoid omniscient diagnosis. The inspector distinguishes `visible`, `inferred`, and `unknown` facts. An examination may reveal less when the observer is stressed, untrained, or too far from the subject.