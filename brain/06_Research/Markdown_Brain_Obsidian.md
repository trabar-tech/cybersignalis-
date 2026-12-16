---
type: research
status: researched
updated: 2026-12-15
tags: [research, memory, obsidian, markdown, agents]
---

# Research — the ".md brain" (Obsidian-style persistent memory)

> Question asked: *"use an Obsidian style .md brain for yourself… first search for stuff like this, .md brain."*

## What the pattern is (2025–2026 practice)

Search results converge on one pattern, described in several places as Karpathy's **"LLM wiki"**. [^1][^2][^3]

| Layer | Who writes it | Holds |
|---|---|---|
| **Raw sources** (`_raw/` or `raw/`) | human/tool | immutable inputs — agent reads, never edits |
| **Wiki / vault** | the agent | interlinked markdown notes: summaries, entity/concept pages, comparisons, index, log |
| **Schema** (`CLAUDE.md` / `AGENTS.md`) | human + agent over time | page types, naming, link style, ingest/query/lint workflow |

Mechanics that keep repeating across sources:

- **`index.md`** — a catalog of every page, link + one-line summary. The agent reads it **first**; works at moderate scale without embeddings/RAG.
- **`log.md`** — append-only record of ingests/queries/fixes with greppable headings; gives a fresh session the "what happened" trail.
- **Typed frontmatter** on every note (`type`, `status`, `created`, `updated`, `summary`, `tags`) so tables can be generated (Dataview) and the graph view shows hubs vs orphans.
- **Wikilinks `[[…]]`** between notes — links *carry* meaning: an agent answering a question follows one hop to related notes.
- **Schema file first** — one contract (`AGENT-RULES.md`, with CLAUDE.md / AGENTS.md as one-line pointers) that every agent harness auto-loads, so Codex, Claude Code, Cursor etc. share the same memory.
- **Immutable raw + lint** — because "a page and a raw source disagree, the source wins"; periodic lint finds stale claims, orphans, contradictions. Compounding error is the known failure mode.
- **Write for a future agent** — date facts that change ("as of YYYY-MM-DD"), cite sources verbatim, keep the next session's entry point short.

[^1]: https://aiagentmemory.org/articles/llm-memory-obsidian/ — Karpathy's LLM Wiki pattern: raw/wiki/schema layers, index.md + log.md, ingest→query→lint.
[^2]: https://dev.to/webofmike/persistent-agent-memory-with-an-obsidian-wiki-and-claude-code-cf1 — `_raw/` immutable, `CLAUDE.md` routing schema, wikilinks, orphan page map.
[^3]: https://github.com/louisfb01/obsidian-agent-vault-template and https://www.xda-developers.com/my-obsidian-vault-is-shared-memory-for-claude-code-codex-and-local-llm/ — CLAUDE.md/AGENTS.md pointers; wikilinks followed by agents; shared across tools.

## How it maps onto this repo

| Pattern piece | Here |
|---|---|
| Raw immutable sources | `raw/` (the six extracted archives) — **read-only**, `tools/extract.sh` rebuilds from the zips |
| Wiki | `brain/` (this folder) — you can open `brain/` directly as an Obsidian vault |
| Schema / contract | `AGENTS.md` (authoritative) + `CLAUDE.md` (pointer) |
| Index | `brain/index.md` (catalog) |
| Log | `brain/00_Index/Log.md` (append-only) |
| Handoff | `brain/00_Index/HANDOFF.md` (what the next session reads after index) |
| Typed notes | frontmatter `type/status/updated/tags` on every note |
| Links | `[[Lineage]]`, `[[Feature_Matrix]]`, … in every "Related" section |
| Citations to ground truth | `raw/<game>/<build>/<path>:<line>` |
| Decisions & open questions | `brain/04_Decisions/Decision_Log.md`, `Open_Questions.md` |
| Lint (to do) | see [[Unification_Plan]] Phase 0 "vault lint" |

## Why this beats "just doing" for this task

- **No re-derivation**: the lineage (which of the 6 archives is what) took real inspection; without notes a later session would redo or *guess* it. It's written once in [[Archive_Manifest]]/[[Lineage]] with checksums.
- **No hallucinated APIs**: rules force `grep`-verified citations. The [[API_Map_HOLLOW_VESSEL]] / [[API_Map_Dead_Shift]] notes hold the verified symbol lists, so a plan can't reference an API that doesn't exist (the "context blindness" failure mode described in spec-driven-development research [^4]).
- **Facts can be checked**: every number in the notes came from a command; raw is immutable so we can always re-verify.
- **The user can read and correct it** in Obsidian; a vector store can't be read/fixed like that.

[^4]: https://arxiv.org/pdf/2604.05278 — "Spec Kit Agents: Context-Grounded Agentic Workflows": agents hallucinate APIs/paths when specs aren't grounded by read-only discovery + validation hooks. Also https://dev.to/hannody/spec-driven-development-with-ai-agents-constitutions-checkpoints-and-handoffs-2o8l (constitution → spec → frozen plan → checkpoints → HANDOFF).

## Related

- [[Agent_Environment_Design]] · [[Unification_Plan]]
