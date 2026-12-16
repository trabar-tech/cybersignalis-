---
id: 03_AI_GOAP_&_Reactions
title: Ship-First GOAP and Threat Reactions
type: system-design
status: proposed
version: 0.1.0
updated: 2026-04-14
tags: [ai, goap, crew, intent, radio]
---

# [[03_AI_GOAP_&_Reactions]]

## Goals

Crew members are people with jobs and partial knowledge, not followers that orbit the camera. They maintain the vessel, respond to real needs, and can be diverted by credible evidence. AI decision-making is cheap enough for six active crew and structurally capable of eleven.

The design uses a small goal/action planner with utility-ranked priorities rather than a full commercial GOAP framework. Every sensor result is local and time-stamped. No NPC gets the player position or Rogue state from the entity table unless it has perceived or been told about it.

## NPC data

```ts
interface AIState {
  traitIds: string[];
  occupationId: string;
  currentGoalId: string | null;
  currentActionId: string | null;
  plan: string[];
  planIndex: number;
  lastPlanTick: number;
  homeRoomId: string;
  alertness: number;              // 0..1
  courage: number;                // 0..1
  socialTrust: Record<EntityId, number>;
  memory: PerceptionMemory[];
  reports: IntelReport[];
  intentByTarget: Record<EntityId, ThreatIntentState>;
}

interface Goal {
  id: string;
  desiredFacts: Record<string, boolean | number | string>;
  baseUtility: number;
  urgency: number;
  targetSelector: string;
}

interface Action {
  id: string;
  preconditions: Record<string, boolean | number | string>;
  effects: Record<string, boolean | number | string>;
  durationSeconds: number;
  noise: number;
  risk: number;
  interruptionTags: string[];
}
```

## Traits and occupations

Traits modify utility, thresholds, movement risk, or action speed. They do not grant information.

| Trait | Mechanical effect |
|---|---|
| Brave | Less panic from threat evidence; more likely to hold a useful position |
| Cowardly | Stronger escape/seek-cover utility when threat intent rises |
| Clumsy | More footstep noise and a small chance to interrupt a careful task |
| Paranoid | Investigates unexplained sound sooner, but evidence certainty decays more slowly |
| Surgeon | Faster stabilize/treat actions; prefers Medbay when supplies exist |
| Engineer | Faster repair and better priority for power/O2 failures |

Occupations include at minimum Engineer, Security, Medical, and Civilian. Occupation sets skills, start location, and duty bias. Trait assignment is seeded from the sandbox `crewTraitSpread` value and is visible to the player only when learned/examined.

## Ship-first goal selection

Candidate goals:

1. Respond to immediate danger / escape a confirmed attack.
2. Stabilize a critical personal wound or low oxygen state.
3. Repair critical power, O2 scrubber, conduit, or pressure fault.
4. Assist a known injured crew member or move a body to care when safe.
5. Complete assigned duty (repair, patrol, scrub, medical inventory).
6. Secure a useful door or route when a hostile threat is credible.
7. Investigate a fresh sound or visual clue if risk tolerance allows.
8. Return to home/duty area, rest, or socialize only when urgent needs are clear.

Suggested utility:

```text
utility(goal) = baseUtility
              + 40 * urgency
              + 25 * needMatch
              + 20 * occupationMatch
              + 15 * evidenceConfidence
              - 35 * estimatedRisk * (1 - courage)
              - 10 * travelCost
```

Clamp to a documented range, choose the highest score, then plan a short action sequence. Replan on an invalid precondition, blocked path, critical new evidence, or after a modest interval (proposed 1.5 seconds). Do not replan every tick. A current high-risk action may be interrupted by immediate attack or oxygen emergency.

## Action library for M1/M2

| Action | Preconditions | Effects |
|---|---|---|
| `MoveTo` | Known reachable destination | Position changes along planned path |
| `InspectFixture` | Within interaction range | Updates local condition knowledge |
| `RepairConduit` | Engineer skill, tool, powered access | Improves power/repair condition; takes time |
| `ServiceScrubber` | Scrubber reachable, supplies if required | Improves local O2 quality |
| `TreatWound` | Medical skill or kit, target reachable | Reduces bleed/severity |
| `PatrolRoute` | No urgent goal | Moves between known waypoints and checks visible doors |
| `InvestigateSound` | Sound report confidence above trait threshold | Moves to estimated origin, then re-senses |
| `BarricadeDoor` | M2; suitable door/materials; time to work | Door becomes barricaded; noisy and reversible |
| `HideOrFlee` | Credible danger and viable route/cover | Breaks line of sight, reduces immediate exposure |
| `Comply` | Perceived restraint/ambiguous intent; threat not attacking | Lowers weapon/holds position or follows a short request |
| `CallOut` | New evidence or status change | Emits a structured radio/speech report |

## Contextual Threat Intent

