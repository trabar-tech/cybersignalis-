// ─── HOLLOW VESSEL · core simulation engine & validated actions ──────────────
// Orchestrates fixed-step simulation (1/30s), player actions, kinematics,
// moodles/sync-drift, ship systems, endings, and run-archive persistence.

import { actCrew, actThreat, decideCrewWithDwell, decideThreat, updateAdaptiveLearning } from "./ai";
import { DEFAULT_SEED, createRng } from "./rng";
import { clearSavedRun } from "./save";
import { TILE_H, TILE_W, WALL_H } from "./camera";
import { PART_LABEL, makeBio, makeLook, tickWounds } from "./person";
import {
  lootTableFor,
  ALL_CYBER_IDS,
  ALL_ENDINGS,
  BARRICADE_MAX_HP,
  CREW_POOL,
  CYBERWARE,
  EJECT_CYCLE,
  ENTITY_RADIUS,
  FIXED_DT,
  GHOST_LIFETIME,
  LAUNCH_TIME,
  MUTATOR_PRESETS,
  PLAYER_NAMES,
  QUICK_CHAT,
  ROLE_INFO,
  SLOT_NAMES,
  STATE_LABEL,
  TRAITS,
  angleDiff,
  clamp,
  dist,
  formatTime,
} from "./catalog";
import { contextPrompt, examineAny, examineReport, pickExamineTarget } from "./examine";
import { assignDutyWatch, currentWatchCycle, dutyPhaseOf, watchBellSummary } from "./social";
import {
  AIRLOCK_DOOR,
  AIRLOCK_PANEL_POS,
  CONDUIT_COORDS,
  CREW_SPAWNS,
  DOORS,
  PROPS,
  ROOMS,
  SHIP_MAP,
  THREAT_SPAWN,
  barricadeKey,
  doorOccupied,
  isBlocked,
  isCircleBlocked,
  isInAirlock,
  roomAnchor,
  roomAt,
  roomName,
} from "./ship";
import {
  accuracyOf,
  addDecal,
  applyDamage,
  updateDoors,
  canSee,
  canSeePoint,
  canSprint,
  damageBarricade,
  emitSound,
  encumbranceOf,
  fireSidearm,
  floatText,
  focusTime,
  getPlayer,
  getThreat,
  hesitation,
  hesitationRung,
  isDragging,
  isHolding,
  killEntity,
  moveEntity,  nearestBed,
  nearestDoor,
  nearestEntity,
  nearestProp,
  nearestVisibleEnemy,
  placeBarricade,
  pushSfx,
  radioOnline,
  radioReach,
  RADIO_DEAD_THRESHOLD,
  RADIO_SHORT_THRESHOLD,
  registerHostile,
  registerNonHostile,
  resolveMelee,
  sabotageRelay,
  say,
  spawnBlood,
  spawnSparks,
  speedOf,
  startAirlockCycle,
  storeInMorgue,
  strengthOf,
  syncBaseOf,
  tendWounds,
  throwTarget,
  tuckIn,
  toast,
  viewFov,
  viewRange,
} from "./sim";
import type {
  LootKey,
  CyberId,
  Door,
  Ending,
  EndingKind,
  Entity,
  Game,
  GameOptions,
  Prop,
  RoleId,  Relationship,
  RunRecord,
  Vec,
} from "./types";

// Clean barrel re-exports for UI & renderer consumers
export {
  TILE_W,
  TILE_H,
  WALL_H,
  FIXED_DT,
  GHOST_LIFETIME,
  EJECT_CYCLE,
  LAUNCH_TIME,
  CYBERWARE,
  SLOT_NAMES,
  ROLE_INFO,
  QUICK_CHAT,
  STATE_LABEL,
  ALL_ENDINGS,
  MUTATOR_PRESETS,
  clamp,
  dist,
  angleDiff,
  formatTime,
  getPlayer,
  getThreat,
  isDragging,
  isHolding,
  encumbranceOf,
  canSprint,
  hesitation,
  hesitationRung,
  strengthOf,
  focusTime,
  accuracyOf,
  viewRange,
  viewFov,
  canSee,
  canSeePoint,
  speedOf,
  say,
  storeInMorgue,
  tendWounds,
  radioOnline,
  RADIO_DEAD_THRESHOLD,
  RADIO_SHORT_THRESHOLD,
  currentWatchCycle,
  dutyPhaseOf,
  watchBellSummary,
  examineReport,
  examineAny,
  pickExamineTarget,
  contextPrompt,
};

const ARCHIVE_KEY = "hollow_vessel_archive_v1";

// ─── entity & world construction ─────────────────────────────────────────────
function makeEntity(
  partial: Partial<Entity> & {
    id: string;
    name: string;
    faction: Entity["faction"];
    role: RoleId;
    pos: Vec;
  }
): Entity {
  return {
    callsign: partial.name.split(" ").slice(-1)[0] ?? partial.name,
    vel: { x: 0, y: 0 },
    facing: 0,
    hp: 100,
    maxHp: 100,
    bleed: 0,
    stress: 10,
    o2: 100,
    fatigue: 6,
    stamina: 100,
    speedBase: 2.35,
    weapon: "none",
    secondaryWeapon: "none",
    ammo: 0,
    cyber: [],
    looseCyber: [],
    sync: 0,
    syncDrift: 0,    inventory: { bandages: 2, ties: 1, scrap: 2, stims: 1, neuro: 0 },
    state: "idle",
    stateT: 0,
    path: [],
    pathT: 0,
    goal: null,
    goalId: null,
    memory: {},
    heardSignals: [],
    investigateSignalId: null,
    downed: false,
    dead: false,
    restrained: false,
    unconscious: false,
    draggedBy: null,
    grabbedBy: null,
    grabT: 0,
    struggle: 0,
    struggleCd: 0,
    choke: 0,
    chokeHeld: false,
    thrownBy: null,
    lastAttackT: -99,
    nonHostileCd: 0,
    swingT: 0,
    swingMax: 0.28,
    swingPending: false,
    attackCd: 0,
    muzzleT: 0,
    hitFlashT: 0,
    focus: 0,
    animT: 0,
    traits: [],
    nonHostileScore: 0,
    hostileScore: 0,
    quickChatCd: 0,
    gesture: 0,
    lastSeenThreat: -99,
    ejected: false,
    bandaged: false,
    workT: 0,
    workMax: 2,
    workKind: null,
    workTarget: null,
    workLabel: "",
    spottedPlayer: 0,
    bleedDropT: 1.5,
    stepNoiseT: 0.5,
    passCreditCd: 0,    retreatCd: 0,
    struggleWindowT: 0,
    lastStrugglePressT: -99,
    prevStrugglePressT: -99,
    dragRefuseT: 0,
    rememberedKindness: false,
    look: makeLook(partial.role, partial.name),
    bio: makeBio(partial.role, partial.name),
    wounds: [],
    tuckedT: 0,
    prone: false,
    walkMode: false,
    stunT: 0,
    downT: 0,
    tackleT: 0,
    tackleCd: 0,
    tackleTargetId: null,
    thruDoorId: null,
    thruDoorT: 0,
    ...partial,
    pos: { ...partial.pos },
  };
}

export function createGame(opts: GameOptions): Game {
  const fullOpts: GameOptions = {
    ...opts,
    adaptiveLearning: opts.adaptiveLearning ?? true,
    seed: opts.seed ?? DEFAULT_SEED,
  };
  const rng = createRng(fullOpts.seed ?? DEFAULT_SEED);
  const g: Game = {
    time: 0,
    simAcc: 0,
    speed: 1,
    paused: false,
    cameraMode: "iso",
    zoom: 1,
    entities: [],
    playerId: "",
    map: SHIP_MAP,
    barricades: {},
    doors: DOORS.map((d) => ({ ...d })),
    claims: {},
    loot: Object.fromEntries(
      PROPS.filter((pr) => pr.kind === "locker" || pr.kind === "crate").map((pr) => [pr.id, { ...lootTableFor(pr) }])
    ),
    log: [],
    logSeq: 1,
    barks: [],
    sfxQueue: [],
    objectives: [],
    ending: null,
    triggeredEndings: [],
    endingDismissed: false,
    config: fullOpts,
    stats: {
      shotsFired: 0,
      hits: 0,
      grabs: 0,
      throws: 0,
      shoves: 0,
      kills: 0,
      ejects: 0,
      repairs: 0,
      downed: 0,
      barricadesBuilt: 0,
      barricadesBreached: 0,
      slams: 0,
      tackles: 0,
      implantsInstalled: 0,
    },
    input: {
      up: false,
      down: false,
      left: false,
      right: false,
      sprint: false,
      aim: false,
      choke: false,
    },
    aimPoint: { ...THREAT_SPAWN },
    effectiveAim: { ...THREAT_SPAWN },
    hoverTarget: null,
    hoverId: null,
    tracers: [],
    floats: [],
    particles: [],
    decals: [
      {
        id: 1,
        kind: "blood_pool",
        pos: { x: 4.4, y: 2.7 },
        angle: 0.4,
        t: -120,
        subject: "CAPT. H. VANCE (MISSING)",
        room: "bridge",
      },
      {
        id: 2,
        kind: "drag_streak",
        pos: { x: 13.2, y: 10.1 },
        angle: -0.2,
        t: -60,
        subject: "UNREGISTERED CHASSIS FLUID",
        room: "cargo",
      },
    ],
    soundWaves: [],
    phantoms: [],
    morgueStorage: ["hydraulic_arm", "vector_spine"],
    adaptive: {
      roomHeat: {
        bridge: 0,
        medbay: 0,
        engineering: 0,
        quarters: 0,
        cargo: 0,
        airlock: 0,
        corridor: 0,
      },
      barricadesSmashed: 0,
      shotsEndured: 0,
      radioReports: 0,
      luresChased: 0,
      learned: [],
    },
    ship: {
      integrity: 56,
      o2Level: 58,
      conduits: CONDUIT_COORDS.map((c) => ({ ...c })),
      scrubber: { hp: 57 },
      reactor: { hp: 61, output: 61 },
      comms: { hp: 64 },
      shuttleReady: false,
      autoclaveCharged: true,
      launchT: 0,
    },
    toast: null,
    threatTrust: 0,
    nextId: 10,
    hallucinationT: 10,
    ejectT: 0,
    ejectTargetId: null,    airlockSealed: false,
    airlockSealHp: 0,
    airlockInitiatorId: null,
    coverCache: {},
    relationships: loadRelationships(),
    looted: {},
    cameraShake: 0,
    hitstopT: 0,
    heartbeatT: 0,
    deaths: 0,
    rng,
  };

  const scarce = fullOpts.scarcity;
  const playerIsThreat = fullOpts.role === "rogue";

  if (playerIsThreat) {
    const threat = makeEntity({
      id: "threat",
      name: "UNIT 07",
      faction: "threat",
      role: "rogue",
      pos: THREAT_SPAWN,
      weapon: "claws",
      speedBase: 2.6,
      hp: 220,
      maxHp: 220,
      stress: 0,
      fatigue: 0,      inventory: { bandages: 0, ties: 0, scrap: 2, stims: 0, neuro: 0 },
    });
    g.entities.push(threat);
    g.playerId = threat.id;
    g.aimPoint = { x: THREAT_SPAWN.x + 1.5, y: THREAT_SPAWN.y };
  } else {
    const crewRole = fullOpts.role as Exclude<RoleId, "rogue">;
    const info = ROLE_INFO[crewRole];
    const player = makeEntity({
      id: "player",
      name: PLAYER_NAMES[crewRole],
      faction: "crew",
      role: fullOpts.role,
      pos: CREW_SPAWNS[0],
      weapon: info.weapon,
      secondaryWeapon: info.secondary,
      cyber: [...info.cyber],
      ammo: fullOpts.role === "security" ? 6 : 0,
      inventory: {
        bandages: Math.max(1, Math.round((fullOpts.role === "surgeon" ? 3 : 2) / scarce)),
        ties: fullOpts.role === "quartermaster" ? 3 : 1,        scrap: Math.max(1, Math.round((fullOpts.role === "quartermaster" ? 4 : 2) / scarce)),
        stims: 1,
        neuro: fullOpts.role === "surgeon" ? 1 : 0,
      },
      traits:
        fullOpts.role === "security"
          ? ["brave"]
          : fullOpts.role === "engineer"
            ? ["engineer"]
            : fullOpts.role === "surgeon"
              ? ["surgeon"]
              : ["loyal"],
    });
    player.sync = syncBaseOf(player);
    player.maxHp = 100 + (player.cyber.includes("dermal_weave") ? 30 : 0);
    player.hp = player.maxHp;
    g.entities.push(player);
    g.playerId = player.id;
    g.aimPoint = { x: player.pos.x, y: player.pos.y - 2 };
  }

  // Crew NPCs
  const pool = CREW_POOL.filter(
    (c) => !(fullOpts.role !== "rogue" && c.name === PLAYER_NAMES[fullOpts.role])
  );
  const count = clamp(fullOpts.npcCount, 3, 11);
  for (let i = 0; i < count; i++) {
    const pick = pool[i % pool.length];
    const spawn = CREW_SPAWNS[(i + 1) % CREW_SPAWNS.length];
    const traits: string[] = [];
    const spread = fullOpts.traitSpread;
    if (pick.role === "engineer") traits.push("engineer");
    if (pick.role === "surgeon") traits.push("surgeon");
    if (rng.chance(0.45 * spread)) {
      const t = rng.pick(TRAITS);
      if (!traits.includes(t)) traits.push(t);
    }
    const info = ROLE_INFO[pick.role];
    const npcCyber: CyberId[] = [...info.cyber];
    if (npcCyber.length === 0 && rng.chance(0.38 * spread)) {
      npcCyber.push(ALL_CYBER_IDS[i % ALL_CYBER_IDS.length]);
    }
    const maxHp = 100 + (npcCyber.includes("dermal_weave") ? 30 : 0);
    const e = makeEntity({
      id: `crew-${i}`,
      name: pick.name,
      faction: "crew",
      role: pick.role,
      pos: spawn,
      weapon: info.weapon,
      secondaryWeapon: info.secondary,
      cyber: npcCyber,
      ammo: pick.role === "security" ? Math.max(2, Math.round(4 / scarce)) : 0,
      inventory: {
        bandages: Math.max(1, Math.round(2 / scarce)),
        ties: pick.role === "quartermaster" ? 2 : rng.chance(0.55) ? 1 : 0,
        scrap: Math.max(1, Math.round(2 / scarce)),
        stims: rng.chance(0.4) ? 1 : 0,
        neuro: 0,
      },
      traits,
      maxHp,
      hp: maxHp,
      facing: rng.next() * Math.PI * 2,
      dutyWatch: assignDutyWatch(i),
      state: "patrol",
      goal: roomAnchor(ROOMS[i % (ROOMS.length - 1)].id),
    });
    e.sync = syncBaseOf(e);
    g.entities.push(e);
  }

  // Threat NPC
  if (!playerIsThreat) {
    g.entities.push(
      makeEntity({
        id: "threat",
        name: "UNIT 07",
        faction: "threat",
        role: "rogue",
        pos: THREAT_SPAWN,
        weapon: "claws",
        speedBase: 2.3,
        hp: 220,
        maxHp: 220,
        stress: 0,
        fatigue: 0,        inventory: { bandages: 0, ties: 0, scrap: 0, stims: 0, neuro: 0 },
        state: "patrol",
        goal: roomAnchor("cargo"),
      })
    );
  }  // Cross-shift crew memory: trust and grudges carry over between runs.
  for (const e of g.entities) {
    if (e.faction !== "crew" || e.id === g.playerId) continue;
    const rel = g.relationships[e.name];
    if (!rel) continue;
    e.nonHostileScore = clamp(rel.trust * 0.15, 0, 1.2);
    e.hostileScore = clamp(rel.kills * 0.2, 0, 1.5);
  }
  g.effectiveAim = { ...g.aimPoint };
  g.objectives = buildObjectives(g);
  say(g, "SHIP", "[PA: Shift 01 active. Reactor 61%. Conduits degraded.]", "system", "SHIP");
  say(g, "SHIP", "[PA: Warning — tall unregistered biosignature in Cargo.]", "alert", "SHIP");
  return g;
}

