// ─── HOLLOW VESSEL · consolidated type contracts ──────────────────────────────
// Single source of truth mirroring [[00_Master_GDD]] … [[06_Milestones_Roadmap]]

import type { Rng } from "./rng";

export type Vec = { x: number; y: number };

export type CameraMode = "iso" | "fp";
export type Faction = "crew" | "threat";
export type RoleId = "engineer" | "surgeon" | "security" | "quartermaster" | "rogue";
export type WeaponId = "none" | "wrench" | "pistol" | "claws" | "scalpel";
export type CyberSlot = "optic" | "spine" | "dermal" | "neural" | "limb";
export type CyberId =
  | "kestrel_optic"
  | "vector_spine"
  | "dermal_weave"
  | "cortisol_dampener"
  | "hydraulic_arm";

export type RoomId =
  | "bridge"
  | "medbay"
  | "engineering"
  | "quarters"
  | "cargo"
  | "airlock"
  | "corridor";

export type AIState =
  | "idle"
  | "patrol"
  | "work"
  | "flee"
  | "hide"
  | "barricade"
  | "plead"
  | "comply"
  | "heal"
  | "fight"
  | "aid"
  | "restrain"
  | "hunt"
  | "retreat"
  | "rescue"
   | "search"
   | "investigate"
  | "harvest"
  | "scavenge"
  | "morgue"
  | "arm"
  | "hold"
  | "rest"
  | "mess"
  | "sabotage"
  | "escort"
  | "bash"
  | "grab"
  | "choke"
  | "throw"
  | "drag"
  | "eject"
  | "downed"
  | "dead";

export type HesitationRung = "PANIC" | "WARY" | "HESITATE" | "COMPLY";
export type DutyWatch = "alpha" | "beta" | "gamma";
export type DutyPhase = "watch" | "mess" | "rest";
export type WorkKind =
  | "restrain"
  | "repair"
  | "barricade"
  | "surgery"
  | "harvest"
  | "sabotage"
  | "swap"
  | "stow";
export type Tone = "alert" | "plea" | "confused" | "order" | "status" | "threat" | "system";

export type SfxKind =
  | "shot"
  | "dryfire"
  | "hit"
  | "swing"
  | "shove"
  | "grab"
  | "throw"
  | "ui"
  | "alarm"
  | "eject"
  | "breach"
  | "lure"
  | "surgery"
  | "repair"
  | "radio"
  | "step"
  | "heartbeat"
  | "slam"
  | "tackle"
  | "door";

export interface SfxEvent {
  kind: SfxKind;
  pos?: Vec;
  gain?: number;
}

export interface LogEntry {
  id: number;
  t: number;
  speaker: string;
  text: string;
  tone: Tone;
  channel: "RADIO" | "LOCAL" | "SHIP";
}

export interface SpeechBark {
  id: number;
  entityId: string;
  text: string;
  tone: Tone;
  t: number;
  life: number;
}

export interface Inventory {
  bandages: number;
  ties: number;
  scrap: number;
  stims: number;
  neuro: number;
}

export type BodyPart = "head" | "torso" | "armL" | "armR" | "legL" | "legR";
export type WoundKind = "laceration" | "claw" | "gunshot" | "fracture" | "bruise";

export interface Wound {
  id: number;
  part: BodyPart;
  kind: WoundKind;  severity: number; // 0..100
  bandaged: boolean;
  splint?: boolean; // fractures only: scrap splint, faster healing, less impairment
  t: number;
}

export interface Appearance {
  skin: string;
  hair: string;
  hairStyle: "crop" | "bob" | "bun" | "buzz" | "long" | "cap";
  build: number; // shoulder width multiplier
  height: number; // overall scale
  suit: string;
  trim: string;
}

export interface Bio {
  age: number;
  pronoun: string;
  origin: string;
  note: string;
}

export interface MemoryEntry {
  pos: Vec;
  facing: number;
  t: number;
  confidence: number;
  action: string;
  downed: boolean;
  dead: boolean;
  faction: Faction;
  callsign: string;
}

export interface HeardSignal {
  id: number;
  eventId: number; // one source event shared by direct hearing and radio copies
  pos: Vec;
  t: number;
  label: string;
  strength: number;
  sourceId: string | null;
  sourceFaction: Faction | null;
  handled: boolean;
  relayed?: boolean;
}

