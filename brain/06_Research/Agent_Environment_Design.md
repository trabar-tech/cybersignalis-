---
type: research
status: applied
updated: 2026-12-15
tags: [research, environment, workflow, checkpoints, hallucination]
---

# Research — how to shape *my* environment so I don't get lost or hallucinate

> Question asked: *"what's the best way for you to shape your environment to do this task instead of just going ahead and doing, getting lost/hallucinating."*

## What the research says about how agents fail on big tasks

- **Context rot** — a long feature fills the window and quality quietly degrades; the fix is *checkpoint-sized* work, not one giant shot. [^1]
- **Context blindness** — an agent writes internally coherent plans that reference APIs/paths that don't exist in the repo; the fix is *read-only discovery before each phase* + *validating intermediate artifacts* (SPEC → PLAN → TASKS → code) against the repository. [^2]
- **Unreviewable diffs** — plans of 25 tasks executed in one go can't be reviewed; slice into **checkpoints** and stop after each, with a green gate and a note of every deviation. [^1]
- **Session amnesia** — a fresh session re-litigates settled decisions or invents state unless there is a **HANDOFF** doc: orientation order, hard rules, current state, decisions + why, next task, deferred items. [^1]
- **Escape valves** — explicit "stop and ask" points, abort conditions, named files that need approval; small vertical slices that validate the architecture before committing 500 lines. [^3]
- **Doc-first, evidence-driven** — a constitution + spec written before code; plan frozen once approved. [^1][^2][^3]

## The environment I built for this task (and why)

| Mechanism | Where | Failure it prevents |
|---|---|---|
| **Immutable evidence layer** | `raw/` (6 extracted archives) | editing/losing the sources; "the wiki and the code disagree → raw wins" |
| **Reproducible extraction** | `tools/extract.sh` (+sha256 list) | wondering later which zip became which build |
| **Single entry contract** | `AGENTS.md` (authoritative) + `CLAUDE.md` pointer | every new session re-learning layout and rules |
| **Catalog first** | `brain/index.md` → `HANDOFF.md` → `Log.md` | losing the thread across turns/models |
| **Typed, linked notes** | `brain/*/*.md` with frontmatter + `[[wikilinks]]` | orphan facts nobody can find |
| **Citations with `file:line`** | every claim in notes | hallucinated APIs/symbols |
| **Verified symbol maps** | `API_Map_HOLLOW_VESSEL.md`, `API_Map_Dead_Shift.md` | inventing function names while planning |
| **Measured gates** | `tools/verify.sh` → [[Test_Gates]] | assuming tests pass; the `simtest.ts:620` crash was found this way |
| **Decision log + Open questions** | `brain/04_Decisions/` | silently re-deciding settled things; hiding ambiguity |
| **Frozen plan with phases/checkpoints** | [[Unification_Plan]] | unreviewable mega-diff; drifting scope |
| **Out-of-scope note** | [[ThreeD_Family]] | re-opening the 3D question every session |
| **Append-only work log** | `brain/00_Index/Log.md` | no visible trail of what was tried |

## Working protocol (spec-driven, adapted to this repo)

1. **Read** `AGENTS.md` → `brain/index.md` → `HANDOFF.md` → `Log.md` tail.
2. **Ground**: before touching code, `grep` in `raw/` for anything the plan names; update notes if wrong.
3. **Work one checkpoint at a time** (see [[Unification_Plan]] phases). Each checkpoint ends with: gates green (`tools/verify.sh`), tasks ticked, deviations logged in `Log.md`, `HANDOFF.md` state updated.
4. **Stop at the checkpoint boundary** and show the user before continuing — the plan is frozen unless the user amends it (the plan's "Review points" are written into the plan itself).
5. **Never** edit `raw/`; never merge the 3D family; never rewrite everything at once.
6. **When unsure**: write it into `Open_Questions.md` and ask rather than inventing. Small vertical slices first.

## Related

- [[Markdown_Brain_Obsidian]] · [[Unification_Plan]] · [[Decision_Log]]

[^1]: https://dev.to/hannody/spec-driven-development-with-ai-agents-constitutions-checkpoints-and-handoffs-2o8l — constitution/spec/frozen plan/checkpoints/HANDOFF, context rot.
[^2]: https://arxiv.org/pdf/2604.05278 — Spec Kit Agents: discovery + validation hooks; SPEC/PLAN/TASKS grounding; hallucinated APIs.
[^3]: https://blink.new/blog/agentic-coding-best-practices and https://dev.to/lusivision/spec-driven-development-the-new-ai-coding-workflow-24lh — small slices, review points, escape valves, plan mode for multi-file work.
