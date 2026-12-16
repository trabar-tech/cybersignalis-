// ─── HOLLOW VESSEL · person systems ──────────────────────────────────────────
// Identity (appearance + bio) and PZ-style body-part wounds.
// Pure module: depends only on types, so sim/engine/render/UI can all share it.

import type { Rng } from "./rng";
import type { Appearance, Bio, BodyPart, Entity, RoleId, Wound, WoundKind } from "./types";

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
const pick = <T,>(arr: T[], h: number, salt: number): T => arr[((h >>> salt) + salt) % arr.length];

const SKIN = ["#e8c9a8", "#d9b08c", "#c4946c", "#a9744f", "#8a5a3c", "#6b4530", "#f0d8c0"];
const HAIR = ["#1c1a1c", "#3a2a20", "#5c4030", "#8a6a48", "#b8b0a4", "#6e2e24", "#2a2e3a"];
const STYLES: Appearance["hairStyle"][] = ["crop", "bob", "bun", "buzz", "long", "cap"];

const SUITS: Record<RoleId, { suit: string; trim: string }> = {
  engineer: { suit: "#4d4532", trim: "#e0b25a" },
  surgeon: { suit: "#3c504c", trim: "#8fd6c0" },
  security: { suit: "#343a42", trim: "#d4776a" },
  quartermaster: { suit: "#403a4c", trim: "#b7a6d6" },
  rogue: { suit: "#141216", trim: "#c84b44" },
};

export function makeLook(role: RoleId, key: string): Appearance {
  const h = hash(key);
  if (role === "rogue") {
    return {
      skin: "#ece6dc",
      hair: "#15131a",
      hairStyle: "bob",
      build: 0.92,
      height: 1.42,
      ...SUITS.rogue,
    };
  }
  return {
    skin: pick(SKIN, h, 3),
    hair: pick(HAIR, h, 7),
    hairStyle: pick(STYLES, h, 11),
    build: 0.9 + ((h >>> 15) % 5) * 0.06,
    height: 0.94 + ((h >>> 19) % 5) * 0.03,
    ...SUITS[role],
  };
}

const ORIGINS = ["Rotfront habitat", "Heimat orbital", "Vineta shipyards", "Kitezh relay", "Buyan farms", "Leng mining belt"];
const NOTES = [
  "Keeps a folded photograph in the left breast pocket.",
  "Chews the collar tab when nervous.",
  "Signed on to clear a family debt.",
  "Hums off-key during repairs.",
  "Has not slept properly since the captain went missing.",
  "Counts hatches under their breath.",
  "Still writes letters nobody will receive.",
  "Carries a lucky bolt on a cord.",
];

export function makeBio(role: RoleId, key: string): Bio {
  const h = hash(`${key}:bio`);
  if (role === "rogue") {
    return {
      age: 0,
      pronoun: "she",
      origin: "LSTR-class Replika, serial gouged away",
      note: "Hums something low while she walks. It might be a lullaby.",
    };
  }
  return {
    age: 24 + (h % 33),
    pronoun: pick(["she", "he", "they"], h, 5),
    origin: pick(ORIGINS, h, 9),
    note: pick(NOTES, h, 13),
  };
}

// ─── wounds ──────────────────────────────────────────────────────────────────
export const BODY_PARTS: BodyPart[] = ["head", "torso", "armL", "armR", "legL", "legR"];
export const PART_LABEL: Record<BodyPart, string> = {
  head: "HEAD",
  torso: "TORSO",
  armL: "L.ARM",
  armR: "R.ARM",
  legL: "L.LEG",
  legR: "R.LEG",
};
const KIND_TEXT: Record<WoundKind, string> = {
  laceration: "clean laceration",
  claw: "ragged talon furrows",
  gunshot: "9mm entry wound",
  fracture: "suspected fracture",
  bruise: "deep contusion",
};
const OPEN: WoundKind[] = ["laceration", "claw", "gunshot"];

function rollPart(table: [BodyPart, number][], rng: Rng): BodyPart {
  let r = rng.next();
  for (const [p, w] of table) {
    if (r < w) return p;
    r -= w;
  }
  return "torso";
}