export interface Entity {
  id: string;
  name: string;
  callsign: string;
  faction: Faction;
  role: RoleId;
  pos: Vec;
  vel: Vec; // kinematic knockback / throw impulse
  facing: number;
  hp: number;
  maxHp: number;
  bleed: number;
  stress: number;
  o2: number;
  fatigue: number;
  stamina: number;
  speedBase: number;
  weapon: WeaponId;
  secondaryWeapon: WeaponId;
  ammo: number;
  cyber: CyberId[];
  looseCyber: CyberId[];
  sync: number;
  syncDrift: number; // cumulative drift above installed cyberware baseline
  inventory: Inventory;
  state: AIState;
  stateT: number;
  path: Vec[];
  pathT: number;
  goal: Vec | null;
  goalId: string | null;
  memory: Record<string, MemoryEntry>;
  heardSignals: HeardSignal[];
  investigateSignalId: number | null;
  downed: boolean;
  dead: boolean;
  restrained: boolean;
  unconscious: boolean;
  draggedBy: string | null;
  grabbedBy: string | null;
  grabT: number;
  struggle: number;
  struggleCd: number;
  choke: number;
  chokeHeld: boolean;
  thrownBy: string | null;
  lastAttackT: number;
  nonHostileCd: number;
  swingT: number;
  swingMax: number;
  swingPending: boolean;
  attackCd: number;
  muzzleT: number;
  hitFlashT: number;
  focus: number;
  animT: number;
  traits: string[];
  nonHostileScore: number;
  hostileScore: number;
  quickChatCd: number;
  gesture: number;
  lastSeenThreat: number;
  ejected: boolean;
  bandaged: boolean;
  workT: number;
  workMax: number;
  workKind: WorkKind | null;
  workTarget: string | null;
  workLabel: string;
  spottedPlayer: number;
  bleedDropT: number;
  stepNoiseT: number;
  prone: boolean;
  walkMode: boolean;
  stunT: number;
  downT: number;
  tackleT: number;
  tackleCd: number;
  tackleTargetId: string | null;
  thruDoorId: string | null;
  thruDoorT: number;
  passCreditCd: number;  retreatCd: number;
  struggleWindowT: number;
  lastStrugglePressT: number;
  prevStrugglePressT: number;
  dragRefuseT: number;  rememberedKindness: boolean;  carried?: boolean; // hauled in arms (wife carry) rather than dragged
  stateSince?: number; // when the current crew state began (dwell hysteresis)
  calmUntil?: number; // Unit 07 mourning pause
  mourned?: string[]; // corpses already reacted to
  searchAt?: number; // cooldown timestamp for looking for a missing ally
  friendlyFire?: number; // crew hit by this entity's gunfire
  crewDistrust?: number; // 0..1, raised by witnesses of friendly fire
  sweepUntil?: number; // Unit 07 room-sweep deadline
  sweepPoints?: Vec[]; // planned sweep anchors for the current sweep
  sweepIndex?: number;
  sweepOrigin?: { pos: Vec; t: number }; // last confirmed visual, never live tracking
  sweepHandledAt?: number; // last swept sighting; prevents endless replay
  contactReportedAt?: number; // radio cooldown for verified visual sightings
  contactSeen?: boolean; // true while continuous visual contact is held
  inMorgue?: boolean; // true when stored in Medbay cold storage (distinct from void ejection)
  dutyWatch?: DutyWatch; // M3 rotating shift group (alpha / beta / gamma)
  look: Appearance;
  bio: Bio;
  wounds: Wound[];
  tuckedT: number; // > 0 while resting after being laid in a bunk
}

export interface ShipMap {
  rows: string[];
  w: number;
  h: number;
}

export type PropKind =
  | "console"
  | "bed"
  | "locker"
  | "crate"
  | "reactor"
  | "scrubber"
  | "conduit"
  | "relay"
  | "table"
  | "morgue"
  | "weaponlocker"
  | "pipe"
  | "chair"
  | "autoclave"
  | "bunk"
  | "fuelcell";

export interface Prop {
  id: string;
  kind: PropKind;
  x: number;
  y: number;
  solid: boolean;
  tall: boolean;
  label: string;
  room: RoomId;
}

export interface Door {
  id: string;
  x: number;
  y: number;
  label: string;
  orientation: "h" | "v";
  /** Runtime hatch state (DS door machine). Cloned per-game into `Game.doors`. */
  open: boolean;
  /** Aperture animation 0..1 — passage is possible once past 0.58 (DS `doorPassable`). */
  openT: number;
  /** Auto-close countdown after an actor passes through; 0 = manual control only. */
  closeT: number;
  /** Hatch HP (DS DOOR_HP 140). At 0 the hatch is breached and stays passable. */
  hp: number;
}

export interface Barricade {
  hp: number;
  max: number;
}

/** DS-B task reservation (claims blackboard): namespaced job key -> holder + TTL. */
export interface Claim {
  by: string;
  t: number;
  ttl: number;
}

/** Supply categories a container can hold. `key`/`cyber`/`suit` are DS-protected. */
export type LootKey = "bandages" | "ties" | "scrap" | "stims" | "neuro";

export interface Room {
  id: RoomId;
  code: string;
  name: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  tint: string;
  accent: string;
}

export interface Conduit {
  id: string;
  x: number;
  y: number;
  hp: number;
}

export interface ShipState {
  integrity: number;
  o2Level: number;
  conduits: Conduit[];
  scrubber: { hp: number };
  reactor: { hp: number; output: number };
  comms: { hp: number }; // bridge relay mast: gates all non-PA crew radio traffic
  shuttleReady: boolean;
  autoclaveCharged: boolean;
  launchT: number;
}

export interface GameOptions {
  role: RoleId;
  npcCount: number;
  aggression: number;
  mutation: number;
  traitSpread: number;
  scarcity: number;
  darkness: boolean;
  adaptiveLearning: boolean;
  /** Deterministic seed for the whole simulation (default DEFAULT_SEED in rng.ts). */
  seed?: string;
}