// ─── validated player actions ────────────────────────────────────────────────
function meleeCooldown(e: Entity): number {
  if (e.faction === "threat") return 1.12;
  if (e.weapon === "scalpel") return 0.62;
  return 0.78;
}

export function doAttack(g: Game) {
  if (g.paused || g.ending) return;
  const p = getPlayer(g);
  if (!p || p.dead || p.downed || p.unconscious || p.grabbedBy || p.restrained || p.workT > 0)
    return;
  if (p.attackCd > 0) return;

  if (p.weapon === "pistol") {
    if (p.ammo <= 0) {
      pushSfx(g, "dryfire", p.pos, 0.9);
      toast(
        g,
        p.secondaryWeapon !== "none" ? "SIDEARM DRY — PRESS [X] FOR WRENCH" : "SIDEARM DRY"
      );
      p.attackCd = 0.25;
      return;
    }
    g.stats.shotsFired++;
    p.attackCd = 0.9;
    const moving = g.input.up || g.input.down || g.input.left || g.input.right;
    const acc = accuracyOf(g, p, moving);
    p.focus = 0.1;
    p.stamina = Math.max(0, p.stamina - 6);
    g.cameraShake = Math.max(g.cameraShake, 0.42);
    const target = nearestVisibleEnemy(g, p, 12);
    fireSidearm(g, p, target, acc, 28, 44);
    if (p.sync >= 85 && g.rng.chance(0.2)) misfire(g, p);
  } else {
    if (p.stamina < 8) {
      toast(g, "EXHAUSTED — NO STAMINA");
      return;
    }
    p.attackCd = meleeCooldown(p);
    p.swingMax = 0.28;
    p.swingT = 0.28;
    p.swingPending = true;
    p.stamina = Math.max(0, p.stamina - (p.weapon === "scalpel" ? 9 : 14));
    p.focus = 0;
    pushSfx(g, "swing", p.pos, 0.85);
    emitSound(g, p.pos, p, p.faction === "threat" ? 5 : 3.5, "SWING", "rgba(200,120,110,0.42)");
  }
}

export function doSwapWeapon(g: Game) {
  const p = getPlayer(g);
  if (!p || p.dead || p.downed || p.secondaryWeapon === "none") return;
  const cur = p.weapon;
  p.weapon = p.secondaryWeapon;
  p.secondaryWeapon = cur;
  p.focus = 0;
  pushSfx(g, "ui");
  toast(g, `EQUIPPED ${p.weapon.toUpperCase()}`);
}

// ─── P2.1 tactical verbs (DS: swap / stow / posture / tackle / door slam) ────

/** DS `quickSwap`: 0.45s channel cycling to the next weapon (HV: the other slot). */
export function doQuickSwap(g: Game) {
  const p = getPlayer(g);
  if (!p || p.dead || p.downed || p.unconscious || p.restrained || p.grabbedBy) return;
  if (p.downT > 0 || p.stunT > 0 || p.workT > 0) return;
  if (p.secondaryWeapon === "none") {
    toast(g, "NO SECONDARY WEAPON");
    return;
  }
  p.workMax = 0.45;
  p.workT = p.workMax;
  p.workKind = "swap";
  p.workTarget = p.secondaryWeapon;
  p.workLabel = `SWAPPING TO ${p.secondaryWeapon.toUpperCase()}`;
}

/** DS `stowWeapon`: 0.35s channel lowering the equipped weapon to the empty slot. */
export function doStowWeapon(g: Game) {
  const p = getPlayer(g);
  if (!p || p.dead || p.downed || p.unconscious || p.restrained || p.grabbedBy) return;
  if (p.downT > 0 || p.stunT > 0 || p.workT > 0) return;
  if (p.weapon === "none") return;
  if (p.secondaryWeapon !== "none") {
    toast(g, "HOLSTER FULL — SWAP INSTEAD");
    return;
  }
  p.workMax = 0.35;
  p.workT = p.workMax;
  p.workKind = "stow";
  p.workTarget = p.weapon;
  p.workLabel = `STOWING ${p.weapon.toUpperCase()}`;
}

/** DS `toggleProne`: drop to the deck (crawl) or stand back up. */
export function doToggleProne(g: Game) {
  const p = getPlayer(g);
  if (!p || p.dead || p.downed || p.unconscious || p.restrained || p.grabbedBy) return;
  if (p.downT > 0 || p.stunT > 0 || p.workT > 0) return;
  if (isHolding(g, p) || isDragging(g, p)) {
    toast(g, "CANNOT CHANGE POSTURE WHILE OCCUPIED");
    return;
  }
  p.prone = !p.prone;
  p.focus = 0;
  p.stamina = clamp(p.stamina - 6, 0, 100);
  pushSfx(g, "step", p.pos, 0.5);
  toast(g, p.prone ? "PRONE — CRAWL WITH WASD · [Z] STAND" : "ON YOUR FEET");
}

/** DS `toggleWalk`: quiet walk — slower, much harder to hear. */
export function doToggleWalk(g: Game) {
  const p = getPlayer(g);
  if (!p || p.dead || p.downed || p.unconscious || p.restrained || p.grabbedBy) return;
  if (p.downT > 0 || p.stunT > 0 || p.workT > 0) return;
  p.walkMode = !p.walkMode;
  pushSfx(g, "ui");
  toast(g, p.walkMode ? "QUIET WALK — FOOTSTEPS REDUCED" : "NORMAL MOVEMENT RESTORED");
}

/** DS `tryTackle`: needs a running start; lands stun + knockdown on weakened targets. */
export function doTackle(g: Game): boolean {
  if (g.paused || g.ending) return false;
  const p = getPlayer(g);
  if (!p || p.dead || p.downed || p.unconscious || p.restrained || p.grabbedBy) return false;
  if (p.downT > 0 || p.stunT > 0 || p.prone || p.workT > 0) return false;
  if (isHolding(g, p) || isDragging(g, p)) return false;
  if (!(g.input.sprint && canSprint(g, p))) {
    toast(g, "NEED A RUNNING START");
    return false;
  }
  if (p.tackleCd > 0 || p.stamina < 25) return false;
  const target = nearestEntity(
    g,
    p,
    2.55,
    (e) =>
      !e.dead &&
      !e.downed &&
      e.faction !== p.faction &&
      Math.abs(angleDiff(p.facing, Math.atan2(e.pos.y - p.pos.y, e.pos.x - p.pos.x))) < 1.05
  );
  if (!target) {
    toast(g, "NO TARGET");
    return false;
  }
  p.stamina = clamp(p.stamina - 25, 0, 100);
  p.tackleCd = 2.4;
  p.tackleT = 0.42;
  p.tackleTargetId = target.id;
  p.facing = Math.atan2(target.pos.y - p.pos.y, target.pos.x - p.pos.x);
  emitSound(g, p.pos, p, 6.5, "TACKLE", "rgba(214,164,74,0.55)");
  pushSfx(g, "tackle", p.pos, 0.7);
  toast(g, "TACKLE!");
  return true;
}

/** DS `slamDoor`: kick the hatch shut — hurts whoever is caught in the threshold. */
export function doSlamDoor(g: Game): boolean {
  if (g.paused || g.ending) return false;
  const p = getPlayer(g);
  if (!p || p.dead || p.downed || p.unconscious || p.restrained || p.grabbedBy) return false;
  if (p.downT > 0 || p.stunT > 0 || p.workT > 0) return false;
  const door = nearestDoor(g, p, 2);
  if (!door) return false;
  if (g.airlockSealed && door.id === "D-AIRLOCK") {
    toast(g, "HATCH MAG-SEALED DURING CYCLE");
    return false;
  }
  if (!door.open || door.hp <= 0) return false;
  if (g.barricades[barricadeKey(door.x, door.y)]) {
    toast(g, "HATCH BARRICADED");
    return false;
  }
  if (p.stamina < 10) return false;
  p.stamina = clamp(p.stamina - 10, 0, 100);
  door.open = false;
  door.closeT = 0;
  door.hp = Math.max(1, door.hp - 6);
  g.stats.slams++;
  const center = { x: door.x + 0.5, y: door.y + 0.5 };
  emitSound(g, center, p, 9, "DOOR SLAM", "rgba(214,164,74,0.55)");
  for (const o of g.entities) {
    if (o.id === p.id || o.ejected || o.dead) continue;
    const od = Math.hypot(o.pos.x - center.x, o.pos.y - center.y);
    if (od > 0.85) continue;
    const ang = Math.atan2(o.pos.y - center.y, o.pos.x - center.x);
    applyDamage(g, o, 8, "door slam", p.id);
    if (!o.dead) {
      o.stunT = Math.max(o.stunT, 1.1);
      o.vel.x += Math.cos(ang) * 2.6;
      o.vel.y += Math.sin(ang) * 2.6;
      o.attackCd = Math.max(o.attackCd, 0.7);
    }
  }
  g.cameraShake = Math.max(g.cameraShake, 0.5);
  pushSfx(g, "slam", center, 0.9);
  toast(g, `SLAMMED ${door.label}`);
  return true;
}

/** Gentle manual open/close (DS `toggleDoor`). */
export function doToggleDoor(g: Game): boolean {
  if (g.paused || g.ending) return false;
  const p = getPlayer(g);
  if (!p || p.dead || p.downed || p.unconscious || p.restrained || p.grabbedBy) return false;
  if (p.downT > 0 || p.stunT > 0 || p.workT > 0) return false;
  const door = nearestDoor(g, p, 2);
  if (!door) return false;
  if (g.airlockSealed && door.id === "D-AIRLOCK") {
    toast(g, "HATCH MAG-SEALED DURING CYCLE");
    return false;
  }
  if (door.hp <= 0) {
    toast(g, "HATCH BREACHED");
    return false;
  }
  const center = { x: door.x + 0.5, y: door.y + 0.5 };
  if (door.open) {
    if (doorOccupied(g, door)) {
      toast(g, "THRESHOLD BLOCKED");
      return false;
    }
    door.open = false;
    door.closeT = 0;
    toast(g, `CLOSED ${door.label}`);
  } else {
    door.open = true;
    door.closeT = 0;
    toast(g, `OPENED ${door.label}`);
  }
  pushSfx(g, "door", center, 0.7);
  return true;
}

/** O-key door verb: SLAM while sprinting at an open hatch, otherwise open/close. */
export function doDoorAction(g: Game) {
  const p = getPlayer(g);
  if (!p) return;
  const door = nearestDoor(g, p, 2);
  if (!door) return;
  if (door.open && g.input.sprint && canSprint(g, p)) {
    doSlamDoor(g);
    return;
  }
  doToggleDoor(g);
}

function misfire(g: Game, p: Entity) {
  const victim = nearestEntity(g, p, 6, (e) => e.faction === p.faction);
  toast(g, "NEURAL SYNC MISFIRE!");
  floatText(g, p.pos, "MISFIRE", "#ff6a6a");
  if (victim) {
    applyDamage(g, victim, g.rng.range(12, 22), "misfire", p.id);
    spawnBlood(g, victim.pos, 5, victim.name);
    floatText(g, victim.pos, "FRIENDLY FIRE", "#ff6a6a");
  }
  p.stress = clamp(p.stress + 14, 0, 100);
}