/** Converts a damage event into a located wound (merging with same part+kind). */
export function inflictWound(
  e: Entity,
  cause: string,
  amount: number,
  id: number,
  time: number,
  rng: Rng
): Wound | null {
  if (amount < 5) return null;
  let kind: WoundKind;
  let part: BodyPart;
  if (cause === "gunshot" || cause === "misfire") {
    kind = "gunshot";
    part = rollPart([["torso", 0.45], ["armL", 0.14], ["armR", 0.14], ["legL", 0.11], ["legR", 0.11], ["head", 0.05]], rng);
  } else if (cause === "throw") {
    kind = rng.chance(0.5) ? "fracture" : "bruise";
    part = rollPart([["torso", 0.3], ["armL", 0.15], ["armR", 0.15], ["legL", 0.15], ["legR", 0.15], ["head", 0.1]], rng);
  } else if (cause === "scalpel") {
    kind = "laceration";
    part = rollPart([["torso", 0.45], ["armL", 0.25], ["armR", 0.25], ["head", 0.05]], rng);
  } else {
    kind = e.faction === "crew" ? "claw" : "bruise";
    part = rollPart([["torso", 0.38], ["armL", 0.2], ["armR", 0.2], ["legL", 0.08], ["legR", 0.08], ["head", 0.06]], rng);
  }
  const sev = Math.min(100, amount * 1.1);
  const prev = e.wounds.find((w) => w.part === part && w.kind === kind);
  if (prev) {
    prev.severity = Math.min(100, prev.severity + sev * 0.7);
    prev.bandaged = false;
    prev.t = time;
    return prev;
  }
  const w: Wound = { id, part, kind, severity: sev, bandaged: false, t: time };
  e.wounds.push(w);
  if (e.wounds.length > 8) e.wounds.shift();
  return w;
}

export interface WoundMods {
  speed: number; // multiplier
  aim: number; // accuracy penalty
  melee: number; // damage multiplier
  grip: number; // grapple strength penalty
}

export function woundMods(e: Entity): WoundMods {
  let leg = 0;
  let arm = 0;
  let head = 0;
  for (const w of e.wounds) {
    const s = w.severity * (w.bandaged ? 0.5 : 1) * (w.kind === "fracture" ? 1.4 : 1) * (w.splint ? 0.3 : 1);
    if (w.part === "legL" || w.part === "legR") leg += s;
    else if (w.part === "armL" || w.part === "armR") arm += s;
    else if (w.part === "head") head += s;
  }
  return {
    speed: Math.max(0.45, 1 - leg * 0.006),
    aim: Math.min(0.4, arm * 0.0035 + head * 0.004),
    melee: Math.max(0.5, 1 - arm * 0.006),
    grip: Math.min(2, arm * 0.02),
  };
}

/** Advances healing; returns bleed to add this tick from open, undressed wounds. */
export function tickWounds(e: Entity, dt: number): number {
  if (e.wounds.length === 0) return 0;
  let bleed = 0;
  for (const w of e.wounds) {
    if (e.bandaged && (w.kind !== "fracture" || w.splint)) w.bandaged = true;
    const open = OPEN.includes(w.kind);
    if (open && !w.bandaged) bleed += w.severity * 0.012 * dt;
    if (w.bandaged) w.severity -= (w.splint ? 0.3 : w.kind === "fracture" ? 0.12 : 0.35) * dt;
    else if (!open) w.severity -= 0.18 * dt;
  }
  e.wounds = e.wounds.filter((w) => w.severity > 0.5);
  return bleed;
}

export function partSeverity(
  e: Entity
): Record<BodyPart, { sev: number; bandaged: boolean; splint: boolean; fracture: boolean }> {
  const out = {} as Record<
    BodyPart,
    { sev: number; bandaged: boolean; splint: boolean; fracture: boolean }
  >;
  for (const p of BODY_PARTS) out[p] = { sev: 0, bandaged: true, splint: false, fracture: false };
  for (const w of e.wounds) {
    out[w.part].sev = Math.min(100, out[w.part].sev + w.severity);
    if (!w.bandaged) out[w.part].bandaged = false;
    if (w.kind === "fracture") out[w.part].fracture = true;
    if (w.splint) out[w.part].splint = true;
  }
  for (const p of BODY_PARTS) if (out[p].sev === 0) out[p].bandaged = false;
  return out;
}

export function describeWounds(e: Entity): string[] {
  return e.wounds
    .slice()
    .sort((a, b) => b.severity - a.severity)
    .map((w) => {
      const grade = w.severity > 55 ? "severe" : w.severity > 25 ? "moderate" : "minor";
      return `${PART_LABEL[w.part]} — ${grade} ${KIND_TEXT[w.kind]}, ${w.splint ? "splinted with scrap" : w.bandaged ? "dressed in gauze" : "undressed"}.`;
    });
}

export function describeLook(e: Entity): string {
  if (e.faction === "threat") {
    return "Black bobbed synthetic hair with a blunt fringe frames a porcelain faceplate. Bone-white armour plating over a matte bodysuit; she stands a full head above the tallest crewmember and moves like she is trying not to wake anyone.";
  }
  const hair: Record<Appearance["hairStyle"], string> = {
    crop: "cropped hair",
    bob: "a jaw-length bob",
    bun: "hair pinned in a tight bun",
    buzz: "a regulation buzz cut",
    long: "long hair tucked into the collar",
    cap: "a faded duty cap",
  };
  const build = e.look.build > 1.08 ? "broad-shouldered" : e.look.build < 0.96 ? "slight" : "average build";
  return `${e.bio.age}-year-old from ${e.bio.origin}; ${build}, ${hair[e.look.hairStyle]}. ${e.bio.note}`;
}