Proximity alone never equals hostility. Each witness maintains an intent estimate for a perceived target. The working scale is `-100..+100`, where negative values indicate restraint/low threat evidence and positive values indicate hostile evidence. Evidence has a source, confidence, tick, and decay. Proposed cue values below are tuning defaults to be confirmed by the Q&A.

| Observed cue | Proposed delta |
|---|---:|
| Target attacks / chases witness | +65 |
| Target visibly armed and aiming | +50 |
| Clearly seen towering biomechanical threat profile | +45 |
| Freshly bloodied target or visible attack on another | +45 |
| Target forces a door / advances while armed | +20 |
| Target stands still and does not approach | -8 after sustained observation |
| Target visibly lowers/stows weapon | -22 |
| Target spares a cornered witness after a clear chance to attack | -35 |
| Target restrains non-lethally instead of striking down | -25 |
| Target turns away / feigns blindness to hiding witness | -18 if directly witnessed |

Evidence is only recorded when the action is within sight, audible, or delivered by a trusted report. A rumor's confidence is lower than direct witnessing. Hostile cues dominate an immediately dangerous event; one calm pose does not erase a witnessed attack. A proposed 30-second half-life slowly returns old evidence toward neutral, while a severe direct attack decays more slowly.

For each new cue, use `score = clamp(score * decayFactor + cueDelta * evidenceConfidence, -100, 100)`. `decayFactor = 0.5 ^ (elapsedSeconds / halfLifeSeconds)`; use a 30-second half-life for ordinary cues and 120 seconds for a direct attack. Radio reports apply their reported confidence (proposed maximum 0.6) and never create a current visual target lock.

Proposed bands:

```text
intent >= +45       HOSTILE: flee, barricade, defend, or beg based on situation/traits
+20 .. +44          WARY: seek cover, call out, avoid approach, prepare a route
-19 .. +19          AMBIGUOUS: hesitate, observe, ask for intent, cautious compliance possible
intent <= -20       RESTRAINED: lower weapon, hold, or cautiously comply if directly addressed
```

These bands do not force identical behavior. A Security NPC may hold a defensive angle at `HOSTILE`; a Cowardly Civilian may flee at `WARY`; a Brave Engineer may finish a critical repair while broadcasting uncertainty. A renewed attack immediately invalidates a compliance action.

### Context reaction state machine

```text
CALM -> ALERT -> ASSESS
                  | hostile evidence + safe route     -> FLEE / HIDE
                  | hostile evidence + duty/weapon      -> FORTIFY / DEFEND
                  | ambiguous evidence                  -> HESITATE / QUESTION
                  | restraint cue + direct request      -> COMPLY / LOWER_WEAPON
                  | threat breaks contact               -> SEARCH_LAST_KNOWN (bounded)
```

`SEARCH_LAST_KNOWN` is based on an observer's fading memory and expires; it is not a tracking hack. Crew may broadcast fear or confusion and still remain physically safe. They are not obligated to sprint into the Rogue to ensure a combat encounter.

## Adaptive-hunter option

When enabled, the Rogue can alter short-term tactics based on events it personally perceived: repeated barricades it encountered, a witnessed escape route, a trap it triggered, or a gunshot it heard. It cannot read a hidden player inventory, unseen room, or future random seed. Adaptation selects among a small set of responses and has cooldowns; it must not become a perfect counter or invalidate a successful tactic.

## Radio and floating callouts

```ts
interface IntelReport {
  id: string;
  senderId: EntityId;
  createdAtTick: number;
  channel: "ENG" | "SEC" | "MED" | "CIV" | "SHIP";
  kind: "STATUS" | "ALERT" | "PLEA" | "UNCERTAIN" | "REQUEST";
  subjectId?: EntityId;
  roomId?: RoomId;
  confidence: number;
  textKey: string;
}
```

Render exact, short, context-based strings in the terminal and as a brief floating callout near the speaker when currently visible:

- `[ENG // STATUS: O2 scrubbers degrading]`
- `[SEC // ALERT: Contact in Medbay - isolating sector]`
- `[CIV // PLEA: Don't shoot, I'm unarmed!]`
- `[SEC // UNCERTAIN: It had me pinned, then let go.]`

Rate-limit repeated lines, deduplicate identical status updates, and keep the event log readable. The terminal is evidence history, not an all-seeing tactical feed. Messages can be late, wrong, or incomplete if the witness is frightened or the ship radio is damaged.

## Evaluation checks

- Crew completes a repair/patrol duty without following the player around.
- NPC does not react to an unseen Rogue entering a remote room.
- Gunshot reaches listeners based on doors and distance; only those listeners report it.
- A direct witness to a weapon-lowered / spared event can hesitate instead of attacking immediately.
- A later attack overrides earlier restraint evidence.
- Cowardly, Brave, Engineer, and Surgeon traits produce distinct but readable decisions.
- With adaptive behavior on, the Rogue responds only to evidence it has received and remains counterable.