/** Active grapple escape pulse when grabbed (Space / G / E). */
export function doStruggle(g: Game): boolean {
  const p = getPlayer(g);
  if (!p || !p.grabbedBy || p.dead || p.unconscious || p.restrained) return false;  if (p.struggleCd > 0) return true;
  p.struggleCd = 0.18;
  p.prevStrugglePressT = p.lastStrugglePressT;
  p.lastStrugglePressT = g.time;
  p.struggle = Math.min(100, p.struggle + 11);
  const grabber = g.entities.find((x) => x.id === p.grabbedBy);
  if (grabber) grabber.stamina = Math.max(0, grabber.stamina - 4);
  g.cameraShake = Math.max(g.cameraShake, 0.12);
  pushSfx(g, "shove", p.pos, 0.6);
  floatText(g, p.pos, "STRUGGLE!", "#8fd6c0");
  return true;
}

/** Quick PZ-style shove when not grabbing or grabbed (creates breathing room / pushes into airlock). */
export function doShove(g: Game): boolean {
  if (g.paused || g.ending) return false;
  const p = getPlayer(g);
  if (!p || p.dead || p.downed || p.unconscious || p.restrained || p.grabbedBy) return false;
  if (p.attackCd > 0 || p.stamina < 10) return false;
  const target = nearestEntity(
    g,
    p,    2.25,
    (e) =>
      !e.grabbedBy &&
      Math.abs(angleDiff(p.facing, Math.atan2(e.pos.y - p.pos.y, e.pos.x - p.pos.x))) < 1.15
  );
  if (!target) return false;
  p.stamina -= 10;
  p.attackCd = 0.55;
  const force = p.faction === "threat" ? 8.5 : target.faction === "threat" ? 3.8 : 6.2;
  const armBonus = p.cyber.includes("hydraulic_arm") ? 2.2 : 0;
  const ang = Math.atan2(target.pos.y - p.pos.y, target.pos.x - p.pos.x);
  target.vel.x += Math.cos(ang) * (force + armBonus);
  target.vel.y += Math.sin(ang) * (force + armBonus);
  target.attackCd = Math.max(target.attackCd, 0.65);
  if (p.faction === "threat") {
    target.thrownBy = p.id;
    registerHostile(g, p, 0.25);
  }
  g.stats.shoves++;
  g.cameraShake = Math.max(g.cameraShake, 0.16);
  pushSfx(g, "shove", target.pos, 0.85);
  floatText(g, target.pos, "SHOVED", "#e8c98a");
  return true;
}

export function doGrab(g: Game) {
  if (g.paused || g.ending) return;
  const p = getPlayer(g);
  if (!p || p.dead || p.downed || p.unconscious || p.restrained) return;
  if (p.grabbedBy) {
    doStruggle(g);
    return;
  }
  if (isHolding(g, p)) {
    // Release grip cleanly
    const held = isHolding(g, p)!;
    held.grabbedBy = null;
    toast(g, `RELEASED ${held.callsign}`);
    return;
  }
  if (p.attackCd > 0) return;
  const target = nearestEntity(
    g,
    p,
    1.9,
    (e) => !e.grabbedBy && !e.draggedBy && !e.restrained && !e.unconscious && !e.downed
  );
  if (!target) {
    toast(g, "NO TARGET IN GRAPPLE REACH");
    return;
  }
  if (p.stamina < 12) {
    toast(g, "TOO WINDED TO GRAPPLE");
    return;
  }
  p.stamina -= 12;
  p.attackCd = 0.9;
  p.swingMax = 0.2;
  p.swingT = 0.2;
  target.grabbedBy = p.id;
  target.grabT = 0;
  target.struggle = 0;
  target.state = "grab";
  g.stats.grabs++;
  if (p.faction === "threat") registerHostile(g, p, 0.45);
  pushSfx(g, "grab", target.pos, 0.95);
  say(g, target.name, "[ALERT: It has me by the throat!]", "alert", "LOCAL", target.id);
  floatText(g, target.pos, "GRABBED", "#ffd08a");
  emitSound(g, target.pos, p, 4.5, "SCUFFLE");
}

export function setChoke(g: Game, on: boolean) {
  const p = getPlayer(g);
  if (!p) return;
  if (on && !g.paused && !g.ending) {
    if (p.grabbedBy) {
      doStruggle(g);
      return;
    }
    if (!isHolding(g, p)) {
      doShove(g);
      return;
    }
  }
  p.chokeHeld = on && !!isHolding(g, p);
}

export function doThrow(g: Game) {
  if (g.paused || g.ending) return;
  const p = getPlayer(g);
  if (!p || p.dead || p.downed) return;
  const target = isHolding(g, p);
  if (!target) {
    toast(g, "HOLDING NO SUBJECT");
    return;
  }
  if (p.stamina < 10) {
    toast(g, "TOO WINDED TO THROW");
    return;
  }
  p.stamina -= 10;
  p.attackCd = 0.7;
  throwTarget(g, p, target);
}

export function doThrowLure(g: Game) {
  if (g.paused || g.ending) return;
  const p = getPlayer(g);
  if (!p || p.dead || p.downed || p.grabbedBy) return;
  if (p.inventory.scrap <= 0) {
    toast(g, "NO SCRAP FOR SOUND LURE");
    return;
  }
  p.inventory.scrap--;
  const ang = Math.atan2(g.effectiveAim.y - p.pos.y, g.effectiveAim.x - p.pos.x);
  const maxD = Math.min(6.5, Math.max(1.2, dist(p.pos, g.effectiveAim)));
  let lx = p.pos.x;
  let ly = p.pos.y;
  for (let d = 0.35; d <= maxD; d += 0.3) {
    const nx = p.pos.x + Math.cos(ang) * d;
    const ny = p.pos.y + Math.sin(ang) * d;
    if (isBlocked(g.map, g.barricades, Math.floor(nx), Math.floor(ny), g.airlockSealed)) break;
    lx = nx;
    ly = ny;
  }
  pushSfx(g, "lure", { x: lx, y: ly }, 0.9);
  spawnSparks(g, { x: lx, y: ly }, 5, "#e8c98a");
  floatText(g, { x: lx, y: ly }, "CLANG!", "#e8c98a");
  emitSound(g, { x: lx, y: ly }, p, 8.5, "SCRAP LURE", "rgba(232,201,138,0.78)");
  toast(g, "SCRAP LURE THROWN");
}

export function useBandage(g: Game, allyId?: string) {
  const p = getPlayer(g);
  if (!p || p.dead || p.downed) return;
  if (p.faction === "threat") {
    const hurt = nearestEntity(g, p, 2.4, (e) => e.faction === "crew" && (e.downed || e.unconscious || e.bleed > 5));
    if (hurt) tendWounds(g, p, hurt);
    else toast(g, "NO WOUNDED WITHIN REACH");
    return;
  }
  if (p.inventory.bandages <= 0) {
    toast(g, "NO BANDAGES");
    return;
  }
  const target = allyId ? g.entities.find((e) => e.id === allyId) : p;
  if (!target || target.dead) return;
  if (target.id !== p.id && dist(p.pos, target.pos) > 2.8) {
    toast(g, "SUBJECT TOO FAR TO BANDAGE");
    return;
  }
  // Fractures need a scrap splint; if out of scrap, still allow dressing active bleeding/trauma.
  const fracture = target.wounds.find((w) => w.kind === "fracture" && !w.splint);
  const needsGauze =
    target.bleed > 0 ||
    target.hp < target.maxHp ||
    target.downed ||
    target.wounds.some((w) => w.kind !== "fracture" && !w.bandaged);
  if (fracture && p.inventory.scrap >= 1) {
    p.inventory.scrap--;
    fracture.bandaged = true;
    fracture.splint = true;
    p.stress = Math.max(0, p.stress - 8);
    pushSfx(g, "ui");
    toast(g, target.bleed > 0 ? "FRACTURE SPLINTED — [B] AGAIN FOR BLEED" : "FRACTURE SPLINTED");
    say(
      g,
      p.name,
      `[STATUS: Splinted ${target.callsign}'s ${PART_LABEL[fracture.part]} fracture with scrap.]`,
      "status",
      "LOCAL",
      p.id
    );
    return;
  }
  if (!needsGauze) {
    toast(g, fracture ? "FRACTURE NEEDS A SPLINT (1 SCRAP)" : "NO WOUNDS TO DRESS");
    return;
  }
  p.inventory.bandages--;
  const bonus = p.role === "surgeon" || p.traits.includes("surgeon") ? 26 : 14;
  for (const w of target.wounds) {
    if (w.kind !== "fracture" || w.splint) w.bandaged = true;
  }
  target.bleed = 0;
  target.hp = Math.min(target.maxHp, Math.max(target.downed ? 20 : target.hp, target.hp + bonus));
  if (target.downed && target.hp > 0) {
    target.downed = false;
    target.state = "idle";
  }
  target.bandaged = true;
  p.stress = Math.max(0, p.stress - 8);
  pushSfx(g, "ui");
  toast(g, target.id === p.id ? "WOUND DRESSED" : `${target.callsign} STABILISED`);
  say(
    g,
    p.name,
    target.id === p.id
      ? "[STATUS: Wound dressed. Bleeding stopped.]"
      : `[STATUS: Dressed ${target.callsign}'s wounds — back up.]`,
    "status",
    "LOCAL",
    p.id
  );
}

export function useNeuro(g: Game) {
  const p = getPlayer(g);
  if (!p || p.dead || p.downed || p.faction === "threat") return;
  if (p.inventory.neuro <= 0) {
    toast(g, "NO NEURO-SUPPRESSANT");
    return;
  }
  p.inventory.neuro--;
  p.syncDrift = Math.max(0, p.syncDrift - 25);
  p.sync = clamp(syncBaseOf(p) + p.syncDrift, 0, 100);
  p.stress = Math.max(0, p.stress - 15);
  pushSfx(g, "ui");
  toast(g, "NEURO-SUPPRESSANT — SYNC DRIFT -25%");
  say(g, p.name, "[STATUS: Neuro-suppressant in. The static is quieter.]", "status", "LOCAL", p.id);
}

export function useStim(g: Game) {
  const p = getPlayer(g);
  if (!p || p.dead || p.downed) return;
  if (p.inventory.stims <= 0) {
    toast(g, "NO STIMS");
    return;
  }
  p.inventory.stims--;
  p.hp = Math.min(p.maxHp, p.hp + 30);
  p.fatigue = Math.max(0, p.fatigue - 35);
  p.stress = Math.max(0, p.stress - 20);
  p.syncDrift = Math.max(0, p.syncDrift - 5);
  p.stamina = 100;
  pushSfx(g, "ui");
  toast(g, "STIM ADMINISTERED");
  say(g, p.name, "[STATUS: Stim in. Hands steady.]", "status", "LOCAL", p.id);
}

export function startDrag(g: Game, targetId: string, carry = false): boolean {
  const p = getPlayer(g);
  const t = g.entities.find((e) => e.id === targetId);
  if (!p || !t || p.dead || p.downed || t.ejected) return false;
  if (t.draggedBy === p.id) {
    t.draggedBy = null;
    t.carried = false;
    toast(g, `RELEASED ${t.callsign}`);
    return true;
  }
  if (dist(p.pos, t.pos) > 2.8) {
    toast(g, "TOO FAR TO DRAG");
    return false;
  }  if (!t.dead && !t.downed && !t.unconscious && !t.restrained) return false;
  // A merely downed crewmember can weakly refuse being hauled. Unit 07 is exempt.
  if (t.downed && !t.unconscious && !t.dead && !t.restrained && t.dragRefuseT <= 0) {
    const chance = p.faction === "threat" ? 0 : 0.4;
    if (g.rng.chance(chance)) {
      t.dragRefuseT = 5;
      toast(g, `${t.callsign} REFUSES TO BE DRAGGED`);
      say(g, t.name, "[PLEA: No— leave me— I can walk—]", "plea", "LOCAL", t.id);
      return false;
    }
  }
  // Release any previously dragged body
  for (const e of g.entities) {
    if (e.draggedBy === p.id) {
      e.draggedBy = null;
      e.carried = false;
    }
  }
  t.draggedBy = p.id;
  t.carried = carry || p.faction === "threat";
  pushSfx(g, "ui");
  toast(
    g,
    t.carried
      ? t.dead
        ? `CARRYING ${t.callsign} (CORPSE)`
        : `CARRYING ${t.callsign} — [E] AT A BUNK TO TUCK IN`
      : `DRAGGING ${t.callsign} (+6.0 kg)`
  );
  say(
    g,
    p.name,
    p.faction === "threat"
      ? `[PLEA: Up we go, ${t.callsign}. I have you.]`
      : t.carried
        ? `[STATUS: Carrying ${t.callsign} through ${roomName(roomAt(t.pos.x, t.pos.y))}.]`
        : `[STATUS: Hauling ${t.callsign} through ${roomName(roomAt(t.pos.x, t.pos.y))}.]`,
    p.faction === "threat" ? "plea" : "status",
    "LOCAL",
    p.id
  );
  return true;
}

/** Wife carry (Shift+E for crew, E for Unit 07 is the same hold): lift a body into your arms. */
export function doCarry(g: Game): boolean {
  const p = getPlayer(g);
  if (!p || p.dead || p.downed || p.grabbedBy) return false;
  const body = nearestEntity(g, p, 2.4, (e) => e.downed || e.unconscious || e.dead || e.restrained, true);
  if (!body) {
    toast(g, "NO ONE TO CARRY");
    return false;
  }
  return startDrag(g, body.id, true);
}

