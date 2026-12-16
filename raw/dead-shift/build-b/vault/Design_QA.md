---
id: Design_QA
title: Phase 1 Design Questions
type: decision-record
status: awaiting-user
version: 0.1.0
updated: 2026-04-14
tags: [phase-gate, questions, decisions]
---

# Design Q&A

Please answer by number; short answers are enough. Proposed defaults are included so you can simply approve or amend them.

1. **Controls:** Approve or revise this mapping: WASD move, hold RMB aim, LMB fire/commit melee, E interact, Q grab/release, F pin/choke, G drag, R shove/throw, Space tactical pause.
2. **Airlock:** Should vacuum exposure be fatal immediately or allow a short recoverable exposure window, and should a breach affect only the Airlock or also Cargo when the inner hatch is open/damaged? Proposed default: interlocked inner/outer hatches, a multi-second cycle, severe exposure that becomes fatal over time, and a warning before emergency override.
3. **Role objectives:** Which outcomes count for each role? Proposed crew wins by escaping with at least one survivor, restoring the ship, or ejecting the Rogue; Rogue wins if the crew is eliminated/ejected or the Shift expires without a crew win. Should the Rogue also have a separate escape objective?
4. **Sync Drift:** Approve the proposed augmentation-load baseline plus extra gain from low O2, high Stress, and implant overuse? Keep effects at 25/50/75/90 with visual noise, aim tremor, short focus interruption, and rare brief control disturbance, or specify different thresholds/effects.
5. **Threat intent bands:** Approve the proposed `-100..+100` model: `>=45` hostile, `20..44` wary, `-19..19` ambiguous, `<=-20` restrained? Are the cue weights in [[03_AI_GOAP_&_Reactions]] acceptable, or should a particular cue dominate?
6. **Witness scope:** Should restraint cues count only when directly seen/heard, with lower-confidence radio reports sharing them? Proposed default: yes; unwitnessed actions never alter an NPC's intent.
7. **Shift clock:** Does the 30-minute Shift timer advance in simulated time and therefore run 2x/4x faster at those speeds, while tactical pause freezes it? Proposed default: yes; Endless has no hard timer.