export interface Objective {
  id: string;
  text: string;
  done: boolean;
}

export type EndingKind =
  | "death"
  | "containment"
  | "unit_terminated"
  | "understood"
  | "all_hands_lost"
  | "escape"
  | "restored";

export interface Ending {
  kind: EndingKind;
  title: string;
  subtitle: string;
  body: string;
  canContinue: boolean;
}

export interface Relationship {
  trust: number;
  kills: number;
  shifts: number;
}

export interface RunRecord {
  id: string;
  ending: EndingKind;
  title: string;
  role: RoleId;
  name: string;
  time: number;
  crewAlive: number;
  crewTotal: number;
  at: number;
}

export interface Tracer {
  a: Vec;
  b: Vec;
  t: number;
  maxT: number;
  color: string;
}

export interface FloatText {
  pos: Vec;
  text: string;
  t: number;
  color: string;
}

export interface Particle {
  pos: Vec;
  vel: Vec;
  t: number;
  life: number;
  color: string;
  size: number;
}

export type DecalKind = "blood_drop" | "blood_pool" | "drag_streak" | "splinter" | "scorch";

export interface Decal {
  id: number;
  kind: DecalKind;
  pos: Vec;
  angle: number;
  t: number;
  subject: string;
  room: RoomId;
}

export interface SoundWave {
  id: number;
  pos: Vec;
  t: number;
  dur: number;
  maxR: number;
  color: string;
  label: string;
}

export interface PhantomGhost {
  id: number;
  pos: Vec;
  facing: number;
  t: number;
  life: number;
}

export type LearnedAdaptation =
  | "FAVOURED_SHELTER"
  | "BREACH_DOCTRINE"
  | "BALLISTIC_WEAVE"
  | "SIGNAL_CUTTER"
  | "LURE_SKEPTIC";

export interface AdaptiveState {
  roomHeat: Record<RoomId, number>;
  barricadesSmashed: number;
  shotsEndured: number;
  radioReports: number;
  luresChased: number;
  learned: LearnedAdaptation[];
}

export type ExamineTarget =
  | { kind: "entity"; id: string }
  | { kind: "prop"; id: string }
  | { kind: "door"; id: string }
  | { kind: "decal"; id: number };

export interface ExamineReport {
  id: string;
  target: ExamineTarget;
  title: string;
  subject: string;
  role: string;
  status: string;
  vitals: { label: string; value: string; tone: "good" | "warn" | "bad" }[];
  body: string[];
  implants: string[];
  assessment: string;
  actions: { id: string; label: string; enabled: boolean }[];
}

export interface ValidationRuleResult {
  id: string;
  name: string;
  ok: boolean;
  detail: string;
}

export interface Game {
  time: number;
  simAcc: number;
  speed: number;
  paused: boolean;
  cameraMode: CameraMode;
  zoom: number;
  entities: Entity[];
  playerId: string;
  map: ShipMap;
  barricades: Record<string, Barricade>;
  doors: Door[];
  claims: Record<string, Claim>;
  /** Remaining container contents (locker/crate); NPC scavengers take only what they need. */
  loot: Record<string, Partial<Record<LootKey, number>>>;
  log: LogEntry[];
  logSeq: number;
  barks: SpeechBark[];
  sfxQueue: SfxEvent[];
  objectives: Objective[];
  ending: Ending | null;
  triggeredEndings: EndingKind[];
  endingDismissed: boolean;
  config: GameOptions;
  stats: {
    shotsFired: number;
    hits: number;
    grabs: number;
    throws: number;
    shoves: number;
    kills: number;
    ejects: number;
    repairs: number;
    downed: number;
    barricadesBuilt: number;
    barricadesBreached: number;
    slams: number;
    tackles: number;
    implantsInstalled: number;
  };
  input: {
    up: boolean;
    down: boolean;
    left: boolean;
    right: boolean;
    sprint: boolean;
    aim: boolean;
    choke: boolean;
  };
  aimPoint: Vec;
  effectiveAim: Vec;
  hoverTarget: ExamineTarget | null;
  hoverId: string | null;
  tracers: Tracer[];
  floats: FloatText[];
  particles: Particle[];
  decals: Decal[];
  soundWaves: SoundWave[];
  phantoms: PhantomGhost[];
  morgueStorage: CyberId[];
  adaptive: AdaptiveState;
  ship: ShipState;
  toast: { text: string; t: number } | null;
  threatTrust: number;
  nextId: number;
  hallucinationT: number;
  ejectT: number;
  ejectTargetId: string | null;
  airlockSealed: boolean;
  airlockSealHp: number;
  airlockInitiatorId: string | null;
  coverCache: Record<string, { pos: Vec; t: number }>;
  relationships: Record<string, Relationship>;
  looted: Record<string, boolean>;
  cameraShake: number;
  hitstopT: number;
  heartbeatT: number;
  deaths: number;
  /** Seeded simulation RNG (serializable position for save/restore). */
  rng: Rng;
}