export function doRestrain(g: Game, targetId?: string): boolean {
  const p = getPlayer(g);
  if (!p || p.dead || p.downed) return false;
  const target = targetId
    ? g.entities.find((e) => e.id === targetId)
    : nearestEntity(g, p, 2.1, (e) => (e.downed || e.unconscious) && !e.dead && !e.restrained);
  if (!target || target.dead || target.restrained || (!target.downed && !target.unconscious)) {
    toast(g, "NO INCAPACITATED SUBJECT");
    return false;
  }
  if (dist(p.pos, target.pos) > 2.8) {
    toast(g, "SUBJECT OUT OF REACH");
    return false;
  }
  if (p.inventory.ties <= 0) {
    toast(g, "NO ZIP TIES");
    return false;
  }
  target.draggedBy = null;
  p.workMax = 2.0;
  p.workT = 2.0;
  p.workKind = "restrain";
  p.workTarget = target.id;
  p.workLabel = `ZIP-TYING ${target.callsign}`;
  pushSfx(g, "ui");
  toast(g, `RESTRAINING ${target.callsign}…`);
  return true;
}

export function abortAirlock(g: Game) {
  if (g.ejectT <= 0) return;
  g.ejectT = 0;
  g.ejectTargetId = null;
  g.airlockSealed = false;
  pushSfx(g, "ui", AIRLOCK_PANEL_POS, 1);
  say(g, "SHIP", "[AIRLOCK: Cycle aborted. Inner hatch unlocked.]", "order", "SHIP");
  toast(g, "AIRLOCK CYCLE ABORTED");
}

export function doEject(g: Game) {
  const p = getPlayer(g);
  if (!p || p.dead || p.downed) return;
  if (g.ejectT > 0) {
    if (g.ejectT > EJECT_CYCLE - 0.5) return; // guard against accidental double-tap
    if (dist(p.pos, AIRLOCK_PANEL_POS) < 2.8 && !isInAirlock(p.pos)) {
      abortAirlock(g);
    } else {
      toast(g, "AIRLOCK CYCLING — ABORT AT CONTROL PANEL");
    }
    return;
  }
  if (isInAirlock(p.pos)) {
    toast(g, "STEP OUTSIDE AIRLOCK BEFORE CYCLING");
    return;
  }
  if (dist(p.pos, AIRLOCK_PANEL_POS) > 3.2 && dist(p.pos, { x: AIRLOCK_DOOR.x + 0.5, y: AIRLOCK_DOOR.y + 0.5 }) > 3.0) {
    toast(g, "MOVE TO AIRLOCK CONTROL PANEL");
    return;
  }
  const occupants = g.entities.filter((e) => e.id !== p.id && !e.ejected && isInAirlock(e.pos));
  if (occupants.length === 0) {
    toast(g, "AIRLOCK CHAMBER EMPTY — LURE OR DRAG TARGET IN");
    return;
  }
  startAirlockCycle(g, p, occupants[0]);
}

export function doInteract(g: Game) {
  if (g.paused || g.ending) return;
  const p = getPlayer(g);
  if (!p || p.dead || p.downed) return;
  if (p.grabbedBy) {
    doStruggle(g);
    return;
  }
  if (p.workT > 0) return;

  const dragged = g.entities.find((e) => e.draggedBy === p.id);
  if (dragged) {
    const drawer = PROPS.find((pr) => pr.kind === "morgue" && Math.hypot(pr.x + 0.5 - p.pos.x, pr.y + 0.5 - p.pos.y) < 2.4);
    if (dragged.dead && drawer && p.faction !== "threat") {
      storeInMorgue(g, p, dragged);
      pushSfx(g, "ui");
      return;
    }
    const bed = dragged.faction === "crew" && !dragged.dead && (p.faction === "threat" || dragged.carried) ? nearestBed(p.pos, 2.2) : undefined;
    if (bed) tuckIn(g, p, dragged, bed);
    else {
      const wasCarried = !!dragged.carried;
      dragged.draggedBy = null;
      dragged.carried = false;
      toast(
        g,
        p.faction === "threat"
          ? `SET ${dragged.callsign} DOWN GENTLY`
          : wasCarried
            ? `SET ${dragged.callsign} DOWN`
            : `RELEASED ${dragged.callsign}`
      );
    }
    pushSfx(g, "ui");
    return;
  }

  const body = nearestEntity(
    g,
    p,
    1.95,
    (e) => e.dead || e.downed || e.unconscious || e.restrained,
    true
  );
  if (body) {
    if (!body.dead && p.inventory.ties > 0 && body.faction === "threat" && !body.restrained) {
      doRestrain(g, body.id);
      return;
    }
    startDrag(g, body.id);
    return;
  }

  const prop = nearestProp(p, 1.95);
  if (prop) {
    interactProp(g, p, prop);
    return;
  }
  const door = nearestDoor(g, p, 1.95);
  if (door) {
    toggleDoorBarricade(g, p, door);
  }
}

export function toggleDoorBarricade(g: Game, p: Entity, door: Door): "channel" | "done" {
  if (g.airlockSealed && door.id === "D-AIRLOCK") {
    toast(g, "HATCH MAG-SEALED DURING CYCLE");
    return "done";
  }
  if (Math.floor(p.pos.x) === door.x && Math.floor(p.pos.y) === door.y) {
    toast(g, "STEP CLEAR OF HATCH THRESHOLD");
    return "done";
  }
  const k = barricadeKey(door.x, door.y);
  const existing = g.barricades[k];
  const isEng = p.role === "engineer" || p.traits.includes("engineer");
  if (existing && existing.hp < existing.max && p.inventory.scrap > 0) {
    p.workMax = isEng ? 0.65 : 1.05;
    p.workT = p.workMax;
    p.workKind = "barricade";
    p.workTarget = door.id;
    p.workLabel = `REINFORCING ${door.label}`;
    return "channel";
  }
  if (existing) {
    delete g.barricades[k];
    p.inventory.scrap++;
    pushSfx(g, "ui", { x: door.x + 0.5, y: door.y + 0.5 });
    toast(g, "BARRICADE PRIED OPEN (+1 SCRAP)");
    return "done";
  }
  if (p.inventory.scrap > 0) {
    p.workMax = isEng ? 0.65 : 1.1;
    p.workT = p.workMax;
    p.workKind = "barricade";
    p.workTarget = door.id;
    p.workLabel = `SEALING ${door.label}`;
    return "channel";
  }
  toast(g, "NEED 1 SCRAP TO BARRICADE");
  return "done";
}

export function interactProp(g: Game, p: Entity, prop: Prop): "channel" | "done" {
  const key = prop.id;
  const scarce = g.config.scarcity;
  const isEng = p.role === "engineer" || p.traits.includes("engineer");

  const loot = (label: string) => {
    const contents = g.loot[key];
    if (g.looted[key] || !contents) {
      toast(g, "CONTAINER EMPTY");
      return;
    }
    g.looted[key] = true;
    const parts: string[] = [];
    for (const k of Object.keys(contents) as LootKey[]) {
      const base = contents[k] ?? 0;
      if (base <= 0) continue;
      const n = Math.max(1, Math.round(base / scarce));
      p.inventory[k] += n;
      parts.push(`${n}× ${k.toUpperCase()}`);
      contents[k] = 0;
    }
    if (!parts.length) {
      toast(g, "CONTAINER EMPTY");
      return;
    }
    pushSfx(g, "ui");
    toast(g, `LOOTED: ${parts.join(" · ")}`);
    say(g, p.name, `[STATUS: ${label} — ${parts.join(", ")}]`, "status", "LOCAL", p.id);
  };

  switch (prop.kind) {
    case "console":
      if (prop.id === "airlock-panel") {
        if (g.ejectT > 0) abortAirlock(g);
        else doEject(g);
      } else if (prop.room === "bridge") {
        if (p.faction === "threat") {
          toast(g, "SHUTTLE LOCKED BY CREW BIOMETRICS");
          break;
        }
        g.ship.shuttleReady = true;
        pushSfx(g, "alarm", p.pos, 0.7);
        toast(g, "SHUTTLE ARMED — HOLD BRIDGE 8s");
        say(g, "SHIP", "[BRIDGE: Escape shuttle armed. Hold Bridge deck for launch.]", "status", "SHIP");
      } else {
        pushSfx(g, "ui");
        toast(g, `${prop.label} — NOMINAL`);
      }
      break;
    case "chair":
      if (p.faction !== "threat") {
        g.ship.shuttleReady = true;
        pushSfx(g, "alarm", p.pos, 0.7);
        toast(g, "SHUTTLE ARMED — HOLD BRIDGE 8s");
      }
      break;
    case "table":
      if (prop.id === "surgery") {
        if (p.looseCyber.length > 0) installCyber(g, p.looseCyber[0]);
        else toast(g, "SURGICAL TABLE — HARVEST AN IMPLANT FIRST");
      } else {
        toast(g, prop.label);
      }
      break;
    case "locker":
      if (prop.id === "medlocker") loot("MED LOCKER");
      else if (prop.id === "toollocker") loot("TOOL LOCKER");
      else loot("CREW LOCKER");
      break;
    case "weaponlocker":
      if (p.faction === "threat") {
        toast(g, "BIOMETRIC LOCK REJECTS CHASSIS");
        break;
      }
      if (!g.looted[key]) {
        g.looted[key] = true;
        const rounds = Math.max(2, Math.round(4 / scarce));
        if (p.weapon !== "pistol") {
          p.secondaryWeapon = p.weapon;
          p.weapon = "pistol";
        }
        p.ammo += rounds;
        pushSfx(g, "ui");
        toast(g, `SIDEARM + ${rounds} ROUNDS ACQUIRED`);
        say(g, "SHIP", "[ARMORY: Sidearm signed out from Cargo locker.]", "alert", "SHIP");
      } else {
        toast(g, "WEAPON LOCKER EMPTY");
      }
      break;
    case "crate":
      loot(prop.label);
      break;
    case "bed":
    case "bunk":
      p.fatigue = Math.max(0, p.fatigue - 45);
      p.stress = Math.max(0, p.stress - 25);
      p.syncDrift = Math.max(0, p.syncDrift - 8);
      p.hp = Math.min(p.maxHp, p.hp + 16);
      pushSfx(g, "ui");
      toast(g, "RESTED — VITALS & SYNC STEADIED");
      break;
    case "morgue":
      if (p.faction === "threat") {
        toast(g, "COLD DRAWERS — NOTHING FOR YOU");
        break;
      }
      if (g.morgueStorage.length > 0) {
        const c = g.morgueStorage.shift()!;
        p.looseCyber.push(c);
        pushSfx(g, "surgery", p.pos, 0.7);
        toast(g, `SALVAGED ${CYBERWARE[c].short} — INSTALL AT SURGICAL TABLE`);
        say(g, p.name, `[STATUS: Retrieved ${CYBERWARE[c].name} from Morgue.]`, "status", "LOCAL", p.id);
      } else {
        toast(g, "MORGUE DRAWERS DEPLETED");
      }
      break;
    case "relay": {
      if (p.faction === "threat") {
        if (g.ship.comms.hp <= 0) {
          toast(g, "COMMS RELAY ALREADY SEVERED");
          break;
        }
        p.workMax = 1.1;
        p.workT = p.workMax;
        p.workKind = "sabotage";
        p.workTarget = prop.id;
        p.workLabel = `SABOTAGING ${prop.label}`;
        pushSfx(g, "ui");
        return "channel";
      }
      if (g.ship.comms.hp >= 99) {
        toast(g, `${prop.label} ALREADY NOMINAL`);
        break;
      }
      p.workMax = isEng ? 1.25 : 2.2;
      p.workT = p.workMax;
      p.workKind = "repair";
      p.workTarget = prop.id;
      p.workLabel = `REPAIRING ${prop.label}`;
      pushSfx(g, "ui");
      return "channel";
    }
    case "reactor":
    case "scrubber":
    case "conduit": {
      const nodeHp =
        prop.kind === "scrubber"
          ? g.ship.scrubber.hp
          : prop.kind === "reactor"
            ? g.ship.reactor.hp
            : g.ship.conduits.find((c) => c.x === prop.x && c.y === prop.y)?.hp ?? 100;
      if (nodeHp >= 99) {
        toast(g, `${prop.label} ALREADY NOMINAL`);
        break;
      }
      p.workMax = isEng ? 1.25 : 2.2;
      p.workT = p.workMax;
      p.workKind = "repair";
      p.workTarget = prop.id;
      p.workLabel = `REPAIRING ${prop.label}`;
      pushSfx(g, "ui");
      return "channel";
    }
    case "fuelcell":
      g.ship.reactor.hp = Math.min(100, g.ship.reactor.hp + 20);
      g.ship.reactor.output = g.ship.reactor.hp;
      pushSfx(g, "repair", p.pos, 0.7);
      toast(g, "FUEL CELL CYCLED (+20% REACTOR)");
      break;
    case "autoclave":
      g.ship.autoclaveCharged = true;
      p.stress = Math.max(0, p.stress - 12);
      pushSfx(g, "repair", p.pos, 0.6);
      toast(g, "SURGICAL INSTRUMENTS STERILISED");
      break;
    default:
      toast(g, prop.label);
      break;
  }
  return "done";
}

export function doQuickChat(g: Game, index: number) {
  const p = getPlayer(g);
  if (!p || p.dead || p.quickChatCd > 0) return;
  const line = QUICK_CHAT[p.role][index];
  if (!line) return;
  p.quickChatCd = 1.1;
  if (p.faction === "crew" && !radioOnline(g)) {
    toast(g, "COMMS RELAY DOWN - RADIO OFFLINE");
    say(g, p.name, "[STATIC: ... ... ...]", "system", "LOCAL", p.id);
    return;
  }
  pushSfx(g, "radio", undefined, 0.7);
  say(g, p.name, line.text, line.tone, "RADIO", p.id);

  if (p.faction === "threat") {
    if (line.tone === "plea" || line.tone === "status") {
      registerNonHostile(g, p, 0.3, "transmitted a calm plea");
    } else if (line.tone === "threat") {
      registerHostile(g, p, 0.3);
    }
  } else if (line.tone === "order") {
    for (const c of g.entities) {
      if (c.faction !== "crew" || c.id === p.id || c.dead || c.downed) continue;
      if (!radioReach(g, p.pos, c.pos)) continue;
      if (dist(c.pos, p.pos) < 14 && c.inventory.scrap > 0 && nearestDoor(g, c, 3.0)) {
        c.state = "barricade";
      }
    }
  } else if (line.tone === "plea") {
    // Rally brave/security/loyal crew within current radio range toward player
    for (const c of g.entities) {
      if (c.faction !== "crew" || c.id === p.id || c.dead || c.downed) continue;
      if (!radioReach(g, p.pos, c.pos)) continue;
      if (c.role === "security" || c.traits.includes("brave") || c.traits.includes("loyal")) {
        c.goal = { ...p.pos };
        c.goalId = "rally";
        c.pathT = 0;
      }
    }
  } else if (line.tone === "confused") {
    for (const c of g.entities) {
      if (c.faction !== "crew" || c.id === p.id || c.dead) continue;
      if (!radioReach(g, p.pos, c.pos)) continue;
      if (dist(c.pos, p.pos) < 14) {
        c.nonHostileScore = clamp(c.nonHostileScore + 0.14, 0, 2.2);
      }
    }
  }
}

