// ─── HOLLOW VESSEL · shared constants, catalogues & pure helpers ─────────────

import type {
  LootKey,
  AIState,
  Prop,
  CyberId,
  CyberSlot,
  EndingKind,
  GameOptions,
  RoleId,
  Tone,
  Vec,
  WeaponId,
} from "./types";

export const FIXED_DT = 1 / 30;
export const GHOST_LIFETIME = 14;
export const EJECT_CYCLE = 3.5;
export const LAUNCH_TIME = 8;
export const ENTITY_RADIUS = 0.28;
export const BARRICADE_MAX_HP = 60;
export const BARRICADE_SPLINTER_HP = 30;
export const PERIPHERAL_RANGE = 2.2;
export const MAX_SPRINT_LOAD = 11.5;

// ─── pure math helpers ───────────────────────────────────────────────────────
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const angleDiff = (a: number, b: number) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

export function formatTime(t: number): string {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

// ─── cyberware catalogue ─────────────────────────────────────────────────────
export const CYBERWARE: Record<
  CyberId,
  { name: string; slot: CyberSlot; sync: number; effect: string; short: string; anatomy: string }
> = {
  kestrel_optic: {
    name: "KESTREL OPTICS MK.II",
    slot: "optic",
    sync: 18,
    effect: "Focus lock ×0.55 · accuracy +0.15 · wander ×0.42",
    short: "OPTIC",
    anatomy: "Cranial right-orbital mount; faint amber telemetry reflection on the sclera.",
  },
  vector_spine: {
    name: "VECTOR SPINE",
    slot: "spine",
    sync: 22,
    effect: "Movement +15% · drag speed +25%",
    short: "SPINE",
    anatomy: "Dorsal titanium vertebral bus running C4 to L3 beneath scarred dermis.",
  },
  dermal_weave: {
    name: "DERMAL WEAVE",
    slot: "dermal",
    sync: 25,
    effect: "Max HP +30 · incoming damage & bleed −15%",
    short: "DERMAL",
    anatomy: "Subdermal aramid-carbon lattice visible as hexagonal seams along the collar.",
  },
  cortisol_dampener: {
    name: "CORTISOL DAMPENER",
    slot: "neural",
    sync: 20,
    effect: "Stress gain −35% · steadier aim under fire",
    short: "NEURAL",
    anatomy: "Sub-occipital neuro-regulator porting directly into the vagus nerve.",
  },
  hydraulic_arm: {
    name: "HYDRAULIC ARM",
    slot: "limb",
    sync: 28,
    effect: "Melee +40% · grapple +2.0 · bash +50%",
    short: "LIMB",
    anatomy: "Industrial myomer-piston right forelimb; knuckles scarred with primer paint.",
  },
};

export const ALL_CYBER_IDS: CyberId[] = [
  "kestrel_optic",
  "vector_spine",
  "dermal_weave",
  "cortisol_dampener",
  "hydraulic_arm",
];

export const SLOT_NAMES: Record<CyberSlot, string> = {
  optic: "OPTIC",
  spine: "SPINE",
  dermal: "DERMAL",
  neural: "NEURAL",
  limb: "LIMB",
};

// ─── roles & roster ──────────────────────────────────────────────────────────
export const ROLE_INFO: Record<
  RoleId,
  {
    name: string;
    code: string;
    weapon: WeaponId;
    secondary: WeaponId;
    cyber: CyberId[];
    color: string;
    blurb: string;
    duty: string;
  }
> = {
  engineer: {
    name: "ENGINEER",
    code: "ENG-04",
    weapon: "wrench",
    secondary: "none",
    cyber: [],
    color: "#e0b25a",
    blurb: "Repairs & barricades 1.75× faster. Heavy drop-forged wrench.",
    duty: "Keep the ship breathing.",
  },
  surgeon: {
    name: "SURGEON",
    code: "MED-02",
    weapon: "scalpel",
    secondary: "none",
    cyber: ["cortisol_dampener"],
    color: "#8fd6c0",
    blurb: "Clean implant harvesting, safe surgery, doubled bandage triage.",
    duty: "Keep the crew breathing.",
  },
  security: {
    name: "SECURITY",
    code: "SEC-01",
    weapon: "pistol",
    secondary: "wrench",
    cyber: ["kestrel_optic"],
    color: "#d4776a",
    blurb: "9mm sidearm (6 rds), backup wrench, Kestrel orbital optics.",
    duty: "Contain the unit.",
  },
  quartermaster: {
    name: "QUARTERMASTER",
    code: "LOG-03",
    weapon: "wrench",
    secondary: "none",
    cyber: [],
    color: "#b7a6d6",
    blurb: "Extra zip ties, scrap & lures. Controls every hatch and crate.",
    duty: "Control the corridors.",
  },
  rogue: {
    name: "ROGUE UNIT",
    code: "LSTR-07",
    weapon: "claws",
    secondary: "none",
    cyber: [],
    color: "#c84b44",
    blurb: "Towering Replika. Soothe, tend and carry them to bed — or put them down hard.",
    duty: "Look after them. All of them.",
  },
};

export const SHIFT_PHASE_SECONDS = 60;

export const CREW_POOL: { name: string; role: Exclude<RoleId, "rogue"> }[] = [
  { name: "I. VASQUEZ", role: "quartermaster" },
  { name: "R. OKONKWO", role: "engineer" },
  { name: "M. SATO", role: "surgeon" },
  { name: "D. KOVAC", role: "security" },
  { name: "L. ABARA", role: "engineer" },
  { name: "T. VOSS", role: "quartermaster" },
  { name: "N. HALE", role: "surgeon" },
  { name: "S. BRANDT", role: "security" },
  { name: "K. LINDQVIST", role: "engineer" },
  { name: "E. MORENO", role: "quartermaster" },
  { name: "H. CHO", role: "surgeon" },
  { name: "P. ZIMA", role: "security" },
];

export const TRAITS = [
  "brave",
  "cowardly",
  "clumsy",
  "paranoid",
  "surgeon",
  "engineer",
  "loyal",
  "greedy",
  "insomniac",
] as const;

export const PLAYER_NAMES: Record<Exclude<RoleId, "rogue">, string> = {
  engineer: "A. ROURKE",
  surgeon: "M. SATO",
  security: "D. KOVAC",
  quartermaster: "I. VASQUEZ",
};

// ─── quick-chat lines ────────────────────────────────────────────────────────
export const QUICK_CHAT: Record<RoleId, { label: string; text: string; tone: Tone }[]> = {
  engineer: [
    { label: "STATUS", text: "[STATUS: Conduit integrity falling. Moving to repair.]", tone: "status" },
    { label: "CONTACT", text: "[ALERT: Contact in my sector — between me and the hatch!]", tone: "alert" },
    { label: "HELP", text: "[PLEA: Need cover on the O₂ scrubber — can't hold alone!]", tone: "plea" },
    { label: "BARRICADE", text: "[ORDER: Seal the nearest hatch with scrap!]", tone: "order" },
    { label: "HOLD FIRE", text: "[REPORT: Wait — it stopped moving. Hold fire.]", tone: "confused" },
  ],
  surgeon: [
    { label: "STATUS", text: "[STATUS: Medbay surgical table prepped. Bring the wounded.]", tone: "status" },
    { label: "CONTACT", text: "[ALERT: Contact on me — I'm only carrying a scalpel!]", tone: "alert" },
    { label: "HELP", text: "[PLEA: Restrain it! I cannot operate with it loose!]", tone: "plea" },
    { label: "CONTAIN", text: "[ORDER: Zip-tie the chassis and haul it to the Airlock!]", tone: "order" },
    { label: "HOLD FIRE", text: "[REPORT: It isn't striking. Nobody provoke it.]", tone: "confused" },
  ],
  security: [
    { label: "STATUS", text: "[STATUS: Checking corners. Conserving sidearm rounds.]", tone: "status" },
    { label: "CONTACT", text: "[ALERT: Visual on Unit 07 — clearing line of fire!]", tone: "alert" },
    { label: "BACKUP", text: "[PLEA: Need assistance on my position now!]", tone: "plea" },
    { label: "SEAL UP", text: "[ORDER: Brace hatches and funnel it toward the Airlock!]", tone: "order" },
    { label: "HOLD FIRE", text: "[REPORT: Unit lowered its claws. Holding trigger.]", tone: "confused" },
  ],
  quartermaster: [
    { label: "STATUS", text: "[STATUS: Scrap and zip ties ready. Watching Cargo hatches.]", tone: "status" },
    { label: "CONTACT", text: "[ALERT: Contact in Cargo — tall silhouette in the fog!]", tone: "alert" },
    { label: "UNARMED", text: "[PLEA: Don't strike, I'm stepping back!]", tone: "plea" },
    { label: "BARRICADE", text: "[ORDER: Brace the corridor hatches!]", tone: "order" },
    { label: "LET PASS", text: "[REPORT: It walked right past me without swinging.]", tone: "confused" },
  ],
  rogue: [
    { label: "HUSH", text: "[PLEA: Hush now. Put that down before you hurt yourself.]", tone: "plea" },
    { label: "COME HERE", text: "[PLEA: Come here, little one. You are safe with me.]", tone: "plea" },
    { label: "YOU'RE HURT", text: "[STATUS: You are bleeding. Sit. Let me see it.]", tone: "status" },
    { label: "ENOUGH", text: "[ALERT: That is ENOUGH. Do not make me come over there.]", tone: "threat" },
    { label: "BEDTIME", text: "[PLEA: You have been awake far too long. To your bunks, all of you.]", tone: "plea" },
  ],
};

/** DS protected categories: `key`, `cyber`, `suit` never leave a container for NPC use. */
export const PROTECTED_LOOT_CATEGORIES = new Set(["key", "cyber", "suit"]);

export const LOOT_CATEGORY: Record<LootKey, string> = {
  bandages: "meds",
  stims: "meds",
  neuro: "meds",
  ties: "supply",
  scrap: "supply",
};

/** Base container contents (player loot tables; scarcity divides at grant time). */
export function lootTableFor(prop: Prop): Partial<Record<LootKey, number>> {
  if (prop.id === "medlocker") return { bandages: 2, stims: 1, ties: 1, neuro: 1 };
  if (prop.id === "toollocker") return { scrap: 3, ties: 1 };
  if (prop.kind === "locker") return { bandages: 1, scrap: 2, stims: 1 };
  if (prop.kind === "crate") return { scrap: 2, bandages: 1 };
  return {};
}

export const STATE_LABEL: Record<AIState, string> = {
  idle: "IDLE",
  patrol: "PATROL",
  work: "REPAIRING",
  flee: "FLEEING",
  hide: "HIDING",
  barricade: "SEALING",
  plead: "HESITATING",
  comply: "COMPLYING",
  heal: "TREATING",
  fight: "ENGAGING",
  aid: "TRIAGING",
  restrain: "RESTRAINING",
  hunt: "STALKING",
  retreat: "WITHDRAWING",
  rescue: "CARRYING CREW",
  search: "SEARCHING",
  investigate: "INVESTIGATING",
  harvest: "HARVESTING",
  scavenge: "SCAVENGING",
  morgue: "STORING BODY",
  arm: "ARMING SHUTTLE",
  hold: "HOLDING BRIDGE",
  rest: "OFF-WATCH",
  mess: "MESS BREAK",
  sabotage: "SABOTAGING",
  escort: "ESCORTING",
  bash: "BREACHING",
  grab: "GRABBED",
  choke: "CHOKING",
  throw: "THROWN",
  drag: "HAULING",
  eject: "CYCLING",
  downed: "DOWNED",
  dead: "DECEASED",
};

export const ALL_ENDINGS: { kind: EndingKind; label: string }[] = [
  { kind: "containment", label: "CONTAINMENT" },
  { kind: "restored", label: "RESTORED" },
  { kind: "escape", label: "ESCAPE" },
  { kind: "understood", label: "CEASEFIRE" },
  { kind: "all_hands_lost", label: "ALL LOST" },
  { kind: "unit_terminated", label: "TERMINATED" },
  { kind: "death", label: "DECEASED" },
];

export const MUTATOR_PRESETS: {
  id: string;
  label: string;
  patch: Partial<GameOptions>;
}[] = [
  {
    id: "standard",
    label: "STANDARD",
    patch: {
      npcCount: 5,
      aggression: 1,
      mutation: 1,
      traitSpread: 1,
      scarcity: 1,
      darkness: true,
      adaptiveLearning: true,
    },
  },
  {
    id: "dread",
    label: "DREAD",
    patch: {
      npcCount: 4,
      aggression: 1.5,
      mutation: 1.6,
      traitSpread: 1.4,
      scarcity: 1.6,
      darkness: true,
      adaptiveLearning: true,
    },
  },
  {
    id: "mercy",
    label: "MERCY",
    patch: {
      npcCount: 6,
      aggression: 0.6,
      mutation: 0.5,
      traitSpread: 1.2,
      scarcity: 0.7,
      darkness: true,
      adaptiveLearning: false,
    },
  },
  {
    id: "full_crew",
    label: "11 HANDS",
    patch: {
      npcCount: 11,
      aggression: 1.1,
      mutation: 1.1,
      traitSpread: 1.3,
      scarcity: 1.1,
      darkness: true,
      adaptiveLearning: true,
    },
  },
  {
    id: "sandbox",
    label: "LIT LAB",
    patch: {
      npcCount: 6,
      aggression: 0.8,
      mutation: 0.4,
      traitSpread: 1.5,
      scarcity: 0.6,
      darkness: false,
      adaptiveLearning: true,
    },
  },
];
