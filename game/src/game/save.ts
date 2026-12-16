// ─── HOLLOW VESSEL · mid-run snapshot save/restore ───────────────────────────
// Persists a single in-progress shift under its own localStorage key
// (`hollow_vessel_save_v1`), separate from the run archive and cross-shift
// relationships. Snapshots are JSON-safe: the static ship map (`game.map` is
// SHIP_MAP, immutable) and the live `Rng` object are excluded and reattached on
// restore; the RNG's 32-bit position is stored separately so a restored game
// continues the exact same stream.

import { DEFAULT_SEED } from "./rng";
import type { RngState } from "./rng";
import type { Game } from "./types";

export const SAVE_KEY = "hollow_vessel_save_v1";
export const SAVE_VERSION = 1;

export interface RunSnapshot {
  version: number;
  /** wall-clock metadata only — never read by the simulation */
  savedAt: number;
  seed: string;
  rngState: RngState;
  /** JSON-cloned Game fields (everything except `map` and `rng`) */
  data: Record<string, unknown>;
}

/** Fields of Game that are excluded from `data` and reattached at restore. */
const OMIT_KEYS: ReadonlySet<string> = new Set(["map", "rng"]);

/** Take a JSON-safe snapshot of a live Game (deep-cloned via JSON round-trip). */
export function snapshotRun(g: Game): RunSnapshot {
  const data: Record<string, unknown> = {};
  const rec = g as unknown as Record<string, unknown>;
  for (const k of Object.keys(rec)) {
    if (OMIT_KEYS.has(k)) continue;
    data[k] = rec[k];
  }
  const cloned = JSON.parse(JSON.stringify(data)) as Record<string, unknown>;
  return {
    version: SAVE_VERSION,
    savedAt: Date.now(),
    seed: g.config.seed ?? DEFAULT_SEED,
    rngState: g.rng.state(),
    data: cloned,
  };
}

/** Structural validation for snapshots from untrusted storage. */
export function validSnapshot(s: unknown): s is RunSnapshot {
  if (!s || typeof s !== "object") return false;
  const snap = s as Partial<RunSnapshot>;
  if (snap.version !== SAVE_VERSION) return false;
  if (typeof snap.seed !== "string") return false;
  if (typeof snap.savedAt !== "number") return false;
  if (!snap.rngState || typeof snap.rngState.state !== "number") return false;
  const d = snap.data as Record<string, unknown> | undefined;
  if (!d || typeof d !== "object") return false;
  if (typeof d.time !== "number" || !Number.isFinite(d.time)) return false;
  if (typeof d.playerId !== "string") return false;
  if (!Array.isArray(d.entities) || d.entities.length === 0) return false;
  const player = (d.entities as { id?: unknown }[]).find((e) => e && e.id === d.playerId);
  if (!player) return false;
  if (!d.config || typeof d.config !== "object") return false;
  if (!d.ship || typeof d.ship !== "object") return false;
  return true;
}

/**
 * Restore a snapshot onto an existing Game (typically a fresh `createGame`).
 * The static map and the RNG object are kept; the RNG position is rewound to
 * the snapshot's stream position. Does not touch pause/speed — callers decide.
 * Returns false if the snapshot is invalid.
 */
export function restoreWorld(g: Game, s: RunSnapshot): boolean {
  if (!validSnapshot(s)) return false;
  const target = g as unknown as Record<string, unknown>;
  for (const k of Object.keys(s.data)) {
    if (OMIT_KEYS.has(k)) continue;
    target[k] = JSON.parse(JSON.stringify(s.data[k]));
  }
  g.rng.restoreState(s.rngState);
  return true;
}

// ─── localStorage persistence (safe in headless/SSR) ────────────────────────

export function saveRun(g: Game): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(snapshotRun(g)));
    return true;
  } catch {
    return false;
  }
}

export function loadRunSnapshot(): RunSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return validSnapshot(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function clearSavedRun(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SAVE_KEY);
  } catch {
    /* storage unavailable */
  }
}

export function hasSavedRun(): boolean {
  return loadRunSnapshot() !== null;
}

/**
 * Rebuild a playable Game from the stored snapshot. `create` is injected so
 * save.ts stays free of a circular import on engine.ts (pass `createGame`).
 */
export function loadGameFromSnapshot(create: (config: Game["config"]) => Game): Game | null {
  const snap = loadRunSnapshot();
  if (!snap) return null;
  const g = create(snap.data.config as Game["config"]);
  if (!restoreWorld(g, snap)) return null;
  // Resuming a stored shift always starts unpaused at 1× speed.
  g.paused = false;
  g.speed = 1;
  return g;
}