export function doGesture(g: Game) {
  const p = getPlayer(g);
  if (!p || p.dead || p.downed) return;
  p.gesture = 3.5;
  p.focus = 0;
  pushSfx(g, "ui");
  if (p.faction === "threat") {
    registerNonHostile(g, p, 0.38, "knelt down with open arms");
    for (const c of g.entities) {
      if (c.faction !== "crew" || c.dead) continue;
      if (dist(c.pos, p.pos) < 5.5 && canSee(g, c, p, false)) c.stress = Math.max(0, c.stress - 14);
    }
    say(g, p.name, "[Shh. It's alright. Nobody is in trouble.]", "plea", "LOCAL", p.id);
  } else {
    say(g, p.name, "[POSTURE: Weapon lowered — hands visible.]", "plea", "LOCAL", p.id);
  }
}

export function toggleCameraMode(g: Game) {
  g.cameraMode = g.cameraMode === "iso" ? "fp" : "iso";
  pushSfx(g, "ui");
  toast(g, g.cameraMode === "fp" ? "EXPERIMENTAL FP VISOR ACTIVE" : "ISOMETRIC TACTICAL CAMERA");
}

export function setZoom(g: Game, z: number) {
  g.zoom = clamp(z, 0.72, 1.48);
}

// ─── cyberware harvest & surgery ─────────────────────────────────────────────
export function harvest(g: Game, targetId: string) {
  const p = getPlayer(g);
  const t = g.entities.find((e) => e.id === targetId);
  if (!p || !t || p.faction === "threat") return;
  if (dist(p.pos, t.pos) > 2.8) {
    toast(g, "MOVE CLOSER TO HARVEST");
    return;
  }
  if (!t.dead && !t.downed) {
    toast(g, "SUBJECT STILL CONSCIOUS");
    return;
  }
  if (!t.cyber.length) {
    toast(g, "NO IMPLANTS TO EXTRACT");
    return;
  }
  const id = t.cyber.shift()!;
  p.looseCyber.push(id);
  const clean = p.role === "surgeon" || p.traits.includes("surgeon");
  if (!clean) {
    p.bleed = clamp(p.bleed + 10, 0, 100);
    p.stress = clamp(p.stress + 10, 0, 100);
    spawnBlood(g, t.pos, 6, t.name);
  }
  pushSfx(g, "surgery", t.pos, 0.85);
  toast(g, `EXTRACTED ${CYBERWARE[id].short} — INSTALL AT MEDBAY SURGERY`);
  say(
    g,
    p.name,
    `[STATUS: Extracted ${CYBERWARE[id].name} from ${t.callsign}${clean ? " cleanly" : " (rough)"}.]`,
    "status",
    "LOCAL",
    p.id
  );
}

export function installCyber(g: Game, id: CyberId) {
  const p = getPlayer(g);
  if (!p || p.faction === "threat") return;
  const idx = p.looseCyber.indexOf(id);
  if (idx < 0) {
    toast(g, "IMPLANT NOT IN POUCH");
    return;
  }
  const surgTable = PROPS.find((pr) => pr.id === "surgery");
  if (!surgTable || Math.hypot(surgTable.x + 0.5 - p.pos.x, surgTable.y + 0.5 - p.pos.y) > 2.8) {
    toast(g, "MOVE TO MEDBAY SURGICAL TABLE TO INSTALL");
    return;
  }
  const slot = CYBERWARE[id].slot;
  if (p.cyber.some((c) => CYBERWARE[c].slot === slot)) {
    toast(g, `${SLOT_NAMES[slot]} SLOT ALREADY OCCUPIED`);
    return;
  }
  p.looseCyber.splice(idx, 1);
  const isSurgeon = p.role === "surgeon" || p.traits.includes("surgeon");
  const sterile = g.ship.autoclaveCharged;
  if (!isSurgeon) {
    p.bleed = clamp(p.bleed + (sterile ? 5 : 12), 0, 100);
    p.stress = clamp(p.stress + 10, 0, 100);
  }
  g.ship.autoclaveCharged = false;
  p.cyber.push(id);
  p.sync = clamp(syncBaseOf(p) + p.syncDrift, 0, 100);
  if (id === "dermal_weave") {
    p.maxHp += 30;
    p.hp += 30;
  }
  g.stats.implantsInstalled++;
  pushSfx(g, "surgery", p.pos, 1);
  toast(g, `INSTALLED ${CYBERWARE[id].name}`);
  say(
    g,
    p.name,
    `[SURGERY: ${CYBERWARE[id].name} spliced online. Sync ${Math.round(p.sync)}%.]`,
    "status",
    "LOCAL",
    p.id
  );
}

export function uninstallCyber(g: Game, id: CyberId) {
  const p = getPlayer(g);
  if (!p || !p.cyber.includes(id)) return;
  p.cyber = p.cyber.filter((c) => c !== id);
  p.looseCyber.push(id);
  p.sync = clamp(syncBaseOf(p) + p.syncDrift, 0, 100);
  if (id === "dermal_weave") {
    p.maxHp = Math.max(50, p.maxHp - 30);
    p.hp = Math.min(p.hp, p.maxHp);
  }
  pushSfx(g, "ui");
  toast(g, `${CYBERWARE[id].short} UNMOUNTED TO POUCH`);
}

// ─── simulation subsystems ───────────────────────────────────────────────────
function completePlayerChannel(g: Game, p: Entity) {
  const kind = p.workKind;
  const targetId = p.workTarget;
  p.workT = 0;
  p.workKind = null;
  p.workTarget = null;
  p.workLabel = "";
  if (!kind || !targetId) return;

  if (kind === "restrain") {
    const t = g.entities.find((e) => e.id === targetId);
    if (t && !t.dead && p.inventory.ties > 0) {
      t.restrained = true;
      t.draggedBy = null;
      p.inventory.ties--;
      pushSfx(g, "repair", t.pos, 0.7);
      say(g, p.name, `[ORDER: ${t.callsign} restrained with zip ties.]`, "order", "RADIO", p.id);
      toast(g, `${t.callsign} RESTRAINED`);
    }
  } else if (kind === "barricade") {
    const d = DOORS.find((x) => x.id === targetId);
    if (d && placeBarricade(g, p, d)) {
      const b = g.barricades[barricadeKey(d.x, d.y)];
      toast(g, b && b.hp === BARRICADE_MAX_HP ? `${d.label} SEALED` : "HATCH REINFORCED");
      say(g, p.name, `[ORDER: ${d.label} braced with scrap.]`, "order", "LOCAL", p.id);
    }
  } else if (kind === "repair") {
    const pr = PROPS.find((x) => x.id === targetId);
    if (!pr) return;
    if (pr.kind === "reactor") {
      g.ship.reactor.hp = 100;
      g.ship.reactor.output = 100;
    } else if (pr.kind === "scrubber") {
      g.ship.scrubber.hp = 100;
    } else if (pr.kind === "conduit") {
      const c = g.ship.conduits.find((cc) => cc.x === pr.x && cc.y === pr.y);
      if (c) c.hp = 100;
    } else if (pr.kind === "relay") {
      g.ship.comms.hp = 100;
    }
    g.stats.repairs++;
    pushSfx(g, "repair", p.pos, 0.9);
    toast(g, `${pr.label} RESTORED`);
    say(g, p.name, `[STATUS: ${pr.label} restored to 100%.]`, "status", "RADIO", p.id);
  } else if (kind === "sabotage") {
    const pr = PROPS.find((x) => x.id === targetId);
    if (pr && pr.kind === "relay") {
      sabotageRelay(g, p, 45);
    }
  } else if (kind === "swap") {
    const cur = p.weapon;
    p.weapon = p.secondaryWeapon;
    p.secondaryWeapon = cur;
    p.focus = 0;
    pushSfx(g, "ui");
    toast(g, `EQUIPPED ${p.weapon.toUpperCase()}`);
  } else if (kind === "stow") {
    if (p.weapon !== "none" && p.secondaryWeapon === "none") {
      p.secondaryWeapon = p.weapon;
      p.weapon = "none";
    }
    p.focus = 0;
    pushSfx(g, "ui");
    toast(g, "WEAPON STOWED");
  }
}

function updateEffectiveAim(g: Game) {
  const p = getPlayer(g);
  if (!p) {
    g.effectiveAim = { ...g.aimPoint };
    return;
  }
  const opticDamp = p.cyber.includes("kestrel_optic") ? 0.42 : 1;
  const stressAmt = Math.max(0, p.stress - 30) * 0.0065;
  const fatigueAmt = Math.max(0, p.fatigue - 45) * 0.004;
  const syncAmt = Math.max(0, p.sync - 60) * 0.006;
  const amp = (stressAmt + fatigueAmt + syncAmt) * opticDamp * (1 - p.focus * 0.45);
  g.effectiveAim = {
    x: g.aimPoint.x + Math.sin(g.time * 3.1 + 0.7) * amp + Math.cos(g.time * 7.3) * amp * 0.4,
    y: g.aimPoint.y + Math.cos(g.time * 2.7 + 1.9) * amp + Math.sin(g.time * 6.1) * amp * 0.4,
  };
}

function updatePlayer(g: Game, dt: number) {
  const p = getPlayer(g);
  if (!p) return;
  p.struggleCd = Math.max(0, p.struggleCd - dt);
  p.quickChatCd = Math.max(0, p.quickChatCd - dt);
  p.muzzleT = Math.max(0, p.muzzleT - dt);
  p.hitFlashT = Math.max(0, p.hitFlashT - dt);
  p.stunT = Math.max(0, p.stunT - dt);
  p.tackleCd = Math.max(0, p.tackleCd - dt);
  if (p.downT > 0) {
    p.downT = Math.max(0, p.downT - dt);
    if (p.downT === 0) {
      p.prone = false;
      p.stress = clamp(p.stress + 22, 0, 100);
    }
  }
  if (p.dead) {
    p.state = "dead";
    return;
  }
  if (p.downed) {
    p.state = "downed";
    return;
  }
  if (p.downT > 0) {
    p.state = "downed";
    return;
  }
  p.attackCd = Math.max(0, p.attackCd - dt);
  p.gesture = Math.max(0, p.gesture - dt);
  if (p.swingT > 0) {
    p.swingT -= dt;
    if (p.swingT <= 0 && p.swingPending) {
      p.swingPending = false;
      resolveMelee(g, p);
    }
  }

  let sx = 0;
  let sy = 0;
  if (g.input.left) sx -= 1;
  if (g.input.right) sx += 1;
  if (g.input.up) sy -= 1;
  if (g.input.down) sy += 1;
  const moving = !!(sx || sy);

  if (p.workT > 0) {
    if (moving || p.grabbedBy) {
      p.workT = 0;
      p.workKind = null;
      p.workTarget = null;
      p.workLabel = "";
      toast(g, "ACTION CANCELLED");
    } else {
      p.workT -= dt;
      if (p.workT <= 0) completePlayerChannel(g, p);
    }
  }

  if (moving && !p.grabbedBy && !p.draggedBy && !p.restrained && !p.unconscious && p.workT <= 0 && p.stunT <= 0) {
    let dx = 0;
    let dy = 0;
    if (g.cameraMode === "fp") {
      const fwd = -sy;
      const strafe = sx;
      const cos = Math.cos(p.facing);
      const sin = Math.sin(p.facing);
      dx = cos * fwd - sin * strafe;
      dy = sin * fwd + cos * strafe;
    } else {
      dx = sx / TILE_W + sy / TILE_H;
      dy = sy / TILE_H - sx / TILE_W;
    }
    const len = Math.hypot(dx, dy) || 1;
    const sprinting = g.input.sprint && canSprint(g, p);
    moveEntity(g, p, dx / len, dy / len, dt, sprinting);
    p.animT += dt * (sprinting ? 10 : 7);
    if (g.cameraMode === "fp") {
      g.aimPoint = {
        x: p.pos.x + Math.cos(p.facing) * 4,
        y: p.pos.y + Math.sin(p.facing) * 4,
      };
    }
  }

  if (g.cameraMode === "iso") {
    p.facing = Math.atan2(g.effectiveAim.y - p.pos.y, g.effectiveAim.x - p.pos.x);
  }
  if (!p.grabbedBy && !p.draggedBy && p.workT <= 0) {
    p.state = moving ? "patrol" : "idle";
  }

  const ft = focusTime(g, p);
  if (g.input.aim && p.weapon === "pistol" && !isDragging(g, p)) {
    p.focus = Math.min(1, p.focus + dt / ft);
  } else {
    p.focus = Math.max(0, p.focus - dt * 0.85);
  }
  p.chokeHeld = g.input.choke && !!isHolding(g, p);

  // Heartbeat pulse under dread or critical HP
  if (p.faction === "crew" && (p.stress > 68 || p.hp < 32)) {
    g.heartbeatT -= dt;
    if (g.heartbeatT <= 0) {
      g.heartbeatT = p.hp < 32 ? 0.72 : 1.05;
      pushSfx(g, "heartbeat", undefined, p.hp < 32 ? 0.85 : 0.55);
    }
  }

}

/**
 * R1: the shuttle countdown is crew-wide, not player-only. Any living crew
 * holding the Bridge arms the launch, so the shift can complete on its own.
 */
function updateLaunch(g: Game, dt: number) {
  if (!g.ship.shuttleReady || g.triggeredEndings.includes("escape") || g.ending) {
    g.ship.launchT = Math.max(0, g.ship.launchT - dt * 2);
    return;
  }
  const holding = g.entities.filter(
    (e) => e.faction === "crew" && !e.dead && !e.ejected && roomAt(e.pos.x, e.pos.y) === "bridge"
  );
  if (holding.length === 0) {
    g.ship.launchT = Math.max(0, g.ship.launchT - dt * 2);
    return;
  }
  g.ship.launchT += dt * Math.min(2, holding.length);
  if (g.ship.launchT >= LAUNCH_TIME) setEnding(g, "escape");
}

function updateEntity(g: Game, e: Entity, dt: number) {
  e.attackCd = Math.max(0, e.attackCd - dt);
  e.struggleCd = Math.max(0, e.struggleCd - dt);
  e.gesture = Math.max(0, e.gesture - dt);
  e.muzzleT = Math.max(0, e.muzzleT - dt);
  e.hitFlashT = Math.max(0, e.hitFlashT - dt);
  e.retreatCd = Math.max(0, e.retreatCd - dt);
  e.quickChatCd = Math.max(0, e.quickChatCd - dt);
  e.stunT = Math.max(0, e.stunT - dt);
  e.tackleCd = Math.max(0, e.tackleCd - dt);
  if (e.downT > 0) {
    e.downT = Math.max(0, e.downT - dt);
    if (e.downT === 0) {
      e.prone = false;
      if (e.faction !== "threat") e.stress = clamp(e.stress + 22, 0, 100);
    }
  }
  if (e.thruDoorId) {
    e.thruDoorT -= dt;
    const hd = g.doors.find((x) => x.id === e.thruDoorId);
    if (!hd || hd.id === "D-AIRLOCK" || e.thruDoorT <= 0) {
      e.thruDoorId = null;
    } else {
      const center = { x: hd.x + 0.5, y: hd.y + 0.5 };
      if (
        hd.open &&
        hd.hp > 0 &&
        !g.barricades[barricadeKey(hd.x, hd.y)] &&
        !doorOccupied(g, hd) &&
        dist(e.pos, center) > 1.3
      ) {
        hd.open = false;
        hd.closeT = 0;
        emitSound(g, center, e, 7, "DOOR SLAM", "rgba(214,164,74,0.55)");
        e.thruDoorId = null;
      }
    }
  }
  e.heardSignals = e.heardSignals.filter((signal) => g.time - signal.t < 12);
  if (
    e.investigateSignalId !== null &&
    !e.heardSignals.some((signal) => signal.id === e.investigateSignalId)
  ) {
    e.investigateSignalId = null;
  }
  if (e.swingT > 0) {
    e.swingT -= dt;
    if (e.swingT <= 0 && e.swingPending) {
      e.swingPending = false;
      resolveMelee(g, e);
    }
  }
  if (e.dead) {
    e.state = "dead";
    return;
  }
  if (e.downed) {
    e.state = "downed";
    return;
  }
  if (e.downT > 0 || e.stunT > 0) {
    if (e.downT > 0) e.state = "downed";
    return;
  }
  if (e.faction === "threat") {
    if (e.grabbedBy || e.restrained || e.unconscious) return;
    e.stateT += dt;
    if (e.stateT > 0.35) {
      e.stateT = 0;
      decideThreat(g, e);
    }
    actThreat(g, e, dt);
  } else {
    if (e.grabbedBy || e.draggedBy || e.restrained || e.unconscious) {
      e.state = e.grabbedBy
        ? "grab"
        : e.draggedBy
          ? "drag"
          : e.restrained
            ? "restrain"
            : "downed";
      return;
    }
    e.stateT += dt;
    if (e.stateT > 0.35) {
      e.stateT = 0;      decideCrewWithDwell(g, e);
    }
    actCrew(g, e, dt);
  }
}

/** DS `updateCombat` tackle phase: 6.4-tile/s lunge resolving stun, damage & knockdown. */
function updateTackles(g: Game, dt: number) {
  for (const e of g.entities) {
    if (e.tackleT <= 0) continue;
    e.tackleT -= dt;
    const t = e.tackleTargetId ? g.entities.find((x) => x.id === e.tackleTargetId) : undefined;
    if (!t || t.dead || t.ejected || t.downed || t.grabbedBy || t.id === e.id) {
      e.tackleT = 0;
      continue;
    }
    const d = dist(e.pos, t.pos);
    if (d <= 0.95) {
      e.tackleT = 0;
      g.stats.tackles++;
      const ang = Math.atan2(t.pos.y - e.pos.y, t.pos.x - e.pos.x);
      applyDamage(g, t, e.faction === "threat" ? 18 : 13, "tackle", e.id);
      if (!t.dead) {
        t.stunT = Math.max(t.stunT, e.faction === "threat" ? 1.5 : 1.1);
        t.vel.x += Math.cos(ang) * 3.4;
        t.vel.y += Math.sin(ang) * 3.4;
        t.attackCd = Math.max(t.attackCd, 0.8);
        if (t.faction !== "threat" && t.stamina < 35 && !t.downed) {
          t.downT = 32;
          t.hp = Math.max(t.hp, 15);
          t.prone = true;
        }
      }
      emitSound(g, e.pos, e, 6.5, "TACKLE", "rgba(214,164,74,0.55)");
      pushSfx(g, "tackle", e.pos, 0.9);
      floatText(g, t.pos, "TACKLED", "#e8c98a");
      g.cameraShake = Math.max(g.cameraShake, 0.4);
    } else {
      const ox = e.pos.x;
      const oy = e.pos.y;
      const dx = (t.pos.x - e.pos.x) / d;
      const dy = (t.pos.y - e.pos.y) / d;
      const speed = 6.4 * dt;
      const nx = e.pos.x + dx * speed;
      const ny = e.pos.y + dy * speed;
      if (!isCircleBlocked(g.map, g.barricades, nx, e.pos.y, ENTITY_RADIUS, g.airlockSealed, g.doors)) {
        e.pos.x = nx;
      }
      if (!isCircleBlocked(g.map, g.barricades, e.pos.x, ny, ENTITY_RADIUS, g.airlockSealed, g.doors)) {
        e.pos.y = ny;
      }
      e.facing = Math.atan2(dy, dx);
      if (e.pos.x === ox && e.pos.y === oy) {
        // rammed a bulkhead mid-lunge
        e.tackleT = 0;
        applyDamage(g, e, 5, "tackle impact", e.id);
        e.stunT = Math.max(e.stunT, 0.5);
      }
    }
  }
}

/** Resolves kinematic throw & shove impulses with bulkhead/barricade slam damage. */
function updateKinematics(g: Game, dt: number) {
  const drag = Math.pow(0.025, dt);
  for (const e of g.entities) {
    if (e.ejected) continue;
    const spd = Math.hypot(e.vel.x, e.vel.y);
    if (spd < 0.08) {
      e.vel.x = 0;
      e.vel.y = 0;
      e.thrownBy = null;
      continue;
    }
    const nx = e.pos.x + e.vel.x * dt;
    const ny = e.pos.y + e.vel.y * dt;
    let slammed = false;
    let hitTile: Vec | null = null;

    if (!isCircleBlocked(g.map, g.barricades, nx, e.pos.y, ENTITY_RADIUS, g.airlockSealed, g.doors)) {
      e.pos.x = nx;
    } else {
      hitTile = { x: Math.floor(nx + Math.sign(e.vel.x) * ENTITY_RADIUS), y: Math.floor(e.pos.y) };
      e.vel.x = -e.vel.x * 0.18;
      slammed = true;
    }
    if (!isCircleBlocked(g.map, g.barricades, e.pos.x, ny, ENTITY_RADIUS, g.airlockSealed, g.doors)) {
      e.pos.y = ny;
    } else {
      hitTile = { x: Math.floor(e.pos.x), y: Math.floor(ny + Math.sign(e.vel.y) * ENTITY_RADIUS) };
      e.vel.y = -e.vel.y * 0.18;
      slammed = true;
    }

    if (slammed && e.thrownBy && spd > 3.0) {
      const thrower = g.entities.find((x) => x.id === e.thrownBy) ?? e;
      if (hitTile && g.barricades[barricadeKey(hitTile.x, hitTile.y)]) {
        damageBarricade(g, hitTile.x, hitTile.y, 35, thrower);
      }
      const slamDmg = g.rng.range(14, 24) * clamp(spd / 9, 0.65, 1.3);
      applyDamage(g, e, slamDmg, "throw", e.thrownBy);
      e.bleed = clamp(e.bleed + 18, 0, 100);
      spawnBlood(g, e.pos, 7, e.name);
      floatText(g, e.pos, "WALL SLAM", "#ff7a6a");
      pushSfx(g, "hit", e.pos, 1);
      emitSound(g, e.pos, thrower, 7, "IMPACT", "rgba(220,95,75,0.65)");
      g.cameraShake = Math.max(g.cameraShake, 0.36);
      g.hitstopT = Math.max(g.hitstopT, 0.035);
      e.thrownBy = null;
    }

    e.vel.x *= drag;
    e.vel.y *= drag;
  }
}

function updateGrapples(g: Game, dt: number) {
  for (const e of g.entities) {
    if (!e.grabbedBy) continue;
    const grabber = g.entities.find((x) => x.id === e.grabbedBy);
    if (!grabber || grabber.dead || grabber.downed || grabber.restrained || grabber.unconscious) {
      e.grabbedBy = null;
      continue;
    }
    e.grabT += dt;
    const wantsChoke =
      grabber.faction === "threat" && (grabber.chokeHeld || grabber.state === "choke");
    if (wantsChoke) {
      e.choke += 30 * dt;
      e.o2 = Math.max(0, e.o2 - 18 * dt);
      grabber.stamina = Math.max(0, grabber.stamina - 14 * dt);
      if (e.choke >= 100) {
        e.choke = 0;
        e.unconscious = true;
        e.grabbedBy = null;
        say(g, e.name, "[STATUS: …airway… closing…]", "confused", "LOCAL", e.id);
        registerNonHostile(g, grabber, 0.35, "choked a worker out without killing");
        continue;
      }
      if (grabber.stamina <= 0) {
        e.grabbedBy = null;
        continue;
      }
    } else {
      e.choke = Math.max(0, e.choke - 15 * dt);
    }

    grabber.stamina = Math.max(0, grabber.stamina - 6 * dt);
    if (!e.restrained && !e.unconscious) {
      const diff = strengthOf(grabber) - strengthOf(e);      const rate = Math.max(8, 38 - diff * 2.2);
      const prevStruggle = e.struggle;
      e.struggle += rate * dt;
      if (prevStruggle < 80 && e.struggle >= 80) e.struggleWindowT = g.time;      if (e.struggle >= 100 || grabber.stamina <= 0) {
        // A single deliberate final heave (not mashing) staggers the grabber.
        const perfect =
          e.struggle >= 100 &&
          g.time - e.lastStrugglePressT < 0.35 &&
          g.time - e.prevStrugglePressT > 0.5;
        e.grabbedBy = null;
        e.struggle = 0;
        if (perfect) {
          grabber.attackCd = Math.max(grabber.attackCd, 1.6);
          grabber.stamina = Math.max(0, grabber.stamina - 20);
          floatText(g, e.pos, "PERFECT BREAK", "#9fe0d4");
          pushSfx(g, "shove", e.pos, 1);
        } else {
          grabber.attackCd = Math.max(grabber.attackCd, 0.95);
        }
        grabber.swingMax = 0.45;
        grabber.swingT = 0.45;
        floatText(g, e.pos, "BROKE FREE", "#8fd6c0");
        pushSfx(g, "shove", e.pos, 0.8);
        say(g, e.name, "[ALERT: Broke free of its grip!]", "alert", "LOCAL", e.id);
        continue;
      }
    }

    // Wall-safe grapple placement (never clips victim into a bulkhead)
    const cos = Math.cos(grabber.facing);
    const sin = Math.sin(grabber.facing);
    let placed = false;
    for (const r of [0.68, 0.48, 0.28]) {
      const tx = grabber.pos.x + cos * r;
      const ty = grabber.pos.y + sin * r;
      if (!isCircleBlocked(g.map, g.barricades, tx, ty, ENTITY_RADIUS, g.airlockSealed, g.doors)) {
        e.pos.x = tx;
        e.pos.y = ty;
        placed = true;
        break;
      }
    }
    if (!placed) {
      e.pos.x = grabber.pos.x;
      e.pos.y = grabber.pos.y;
    }
  }
}

function updateDragging(g: Game, dt: number) {
  for (const e of g.entities) {
    if (!e.draggedBy) continue;
    const d = g.entities.find((x) => x.id === e.draggedBy);
    if (!d || d.dead || d.downed || d.grabbedBy || d.unconscious) {
      e.draggedBy = null;
      e.carried = false;
      continue;
    }    if (isInAirlock(d.pos) || d.faction === "threat" || e.carried) {
      e.pos.x = d.pos.x;
      e.pos.y = d.pos.y;
      continue;
    }
    const tx = d.pos.x - Math.cos(d.facing) * 0.78;
    const ty = d.pos.y - Math.sin(d.facing) * 0.78;
    if (!isCircleBlocked(g.map, g.barricades, tx, ty, ENTITY_RADIUS * 0.85, g.airlockSealed, g.doors)) {
      const moved = Math.hypot(tx - e.pos.x, ty - e.pos.y);
      e.pos.x = tx;
      e.pos.y = ty;
      if (moved > 0.02 && (e.bleed > 5 || e.dead) && g.rng.chance(dt * 2.2)) {
        addDecal(g, "drag_streak", e.pos, e.name, d.facing);
      }
    }
  }
}

function separate(g: Game) {
  for (let i = 0; i < g.entities.length; i++) {
    for (let j = i + 1; j < g.entities.length; j++) {
      const a = g.entities[i];
      const b = g.entities[j];
      if (a.dead || b.dead || a.ejected || b.ejected) continue;
      if (a.grabbedBy === b.id || b.grabbedBy === a.id) continue;
      if (a.draggedBy === b.id || b.draggedBy === a.id) continue;
      const dx = b.pos.x - a.pos.x;
      const dy = b.pos.y - a.pos.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.001 && d < 0.6) {
        const push = (0.6 - d) / 2;
        const ux = dx / d;
        const uy = dy / d;
        if (!isCircleBlocked(g.map, g.barricades, a.pos.x - ux * push, a.pos.y - uy * push, ENTITY_RADIUS, g.airlockSealed, g.doors)) {
          a.pos.x -= ux * push;
          a.pos.y -= uy * push;
        }
        if (!isCircleBlocked(g.map, g.barricades, b.pos.x + ux * push, b.pos.y + uy * push, ENTITY_RADIUS, g.airlockSealed, g.doors)) {
          b.pos.x += ux * push;
          b.pos.y += uy * push;
        }
      }
    }
  }
}

function updatePerception(g: Game, dt: number) {
  for (const e of g.entities) {
    if (e.dead) continue;
    for (const o of g.entities) {
      if (o.id === e.id || o.ejected) {
        delete e.memory[o.id];
        continue;
      }
      if (canSee(g, e, o, true)) {
        e.memory[o.id] = {
          pos: { ...o.pos },
          facing: o.facing,
          t: g.time,
          confidence: 1,
          action: o.state,
          downed: o.downed || o.unconscious,
          dead: o.dead,
          faction: o.faction,
          callsign: o.callsign,
        };
        if (o.faction !== e.faction && !o.dead) {
          if (e.faction === "crew") e.lastSeenThreat = g.time;
          else {
            e.spottedPlayer = g.time;
            if (!o.downed && !o.unconscious) {
              e.sweepOrigin = { pos: { ...o.pos }, t: g.time };
            }
          }
        }
      } else if (e.memory[o.id]) {
        const last = e.memory[o.id];
        // Seeing an empty last-known tile disproves a ghost; the threat keeps
        // the confirmed sighting separately for its room-sweep behaviour.
        if (dist(last.pos, o.pos) > 0.65 && canSeePoint(g, e, last.pos)) {
          delete e.memory[o.id];
          continue;
        }
        const decay = last.dead ? 0.45 : 1;
        last.confidence -= (dt * decay) / GHOST_LIFETIME;
        if (last.confidence <= 0.05) delete e.memory[o.id];
      }
    }
  }
}

function updateEject(g: Game, dt: number) {
  if (g.ejectT <= 0) {
    g.airlockSealed = false;
    return;
  }
  const occupants = g.entities.filter((e) => !e.ejected && isInAirlock(e.pos));
  if (occupants.length === 0) {
    g.ejectT = 0;
    g.ejectTargetId = null;
    g.airlockSealed = false;
    toast(g, "AIRLOCK EMPTY — CYCLE CANCELLED");
    return;
  }
  // R2 crew interlock: an NPC will not vent a living colleague. A player who
  // starts the cycle keeps that choice — deliberate ejection stays in the game.
  const initiator = g.entities.find((e) => e.id === g.airlockInitiatorId);
  const livingCrew = occupants.filter((e) => e.faction === "crew" && !e.dead);
  if (initiator && initiator.faction === "crew" && initiator.id !== g.playerId && livingCrew.length > 0) {
    g.ejectT = 0;
    g.ejectTargetId = null;
    g.airlockSealHp = 0;
    g.airlockSealed = false;
    say(
      g,
      initiator.name,
      "[ALERT: Aborting — someone living is still in the chamber!]",
      "alert",
      "RADIO",
      initiator.id
    );
    toast(g, "CREW ABORTED THE CYCLE — CREW IN CHAMBER");
    pushSfx(g, "ui", { x: 27.5, y: 10.5 }, 0.8);
    return;
  }
  // A conscious, unrestrained Unit 07 fights the mag-seal with her bare hands.
  for (const occ of occupants) {
    if (
      occ.faction !== "threat" ||
      occ.dead ||
      occ.downed ||
      occ.unconscious ||
      occ.restrained ||
      occ.grabbedBy ||
      occ.attackCd > 0 ||
      g.ejectT > EJECT_CYCLE - 0.8
    ) {
      continue;
    }
    occ.attackCd = 0.9;
    g.airlockSealHp -= 30;
    floatText(g, occ.pos, "SEAL BASH", "#ff7a6a");
    pushSfx(g, "hit", occ.pos, 1);
    emitSound(g, occ.pos, occ, 7, "SEAL IMPACT", "rgba(220,95,75,0.7)");
    g.cameraShake = Math.max(g.cameraShake, 0.3);
    if (g.airlockSealHp <= 0) {
      g.ejectT = 0;
      g.ejectTargetId = null;
      g.airlockSealHp = 0;
      g.airlockSealed = false;
      say(g, "SHIP", "[AIRLOCK: Seal breached by Unit 07 — cycle aborted!]", "alert", "SHIP");
      toast(g, "UNIT 07 BREACHED THE SEAL");
      return;
    }
  }
  g.ejectT -= dt;
  if (g.ejectT <= 0) {
    for (const occ of occupants) {
      const wasAlive = !occ.dead;
      occ.ejected = true;
      occ.cyber = []; // Lost to void
      occ.looseCyber = [];
      g.stats.ejects++;
      if (wasAlive) {
        killEntity(g, occ, occ.faction === "crew" ? "EJECTED (ALIVE)" : "EJECTED TO VOID");
      } else {
        say(g, "SHIP", `[AIRLOCK: Remains of ${occ.name} vented to void.]`, "system", "SHIP");
      }
      floatText(g, occ.pos, "EJECTED", "#ff7a6a");
    }
    pushSfx(g, "eject", { x: 27.5, y: 10.5 }, 1.1);
    g.ejectT = 0;
    g.ejectTargetId = null;
    g.airlockSealed = false;
    g.cameraShake = 0.68;
  }
}

function updateShip(g: Game, dt: number) {
  const s = g.ship;
  for (const c of s.conduits) {
    if (c.hp > 0) c.hp = Math.max(0, c.hp - 0.14 * g.config.mutation * dt);
  }
  s.scrubber.hp = Math.max(0, s.scrubber.hp - 0.045 * g.config.mutation * dt);
  s.reactor.hp = Math.max(0, s.reactor.hp - 0.02 * g.config.mutation * dt);
  s.reactor.output = s.reactor.hp;
  const beforeComms = s.comms.hp;
  s.comms.hp = Math.max(0, s.comms.hp - 0.035 * g.config.mutation * dt);
  if (beforeComms > RADIO_DEAD_THRESHOLD && s.comms.hp <= RADIO_DEAD_THRESHOLD) {
    say(g, "SHIP", "[ALERT: Comms relay failed - crew radio is offline.]", "alert", "SHIP");
    toast(g, "COMMS RELAY FAILED - RADIO OFFLINE");
  } else if (beforeComms > RADIO_SHORT_THRESHOLD && s.comms.hp <= RADIO_SHORT_THRESHOLD) {
    say(g, "SHIP", "[STATUS: Comms relay degrading - radio range reduced.]", "status", "SHIP");
    toast(g, "COMMS RELAY DEGRADED - SHORT-RANGE RADIO");
  }
  s.integrity = Math.round(s.conduits.reduce((a, c) => a + c.hp, 0) / s.conduits.length);
  s.o2Level = Math.round(clamp(s.scrubber.hp * 0.85 + s.reactor.output * 0.15, 0, 100));

  const slot = Math.floor(g.time / 38);
  if (slot > 0 && slot !== Math.floor((g.time - dt) / 38) && g.config.mutation > 0) {
    const c = s.conduits[g.rng.int(s.conduits.length)];
    c.hp = Math.max(0, c.hp - 8 * g.config.mutation);
    spawnSparks(g, { x: c.x + 0.5, y: c.y + 0.5 }, 6, "#ffb866");
    say(g, "SHIP", `[STATUS: ${roomName(roomAt(c.x, c.y))} conduit arc fault]`, "status", "SHIP");
    toast(g, `CONDUIT FAULT — ${roomName(roomAt(c.x, c.y))}`);
  }

  // M3.0 watch bell: rotate Alpha/Beta/Gamma duty phases every 60 s.
  const cycle = currentWatchCycle(g.time);
  if (cycle > 0 && cycle !== currentWatchCycle(g.time - dt)) {
    say(
      g,
      "SHIP",
      `[PA: Watch bell W${(cycle + 1).toString().padStart(2, "0")} — ${watchBellSummary(g.time)}.]`,
      "system",
      "SHIP"
    );
  }
}

function updateMoodles(g: Game, dt: number) {
  const threat = getThreat(g);
  for (const e of g.entities) {
    if (e.dead) continue;
    e.bleed = clamp(e.bleed + tickWounds(e, dt), 0, 100);
    if (e.tuckedT > 0) {
      e.tuckedT = Math.max(0, e.tuckedT - dt);
      e.hp = Math.min(e.maxHp, e.hp + 2.2 * dt);
      e.stress = Math.max(0, e.stress - 5 * dt);
      e.o2 = Math.min(100, e.o2 + 8 * dt);
      if (e.tuckedT === 0 && e.hp > 0) {
        e.downed = false;
        e.unconscious = false;
        e.state = "idle";
      }
    }
    if (e.bleed > 0) {
      e.hp -= e.bleed * 0.018 * dt;
      e.bleed = Math.max(0, e.bleed - 0.32 * dt);
      e.bleedDropT -= dt;
      if (e.bleed > 16 && e.bleedDropT <= 0) {
        e.bleedDropT = g.rng.range(1.6, 3.2);
        addDecal(g, "blood_drop", e.pos, e.name, g.rng.next() * Math.PI);
      }
    } else if (e.hp < e.maxHp && !e.downed) {
      e.hp = Math.min(e.maxHp, e.hp + 0.35 * dt);
    }

    const inLock = isInAirlock(e.pos);
    if (inLock && g.ejectT > 0) e.o2 = Math.max(0, e.o2 - 26 * dt);
    else if (inLock) e.o2 = Math.max(0, e.o2 - 5 * dt);
    else if (g.ship.o2Level < 40) e.o2 = Math.max(0, e.o2 - (40 - g.ship.o2Level) * 0.18 * dt);
    else e.o2 = Math.min(100, e.o2 + 3.8 * dt);

    if (e.o2 <= 0) {
      e.hp -= 6 * dt;
      if (e.faction === "crew") e.stress = clamp(e.stress + 6 * dt, 0, 100);
    }

    if (e.faction === "crew") {
      let stressTarget = g.config.darkness ? 10 : 4;
      if (threat && !threat.dead && canSee(g, e, threat, false)) {
        const d = dist(e.pos, threat.pos);
        const hesFactor = 1 - hesitation(e) * 0.55;
        stressTarget = clamp((64 - d * 5) * hesFactor, 8, 84);
      }
      if (e.traits.includes("paranoid")) stressTarget += 10;
      if (g.ship.integrity < 50) stressTarget += 8;
      const damp = e.cyber.includes("cortisol_dampener") ? 0.65 : 1;
      if (e.stress < stressTarget) e.stress = clamp(e.stress + 7 * dt * damp, 0, 100);
      else e.stress = Math.max(0, e.stress - 2.2 * dt);
    }

    const holding = !!isHolding(g, e);
    if ((e.id !== g.playerId || !g.input.sprint) && !holding) {
      e.stamina = Math.min(100, e.stamina + 13 * dt);
    }
    if (e.downed) e.fatigue = Math.max(0, e.fatigue - 0.5 * dt);

    // True cumulative Sync Drift (never pulled back down to baseline!)
    const base = syncBaseOf(e);
    if (base > 0) {
      e.syncDrift = clamp(
        e.syncDrift + (0.04 + base * 0.0024) * g.config.mutation * dt,
        0,
        100 - base
      );
      e.sync = clamp(base + e.syncDrift, 0, 100);
    } else {
      e.syncDrift = Math.max(0, e.syncDrift - dt * 1.6);
      e.sync = e.syncDrift;
    }

    if (e.hp <= 0 && !e.downed) {
      e.downed = true;
      e.state = "downed";
      e.bleed = clamp(e.bleed + 15, 0, 100);
      e.grabbedBy = null;
      e.draggedBy = null;
      g.stats.downed++;
    }
    if (e.hp <= -25) killEntity(g, e);
    if (e.unconscious && e.o2 > 30 && e.tuckedT <= 0) e.unconscious = false;    // Crew who were tucked in remember it — a floor under their trust.
    if (e.rememberedKindness) e.nonHostileScore = Math.max(e.nonHostileScore, 0.8);
    e.nonHostileScore = Math.max(0, e.nonHostileScore - 0.022 * dt);
    e.hostileScore = Math.max(0, e.hostileScore - 0.018 * dt);
    e.passCreditCd = Math.max(0, e.passCreditCd - dt);
    e.dragRefuseT = Math.max(0, e.dragRefuseT - dt);
  }
}

function updateSignals(g: Game, dt: number) {
  const threat = getThreat(g);
  if (!threat || threat.dead) return;
  threat.nonHostileCd = Math.max(0, threat.nonHostileCd - dt);
  if (g.time - threat.lastAttackT < 5.5) return;

  for (const c of g.entities) {
    if (c.faction !== "crew" || c.dead || c.downed) continue;
    const d = dist(c.pos, threat.pos);
    const still =
      threat.id === g.playerId
        ? !g.input.up && !g.input.down && !g.input.left && !g.input.right
        : threat.state === "idle";
    if (d < 4.5 && threat.nonHostileCd <= 0 && still && canSee(g, c, threat, false)) {
      registerNonHostile(g, threat, 0.26, "stood motionless within arm's reach");
      threat.nonHostileCd = 6.5;
      break;
    }
    if (threat.id === g.playerId && d < 2.8 && c.passCreditCd <= 0 && canSee(g, c, threat, false)) {
      c.passCreditCd = 14;
      registerNonHostile(g, threat, 0.32, "let a crewmember pass unharmed");
    }
  }
}

function updatePsychosis(g: Game, dt: number) {
  const p = getPlayer(g);
  if (!p || p.dead || p.sync < 65) return;
  g.hallucinationT -= dt;
  if (g.hallucinationT > 0) return;
  g.hallucinationT = g.rng.range(8, 15);
  const ang = g.rng.next() * Math.PI * 2;
  const rad = g.rng.range(2.5, 6);
  g.phantoms.push({
    id: g.nextId++,
    pos: {
      x: clamp(p.pos.x + Math.cos(ang) * rad, 1.5, g.map.w - 1.5),
      y: clamp(p.pos.y + Math.sin(ang) * rad, 1.5, g.map.h - 1.5),
    },
    facing: g.rng.next() * Math.PI * 2,
    t: 0,
    life: g.rng.range(3.5, 6.5),
  });
  const lines = [
    "[STATIC: You left someone inside the surgical drawer.]",
    "[STATIC: The airlock inner hatch is breathing.]",
    "[STATIC: Count the crew signatures again. One is extra.]",
    "[STATIC: Your optic mount isn't yours.]",
  ];
  say(g, "SYNC//ERR", g.rng.pick(lines), "confused", "LOCAL");
  floatText(g, p.pos, "SYNC ECHO", "#b98ad6");
  p.stress = clamp(p.stress + 7, 0, 100);
}

// ─── objectives & endings ────────────────────────────────────────────────────
function buildObjectives(g: Game): Game["objectives"] {
  const p = getPlayer(g);
  if (p?.faction === "threat") {
    const crew = g.entities.filter((e) => e.faction === "crew");
    const downed = crew.filter((e) => e.downed || e.dead || e.unconscious).length;
    return [
      {
        id: "trust",
        text: `Earn compliance — stand down [H] (${Math.round(g.threatTrust * 100)}%/65%)`,
        done: g.threatTrust >= 0.65,
      },
      {
        id: "break",
        text: `Or subdue the shift (${downed}/${crew.length} down)`,
        done: downed >= Math.min(3, crew.length),
      },
      { id: "survive", text: "Avoid restraint and airlock ejection", done: false },
    ];
  }
  const fixed =
    g.ship.conduits.filter((c) => c.hp >= 95).length +
    (g.ship.scrubber.hp >= 95 ? 1 : 0) +
    (g.ship.reactor.hp >= 95 ? 1 : 0) +
    (g.ship.comms.hp >= 95 ? 1 : 0);
  const threat = getThreat(g);
  return [
    { id: "restore", text: `Restore ship systems (${fixed}/7 online)`, done: fixed >= 7 },
    {
      id: "contain",
      text: "Contain Unit 07 — trap or zip-tie, cycle Airlock",
      done: !!(threat && (threat.restrained || threat.dead || threat.ejected)),
    },
    {
      id: "escape",
      text: g.ship.shuttleReady
        ? `Hold Bridge for launch (${Math.round((g.ship.launchT / LAUNCH_TIME) * 100)}%)`
        : "Or arm shuttle on Bridge & hold 8s",
      done: g.triggeredEndings.includes("escape"),
    },
  ];
}

function updateObjectives(g: Game) {
  const crew = g.entities.filter((e) => e.faction === "crew" && !e.dead);
  g.threatTrust = clamp(
    crew.reduce((a, e) => a + hesitation(e), 0) / Math.max(1, crew.length),
    0,
    1
  );
  const next = buildObjectives(g);
  const old = g.objectives;
  for (const n of next) {
    const o = old.find((x) => x.id === n.id);
    if (o && !o.done && n.done) {
      say(g, "SHIP", `[DIRECTIVE COMPLETE: ${n.text}]`, "system", "SHIP");
      toast(g, "DIRECTIVE COMPLETE");
      if (n.id === "restore") setEnding(g, "restored");
      if (n.id === "trust") setEnding(g, "understood");
    }
  }
  g.objectives = next;
}

function setEnding(g: Game, kind: EndingKind) {
  if (g.ending) return;
  // A logged ending invalidates any in-progress snapshot (no resuming a dead run).
  clearSavedRun();
  const isFatal = kind === "death" || kind === "unit_terminated";
  if (!isFatal && g.triggeredEndings.includes(kind)) return;
  g.triggeredEndings.push(kind);

  const p = getPlayer(g);
  const crewTotal = g.entities.filter((e) => e.faction === "crew").length;
  const crewAlive = g.entities.filter((e) => e.faction === "crew" && !e.dead).length;
  const timeStr = formatTime(g.time);
  const statLine = `${g.stats.grabs} grabs · ${g.stats.throws} throws · ${g.stats.shotsFired} shots · ${g.stats.ejects} ejects · ${crewAlive}/${crewTotal} crew alive`;

  const table: Record<EndingKind, Ending> = {
    death: {
      kind,
      title: "THIS IS HOW YOU DIED",
      subtitle: "The Pale Horse keeps its own shift now.",
      body: `You expired in ${roomName(roomAt(p?.pos.x ?? 0, p?.pos.y ?? 0))}. Emergency lighting hums over cold deck plates. ${timeStr} survived. ${statLine}`,
      canContinue: false,
    },
    containment: {
      kind,
      title: "CONTAINMENT ACHIEVED",
      subtitle: "Unit 07 tumbles silently into the dark.",
      body: `The outer airlock cycled shut. Whatever Unit 07 wanted, its frame and answers drift aft of the hull now. ${timeStr}. ${statLine}`,
      canContinue: true,
    },
    unit_terminated: {
      kind,
      title: "CHASSIS TERMINATED",
      subtitle: "Your optic feed flatlines to static.",
      body: `Your biomechanical frame failed in ${roomName(roomAt(p?.pos.x ?? 0, p?.pos.y ?? 0))}. The crew will log this as salvage secured. ${timeStr}. ${statLine}`,
      canContinue: false,
    },
    understood: {
      kind,
      title: "CEASEFIRE IN THE CORRIDOR",
      subtitle: "They lowered their weapons.",
      body: `You stood down beneath the flickering bulkheads until the crew stopped screaming. Nobody pulled the airlock lever. ${timeStr}. ${statLine}`,
      canContinue: true,
    },
    all_hands_lost: {
      kind,
      title: "ALL HANDS LOST",
      subtitle: "Only the reactor answers the PA.",
      body: `Every human biosignature aboard the Pale Horse has gone silent. You walk the corridor ring alone. ${timeStr}. ${statLine}`,
      canContinue: true,
    },
    escape: {
      kind,
      title: p?.faction === "threat" ? "THE SHUTTLE LEFT" : "ESCAPE VECTOR",
      subtitle:
        p?.faction === "threat"
          ? "The crew cleared the salvage berth without you."
          : "Thrusters clear the salvage berth.",
      body:
        p?.faction === "threat"
          ? `${crewAlive} living crew launched from the Bridge while the Pale Horse falls quiet around you. ${timeStr}. ${statLine}`
          : `The shuttle breaks hard from the Pale Horse with ${crewAlive} living souls aboard. Behind you, Cargo remains sealed. ${timeStr}. ${statLine}`,
      canContinue: true,
    },
    restored: {
      kind,
      title: "VESSEL RESTORED",
      subtitle: "Every conduit green. Scrubbers singing.",
      body: `The Pale Horse is breathing clean air again. Log the shift complete, or stay aboard into endless watch. ${timeStr}. ${statLine}`,
      canContinue: true,
    },
  };
  g.ending = table[kind];
  g.speed = 0;
  g.paused = true;  // Persist crew memory: trust and grudges carry into the next shift.
  const playerIsThreat = p?.faction === "threat";
  for (const e of g.entities) {
    if (e.faction !== "crew" || e.id === g.playerId) continue;
    const rel = g.relationships[e.name] ?? { trust: 0, kills: 0, shifts: 0 };
    rel.shifts++;
    if (playerIsThreat) {
      if (e.dead) rel.kills++;
      else if (hesitation(e) > 0.5) rel.trust += 2;
    } else if (!e.dead) {
      rel.trust += 1;
    }
    g.relationships[e.name] = rel;
  }
  saveRelationships(g.relationships);
  if (p) {
    saveRunRecord({
      id: `${Date.now()}-${kind}`,
      ending: kind,
      title: table[kind].title,
      role: p.role,
      name: p.name,
      time: g.time,
      crewAlive,
      crewTotal,
      at: Date.now(),
    });
  }
}

function checkEndings(g: Game) {
  const p = getPlayer(g);
  if (!p || g.ending) return;
  if (p.dead) {
    setEnding(g, p.faction === "threat" ? "unit_terminated" : "death");
    return;
  }
  const threat = getThreat(g);
  if (threat && (threat.dead || threat.ejected)) {
    setEnding(g, p.faction === "threat" ? "unit_terminated" : "containment");
    return;
  }
  if (p.faction === "threat") {
    const alive = g.entities.filter((e) => e.faction === "crew" && !e.dead);
    if (alive.length === 0) setEnding(g, "all_hands_lost");
  }
}

export function continueRun(g: Game) {
  g.ending = null;
  g.endingDismissed = true;
  g.paused = false;
  g.speed = 1;
}

export function togglePause(g: Game) {
  if (g.ending) return;
  g.paused = !g.paused;
  if (!g.paused && g.speed === 0) g.speed = 1;
}

export function setSpeed(g: Game, s: number) {
  if (g.ending) return;
  g.speed = s;
  if (s > 0) g.paused = false;
}

// ─── cross-shift crew memory (localStorage, safe in headless/SSR) ────────────
const REL_KEY = "hollow_vessel_relationships_v1";

export function loadRelationships(): Record<string, Relationship> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(REL_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, Relationship>) : {};
  } catch {
    return {};
  }
}

function saveRelationships(r: Record<string, Relationship>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(REL_KEY, JSON.stringify(r));
  } catch {
    /* storage unavailable */
  }
}

// ─── run archive (localStorage, safe in headless/SSR) ────────────────────────
export function loadRunArchive(): RunRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(ARCHIVE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RunRecord[]).slice(0, 20) : [];
  } catch {
    return [];
  }
}

export function saveRunRecord(rec: RunRecord) {
  if (typeof window === "undefined") return;
  try {
    const prev = loadRunArchive();
    const next = [rec, ...prev].slice(0, 20);
    window.localStorage.setItem(ARCHIVE_KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable */
  }
}

// ─── visual effects & fixed-step driver ──────────────────────────────────────
function updateVisuals(g: Game, dt: number) {
  g.tracers = g.tracers.filter((t) => {
    t.t -= dt;
    return t.t > 0;
  });
  g.floats = g.floats.filter((f) => {
    f.t -= dt;
    f.pos.y -= dt * 0.35;
    f.pos.x -= dt * 0.35;
    return f.t > 0;
  });
  g.particles = g.particles.filter((p) => {
    p.t += dt;
    p.pos.x += p.vel.x * dt;
    p.pos.y += p.vel.y * dt;
    p.vel.x *= 0.92;
    p.vel.y *= 0.92;
    return p.t < p.life;
  });
  if (g.particles.length > 160) g.particles.splice(0, g.particles.length - 160);
  g.soundWaves = g.soundWaves.filter((w) => {
    w.t += dt;
    return w.t < w.dur;
  });
  g.phantoms = g.phantoms.filter((ph) => {
    ph.t += dt;
    return ph.t < ph.life;
  });
  g.barks = g.barks.filter((b) => {
    b.t += dt;
    return b.t < b.life;
  });
  if (g.toast) {
    g.toast.t -= dt;
    if (g.toast.t <= 0) g.toast = null;
  }
  g.cameraShake = Math.max(0, g.cameraShake - dt * 2.2);
}

function simulateTick(g: Game, dt: number) {
  g.time += dt;
  updateShip(g, dt);
  updateDoors(g, dt);
  updatePlayer(g, dt);
  for (const e of g.entities) {
    if (e.id === g.playerId) continue;
    updateEntity(g, e, dt);
  }
  updateTackles(g, dt);
  updateKinematics(g, dt);
  updateGrapples(g, dt);
  updateDragging(g, dt);
  separate(g);
  updatePerception(g, dt);
  updateLaunch(g, dt);
  updateMoodles(g, dt);
  updateEject(g, dt);
  updateSignals(g, dt);
  updatePsychosis(g, dt);
  updateAdaptiveLearning(g, dt);
  updateObjectives(g);
  checkEndings(g);
}

export function stepGame(g: Game, dtRaw: number) {
  const real = Math.min(0.08, Math.max(0, dtRaw));
  updateVisuals(g, real);
  updateEffectiveAim(g);
  if (g.paused || g.speed === 0 || g.ending) return;

  if (g.hitstopT > 0) {
    g.hitstopT = Math.max(0, g.hitstopT - real);
    return;
  }

  g.simAcc = Math.min(0.25, g.simAcc + real * g.speed);
  while (g.simAcc >= FIXED_DT) {
    simulateTick(g, FIXED_DT);
    g.simAcc -= FIXED_DT;
    if (g.ending) {
      g.simAcc = 0;
      break;
    }
  }
}
