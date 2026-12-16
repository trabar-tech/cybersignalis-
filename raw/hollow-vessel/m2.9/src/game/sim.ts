// ─── HOLLOW VESSEL · shared simulation primitives ────────────────────────────
// Pure queries, perception, acoustics, movement, barricades, and combat kernels
// shared cleanly by engine.ts, ai.ts, and examine.ts (no circular imports).

import {
  BARRICADE_MAX_HP,
  CYBERWARE,
  EJECT_CYCLE,
  ENTITY_RADIUS,
  MAX_SPRINT_LOAD,
  PERIPHERAL_RANGE,
  angleDiff,
  clamp,
  dist,
  rand,
} from "./catalog";
import {
  AIRLOCK_DOOR,
  AIRLOCK_PANEL_POS,
  DOORS,
  PROPS,
  ROOMS,
  barricadeKey,
  barricadeStage,
  castRay,
  doorAt,
  findPath,
  isCircleBlocked,
  isInAirlock,
  isWallTile,
  lineOfSight,
  onVentTile,
  propAt,
  roomAnchor,
  roomAt,
  roomName,
} from "./ship";
import { inflictWound, woundMods } from "./person";
import type {
  DecalKind,
  Door,
  Entity,
  Game,
  HeardSignal,
  HesitationRung,
  LogEntry,
  Prop,
  RoomId,
  SfxKind,
  Tone,
  Vec,
} from "./types";

// ─── comms relay / radio range ───────────────────────────────────────────────
export const RADIO_SHORT_THRESHOLD = 60; // below this, radio only reaches nearby crew
export const RADIO_DEAD_THRESHOLD = 20; // at or below this, crew radio is silent
export const RADIO_SHORT_RANGE = 12;

export function radioOnline(g: Game): boolean {
  return (g.ship.comms?.hp ?? 100) > RADIO_DEAD_THRESHOLD;
}
export function radioShipWide(g: Game): boolean {
  return (g.ship.comms?.hp ?? 100) > RADIO_SHORT_THRESHOLD;
}
/** A healthy relay covers the hull; a damaged one is short range; a dead one is silent. */
export function radioReach(g: Game, from: Vec, to: Vec): boolean {
  if (!radioOnline(g)) return false;
  return radioShipWide(g) || dist(from, to) <= RADIO_SHORT_RANGE;
}

// ─── queries & formulas ──────────────────────────────────────────────────────
export function getPlayer(g: Game): Entity | undefined {
  return g.entities.find((e) => e.id === g.playerId);
}

export function getThreat(g: Game): Entity | undefined {
  return g.entities.find((e) => e.faction === "threat");
}

export function isDragging(g: Game, e: Entity): boolean {
  return g.entities.some((x) => x.draggedBy === e.id);
}

export function isHolding(g: Game, e: Entity): Entity | undefined {
  return g.entities.find((x) => x.grabbedBy === e.id);
}

export function encumbranceOf(g: Game, e: Entity): number {
  if (e.faction === "threat") {
    return Math.round(((isDragging(g, e) ? 4.5 : 0) + e.inventory.scrap * 0.4) * 10) / 10;
  }
  const inv = e.inventory;
  const load =
    e.ammo * 0.1 +
    inv.bandages * 0.2 +
    inv.ties * 0.15 +
    inv.scrap * 0.45 +
    inv.stims * 0.2 +
    e.cyber.length * 1.2 +
    e.looseCyber.length * 1.0 +
    (e.secondaryWeapon !== "none" ? 1.1 : 0) +
    (isDragging(g, e) ? 6.0 : 0);
  return Math.round(load * 10) / 10;
}

export function canSprint(g: Game, e: Entity): boolean {
  return (
    !e.downed &&
    !e.dead &&
    !e.grabbedBy &&
    !e.restrained &&
    !e.unconscious &&
    !isDragging(g, e) &&
    e.stamina > 3 &&
    encumbranceOf(g, e) < MAX_SPRINT_LOAD
  );
}

export function hesitation(e: Entity): number {
  return clamp(e.nonHostileScore * 0.65 - e.hostileScore * 0.7, 0, 1);
}

export function hesitationRung(e: Entity): HesitationRung {
  const h = hesitation(e);
  if (h >= 0.75) return "COMPLY";
  if (h >= 0.52) return "HESITATE";
  if (h >= 0.3) return "WARY";
  return "PANIC";
}

export function strengthOf(e: Entity): number {
  let s = e.faction === "threat" ? 9 : 3.4;
  if (e.cyber.includes("hydraulic_arm")) s += 2;
  if (e.traits.includes("brave")) s += 0.6;
  if (e.fatigue > 70) s -= 1;
  s -= woundMods(e).grip;
  return s;
}

export function focusTime(_g: Game, e: Entity): number {
  let t = 1.55;
  if (e.cyber.includes("kestrel_optic")) t *= 0.55;
  t *= 1 + e.fatigue / 220;
  t *= 1 + e.stress / 320;
  return t;
}

export function accuracyOf(g: Game, e: Entity, moving: boolean): number {
  let acc = 0.18 + e.focus * 0.62;
  if (e.cyber.includes("kestrel_optic")) acc += 0.15;
  acc -= (e.stress / 100) * 0.35;
  acc -= (e.fatigue / 100) * 0.25;
  if (moving) acc -= 0.22;
  acc -= Math.max(0, encumbranceOf(g, e) - 6) * 0.025;
  if (e.sync >= 70) acc -= 0.14;
  acc -= woundMods(e).aim;
  return clamp(acc, 0.05, 0.96);
}

export function viewRange(e: Entity): number {
  return (e.faction === "threat" ? 10.5 : 8.5) * (e.downed ? 0.55 : 1);
}

export function viewFov(e: Entity): number {
  return (e.faction === "threat" ? 2.1 : 1.75) * (e.downed ? 0.72 : 1);
}

export function canSeePoint(g: Game, a: Entity, pt: Vec): boolean {
  if (a.dead || a.unconscious) return false;
  const d = dist(a.pos, pt);
  const range = viewRange(a) * (onVentTile(pt) ? 0.55 : 1);
  if (d > range) return false;
  if (d > PERIPHERAL_RANGE) {
    const bearing = Math.atan2(pt.y - a.pos.y, pt.x - a.pos.x);
    if (Math.abs(angleDiff(a.facing, bearing)) > viewFov(a) / 2) return false;
  }
  return lineOfSight(g.map, a.pos, pt, g.barricades);
}

/** LOS check between entities. Corpses remain visible unless ejected or `includeDead=false`. */
export function canSee(g: Game, a: Entity, b: Entity, includeDead = true): boolean {
  if (a.dead || a.unconscious || b.ejected) return false;
  if (!includeDead && b.dead) return false;
  return canSeePoint(g, a, b.pos);
}

export function speedOf(g: Game, e: Entity): number {
  if (e.dead || e.downed || e.restrained || e.unconscious || e.grabbedBy) return 0;
  let s = e.speedBase;
  if (e.faction === "threat") {
    s *= 0.85 + g.config.aggression * 0.15 + g.config.mutation * 0.04;
  } else {
    const load = encumbranceOf(g, e);
    s *= clamp(1 - Math.max(0, load - 4.5) * 0.045, 0.58, 1);
  }
  if (e.cyber.includes("vector_spine")) s *= isDragging(g, e) ? 1.25 : 1.15;
  if (e.fatigue > 65) s *= 0.82;
  if (e.stamina <= 1) s *= 0.72;
  if (isDragging(g, e) && !e.cyber.includes("vector_spine")) s *= e.faction === "threat" ? 0.9 : 0.62;  s *= woundMods(e).speed;
  if (g.entities.some((x) => x.draggedBy === e.id && x.carried)) s *= e.faction === "threat" ? 0.9 : 0.8;
  return s;
}

export function syncBaseOf(e: Entity): number {
  return e.cyber.reduce((a, c) => a + CYBERWARE[c].sync, 0);
}

// ─── feedback, decals, SFX & acoustics ───────────────────────────────────────
export function pushSfx(g: Game, kind: SfxKind, pos?: Vec, gain = 1) {
  if (g.sfxQueue.length > 24) return;
  g.sfxQueue.push({ kind, pos: pos ? { ...pos } : undefined, gain });
}

export function say(
  g: Game,
  speaker: string,
  text: string,
  tone: Tone,
  channel: LogEntry["channel"] = "RADIO",
  entityId?: string
) {
  // With the relay mast dead, crew radio traffic degrades to local speech only.
  const carried: LogEntry["channel"] =
    channel === "RADIO" && !radioOnline(g) ? "LOCAL" : channel;
  g.log.push({ id: g.logSeq++, t: g.time, speaker, text, tone, channel: carried });
  if (g.log.length > 90) g.log.shift();
  if (entityId && (carried === "LOCAL" || carried === "RADIO")) {
    // Strip leading bracket tag for compact diegetic bark
    const short = text.replace(/^\[[A-Z]+:\s*/, "").replace(/\]$/, "");
    g.barks = g.barks.filter((b) => b.entityId !== entityId);
    g.barks.push({
      id: g.nextId++,
      entityId,
      text: short.length > 34 ? `${short.slice(0, 32)}…` : short,
      tone,
      t: 0,
      life: 2.8,
    });
    if (g.barks.length > 6) g.barks.shift();
  }
}

export function toast(g: Game, text: string) {
  g.toast = { text, t: 2.5 };
}

export function floatText(g: Game, pos: Vec, text: string, color: string) {
  g.floats.push({ pos: { ...pos }, text, t: 1.25, color });
  if (g.floats.length > 24) g.floats.shift();
}

export function addDecal(g: Game, kind: DecalKind, pos: Vec, subject: string, angle = 0) {
  g.decals.push({
    id: g.nextId++,
    kind,
    pos: { x: pos.x + rand(-0.14, 0.14), y: pos.y + rand(-0.14, 0.14) },
    angle,
    t: g.time,
    subject,
    room: roomAt(pos.x, pos.y),
  });
  if (g.decals.length > 100) g.decals.shift();
}

export function spawnBlood(g: Game, pos: Vec, n: number, subject = "UNKNOWN") {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = rand(0.4, 2.6);
    g.particles.push({
      pos: { ...pos },
      vel: { x: Math.cos(a) * s, y: Math.sin(a) * s },
      t: 0,
      life: rand(0.3, 0.85),
      color: Math.random() < 0.5 ? "#6e1b1b" : "#9c2e26",
      size: rand(1.2, 3.2),
    });
  }
  if (n >= 4) {
    addDecal(g, n >= 9 ? "blood_pool" : "blood_drop", pos, subject, Math.random() * Math.PI);
  }
}

export function spawnSparks(g: Game, pos: Vec, n: number, color = "#ffd996") {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = rand(0.8, 3.2);
    g.particles.push({
      pos: { ...pos },
      vel: { x: Math.cos(a) * s, y: Math.sin(a) * s },
      t: 0,
      life: rand(0.16, 0.42),
      color,
      size: rand(1, 2.2),
    });
  }
}

export function safestRoom(threatPos: Vec): RoomId {
  let best = ROOMS[0];
  let bestScore = -1;
  for (const r of ROOMS) {
    if (r.id === "airlock") continue;
    const a = roomAnchor(r.id);
    const score = dist(a, threatPos) + Math.random() * 1.6;
    if (score > bestScore) {
      bestScore = score;
      best = r;
    }
  }
  return best.id;
}

export function emitSound(
  g: Game,
  pos: Vec,
  source: Entity | null,
  radius: number,
  label: string,
  color = "rgba(214,164,74,0.55)"
) {
  const waveId = g.nextId++;
  g.soundWaves.push({
    id: waveId,
    pos: { ...pos },
    t: 0,
    dur: clamp(radius * 0.085, 0.42, 1.15),
    maxR: radius,
    color,
    label,
  });
  if (g.soundWaves.length > 20) g.soundWaves.shift();

  for (const e of g.entities) {
    if (e.dead || e.id === g.playerId || (source && e.id === source.id)) continue;
    const effectiveDistance = acousticDistance(g, pos, e.pos);
    if (effectiveDistance > radius) continue;
    const strength = clamp(1 - effectiveDistance / Math.max(0.1, radius), 0, 1);
    const urgent = isUrgentSound(label);
    const actionable = radius >= 5.5 || urgent || (source?.faction === "threat" && radius >= 5);
    if (actionable) {
      const heard: HeardSignal = {
        id: waveId,
        eventId: waveId,
        pos: { ...pos },
        t: g.time,
        label,
        strength,
        sourceId: source?.id ?? null,
        sourceFaction: source?.faction ?? null,
        handled: false,
      };
      if (!e.heardSignals.some((s) => s.eventId === waveId)) {
        e.heardSignals.push(heard);
        if (e.heardSignals.length > 8) e.heardSignals.shift();
      }
    }
    if (e.faction === "crew" && e.id !== g.playerId) {
      if (radius >= 6) e.stress = clamp(e.stress + 5 + strength * 8, 0, 100);
    }
  }
}

function isUrgentSound(label: string): boolean {
  return /GUNSHOT|BREACH|SEAL IMPACT|AIRLOCK KLAXON|EXPLOSION|GLASS BREAK/i.test(label);
}

/**
 * Sound travels around corners, but bulkheads and intact hatches muffle it.
 * Sample at half-tile intervals and charge extra acoustic distance for each
 * unique obstruction instead of treating Euclidean radius as omniscient LOS.
 */
export function acousticDistance(g: Game, from: Vec, to: Vec): number {
  const direct = dist(from, to);
  if (direct < 0.35) return direct;
  const steps = Math.max(2, Math.ceil(direct * 3));
  const touched = new Set<string>();
  let obstructionCost = 0;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = Math.floor(from.x + (to.x - from.x) * t);
    const y = Math.floor(from.y + (to.y - from.y) * t);
    const key = `${x},${y}`;
    if (touched.has(key)) continue;
    touched.add(key);
    if (isWallTile(g.map, x, y)) {
      obstructionCost += 1.1;
      continue;
    }
    const barricade = g.barricades[barricadeKey(x, y)];
    if (barricade && barricade.hp > 30) obstructionCost += 0.85;
    const prop = propAt(x, y);
    if (prop?.tall) obstructionCost += 0.22;
    if (onVentTile({ x: x + 0.5, y: y + 0.5 })) obstructionCost += 0.18;
  }
  return direct + obstructionCost;
}

// ─── spatial lookups ─────────────────────────────────────────────────────────
export function nearestEntity(
  g: Game,
  from: Entity,
  range: number,
  filter?: (e: Entity) => boolean,
  includeDead = false
): Entity | undefined {
  let best: Entity | undefined;
  let bd = range;
  for (const e of g.entities) {
    if (e.id === from.id || e.ejected) continue;
    if (!includeDead && e.dead) continue;
    if (filter && !filter(e)) continue;
    const d = dist(from.pos, e.pos);
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best;
}

export function nearestVisibleEnemy(g: Game, e: Entity, range: number): Entity | undefined {
  return nearestEntity(
    g,
    e,
    range,
    (t) =>
      t.faction !== e.faction &&
      !t.dead &&
      canSee(g, e, t, false) &&
      Math.abs(angleDiff(e.facing, Math.atan2(t.pos.y - e.pos.y, t.pos.x - e.pos.x))) < 0.88
  );
}

export function nearestProp(from: Entity, range: number): Prop | undefined {
  let best: Prop | undefined;
  let bd = range;
  for (const pr of PROPS) {
    const d = Math.hypot(pr.x + 0.5 - from.pos.x, pr.y + 0.5 - from.pos.y);
    if (d < bd) {
      bd = d;
      best = pr;
    }
  }
  return best;
}

export function nearestDoor(from: Entity, range: number): Door | undefined {
  let best: Door | undefined;
  let bd = range;
  for (const d of DOORS) {
    const dd = Math.hypot(d.x + 0.5 - from.pos.x, d.y + 0.5 - from.pos.y);
    if (dd < bd) {
      bd = dd;
      best = d;
    }
  }
  return best;
}

// ─── movement & barricades ───────────────────────────────────────────────────
export function moveEntity(
  g: Game,
  e: Entity,
  dx: number,
  dy: number,
  dt: number,
  sprint: boolean,
  mult = 1
) {
  const sp = speedOf(g, e) * mult * (sprint ? 1.34 : 1);
  if (sp <= 0) return;
  if (sprint) {
    e.stamina = Math.max(0, e.stamina - 22 * dt);
    const fatMult = e.traits.includes("insomniac") ? 0.65 : 1;
    e.fatigue = clamp(e.fatigue + 2.3 * fatMult * dt, 0, 100);
    e.stepNoiseT -= dt;
    if (e.stepNoiseT <= 0) {
      e.stepNoiseT = 0.5;
      emitSound(g, e.pos, e, 4.6, "BOOTS", "rgba(126,214,200,0.28)");
      pushSfx(g, "step", e.pos, 0.55);
    }
  }
  const step = sp * dt;
  const nx = e.pos.x + dx * step;
  const ny = e.pos.y + dy * step;
  if (!isCircleBlocked(g.map, g.barricades, nx, e.pos.y, ENTITY_RADIUS, g.airlockSealed)) {
    e.pos.x = nx;
  }
  if (!isCircleBlocked(g.map, g.barricades, e.pos.x, ny, ENTITY_RADIUS, g.airlockSealed)) {
    e.pos.y = ny;
  }
  e.pos.x = clamp(e.pos.x, 1.0 + ENTITY_RADIUS, g.map.w - 1.0 - ENTITY_RADIUS);
  e.pos.y = clamp(e.pos.y, 1.0 + ENTITY_RADIUS, g.map.h - 1.0 - ENTITY_RADIUS);
}

function adjacentBarricadeOnPath(g: Game, e: Entity): { x: number; y: number } | null {
  for (const wp of e.path.slice(0, 2)) {
    const bx = Math.floor(wp.x);
    const by = Math.floor(wp.y);
    const b = g.barricades[barricadeKey(bx, by)];
    if (b && b.hp > 0 && Math.hypot(bx + 0.5 - e.pos.x, by + 0.5 - e.pos.y) < 1.65) {
      return { x: bx, y: by };
    }
  }
  return null;
}

export function damageBarricade(
  g: Game,
  bx: number,
  by: number,
  amount: number,
  attacker: Entity
) {
  const k = barricadeKey(bx, by);
  const b = g.barricades[k];
  if (!b || b.hp <= 0) return;
  const prevStage = barricadeStage(b);
  b.hp = Math.max(0, b.hp - amount);
  const center = { x: bx + 0.5, y: by + 0.5 };
  g.cameraShake = Math.max(g.cameraShake, 0.22);
  spawnSparks(g, center, 6, "#b88c4a");

  if (b.hp <= 0) {
    delete g.barricades[k];
    g.stats.barricadesBreached++;
    if (attacker.faction === "threat") {
      g.adaptive.barricadesSmashed++;
      registerHostile(g, attacker, 0.3);
    }    addDecal(g, "splinter", center, "SHATTERED HATCH BRACING", rand(0, 3));
    if (attacker.faction === "threat") {
      for (const e of g.entities) {
        if (e.faction === "crew" && !e.dead) e.hostileScore = clamp(e.hostileScore + 0.15, 0, 2.2);
      }
    }
    floatText(g, center, "BREACHED!", "#ff7a6a");
    emitSound(g, center, attacker, 9, "BREACH", "rgba(220,95,75,0.78)");
    pushSfx(g, "breach", center, 1);
    const d = doorAt(bx, by);
    say(g, "SHIP", `[ALERT: ${d ? d.label : "Hatch"} barricade breached!]`, "alert", "SHIP");
  } else {
    emitSound(g, center, attacker, 5, "IMPACT", "rgba(214,164,74,0.5)");
    pushSfx(g, "hit", center, 0.75);
    if (prevStage === "INTACT" && barricadeStage(b) === "SPLINTERED") {
      floatText(g, center, "SPLINTERED", "#e8c98a");
    }
  }
}

export function placeBarricade(g: Game, actor: Entity, door: Door): boolean {
  const k = barricadeKey(door.x, door.y);
  const existing = g.barricades[k];
  if (existing && existing.hp < existing.max && actor.inventory.scrap > 0) {
    actor.inventory.scrap--;
    existing.hp = existing.max;
    emitSound(g, { x: door.x + 0.5, y: door.y + 0.5 }, actor, 4, "HAMMER");
    pushSfx(g, "repair", { x: door.x + 0.5, y: door.y + 0.5 }, 0.7);
    return true;
  }
  if (!existing && actor.inventory.scrap > 0) {
    actor.inventory.scrap--;
    g.barricades[k] = { hp: BARRICADE_MAX_HP, max: BARRICADE_MAX_HP };
    g.stats.barricadesBuilt++;
    // Push any entity overlapping the newly sealed hatch cleanly to its nearer open side
    for (const e of g.entities) {
      if (e.ejected) continue;
      const ox = e.pos.x + ENTITY_RADIUS > door.x && e.pos.x - ENTITY_RADIUS < door.x + 1;
      const oy = e.pos.y + ENTITY_RADIUS > door.y && e.pos.y - ENTITY_RADIUS < door.y + 1;
      if (ox && oy) {
        if (door.orientation === "v") {
          e.pos.x =
            e.pos.x < door.x + 0.5
              ? door.x - ENTITY_RADIUS - 0.08
              : door.x + 1 + ENTITY_RADIUS + 0.08;
          e.pos.y = door.y + 0.5;
        } else {
          e.pos.y =
            e.pos.y < door.y + 0.5
              ? door.y - ENTITY_RADIUS - 0.08
              : door.y + 1 + ENTITY_RADIUS + 0.08;
          e.pos.x = door.x + 0.5;
        }
      }
    }
    emitSound(g, { x: door.x + 0.5, y: door.y + 0.5 }, actor, 4.5, "BARRICADE");
    pushSfx(g, "repair", { x: door.x + 0.5, y: door.y + 0.5 }, 0.8);
    return true;
  }
  return false;
}

export function followGoal(
  g: Game,
  e: Entity,
  dt: number,
  mult = 1,
  canBreach = false
): boolean {
  if (!e.goal) return true;
  if (dist(e.pos, e.goal) < 0.72) {
    e.goal = null;
    return true;
  }
  e.pathT -= dt;
  if (e.pathT <= 0 || e.path.length === 0) {
    e.path = findPath(g.map, g.barricades, e.pos, e.goal, canBreach, g.airlockSealed);
    e.pathT = 0.6;
  }
  while (e.path.length && dist(e.pos, e.path[0]) < 0.28) e.path.shift();

  if (canBreach) {
    const blocked = adjacentBarricadeOnPath(g, e);
    if (blocked) {
      e.facing = Math.atan2(blocked.y + 0.5 - e.pos.y, blocked.x + 0.5 - e.pos.x);
      if (e.attackCd <= 0) {
        const fast = g.adaptive.learned.includes("BREACH_DOCTRINE") ? 0.72 : 1;
        e.attackCd = 0.92 * fast;
        e.swingMax = 0.24;
        e.swingT = 0.24;
        damageBarricade(g, blocked.x, blocked.y, e.faction === "threat" ? 32 : 22, e);
      }
      return false;
    }
  }

  const wp = e.path[0] ?? e.goal;
  let dx = wp.x - e.pos.x;
  let dy = wp.y - e.pos.y;
  const len = Math.hypot(dx, dy) || 1;
  dx /= len;
  dy /= len;

  if (
    e.faction === "threat" &&
    e.state === "hunt" &&
    g.adaptive.learned.includes("BALLISTIC_WEAVE")
  ) {
    const sway = Math.sin(g.time * 5.2) * 0.36;
    const wx = dx - dy * sway;
    const wy = dy + dx * sway;
    const wlen = Math.hypot(wx, wy) || 1;
    dx = wx / wlen;
    dy = wy / wlen;
  }

  moveEntity(g, e, dx, dy, dt, false, mult);
  e.facing = Math.atan2(dy, dx);
  e.animT += dt * 6;
  return false;
}

// ─── damage, intent & combat ─────────────────────────────────────────────────
export function killEntity(g: Game, e: Entity, cause = "DECEASED") {
  if (e.dead) return;
  e.dead = true;
  e.downed = true;
  e.state = "dead";
  e.hp = -30;
  e.grabbedBy = null;
  e.draggedBy = null;
  e.unconscious = false;
  e.workT = 0;
  e.workKind = null;
  e.workTarget = null;
  g.stats.kills++;
  g.deaths++;
  if (!e.ejected) addDecal(g, "blood_pool", e.pos, e.name, Math.random() * Math.PI);
  say(g, "SHIP", `[CASUALTY: ${e.name} — ${cause}]`, "alert", "SHIP");
}

export function registerHostile(g: Game, source: Entity, weight: number) {
  for (const e of g.entities) {
    if (e.faction !== "crew" || e.dead) continue;
    if (dist(e.pos, source.pos) > 9.5 && !canSee(g, e, source, false)) continue;
    e.hostileScore = clamp(e.hostileScore + weight, 0, 2.2);
    e.nonHostileScore = Math.max(0, e.nonHostileScore - weight * 0.6);    e.stress = clamp(e.stress + 8, 0, 100);
  }
  // A kill is ship-wide news over RADIO — distrust propagates beyond witnesses.
  if (weight >= 0.85) {
    for (const e of g.entities) {
      if (e.faction !== "crew" || e.dead) continue;
      e.hostileScore = clamp(e.hostileScore + 0.3, 0, 2.2);
    }
  }
}

export function registerNonHostile(g: Game, source: Entity, weight: number, reason: string) {
  let witness: Entity | undefined;
  for (const e of g.entities) {
    if (e.faction !== "crew" || e.dead) continue;
    if (dist(e.pos, source.pos) > 9.5 && !canSee(g, e, source, false)) continue;
    e.nonHostileScore = clamp(e.nonHostileScore + weight, 0, 2.2);
    e.hostileScore = Math.max(0, e.hostileScore - weight * 0.45);
    e.stress = Math.max(0, e.stress - 6);
    if (!witness && e.id !== g.playerId) witness = e;
  }
  if (witness && witness.quickChatCd <= 0) {
    const rung = hesitationRung(witness);
    const line =
      rung === "COMPLY"
        ? `[REPORT: Unit ${reason}. Lowering weapon — let it pass.]`
        : `[CONFUSED: Contact ${reason}. Holding fire.]`;
    say(g, witness.name, line, "confused", "RADIO", witness.id);
    witness.quickChatCd = 7;
  }
}

export function applyDamage(
  g: Game,
  target: Entity,
  amount: number,
  cause: string,
  sourceId: string
) {
  if (target.dead) return;
  const mult = target.cyber.includes("dermal_weave") ? 0.85 : 1;
  const bleedFactor = cause === "scalpel" ? 0.85 : cause === "gunshot" ? 0.55 : 0.48;
  target.hp -= amount * mult;
  target.bleed = clamp(target.bleed + amount * bleedFactor * mult, 0, 100);
  target.hitFlashT = 0.14;
  target.tuckedT = 0;
  inflictWound(target, cause, amount * mult, g.nextId++, g.time);
  // Interrupt channelled work on damage
  if (target.workT > 0 && target.id === g.playerId) {
    target.workT = 0;
    target.workKind = null;
    target.workTarget = null;
    toast(g, "ACTION INTERRUPTED BY DAMAGE");
  }
  const stressMult =
    (target.cyber.includes("cortisol_dampener") ? 0.65 : 1) *
    (target.traits.includes("brave") ? 0.8 : 1);
  if (target.faction === "crew") {
    target.stress = clamp(target.stress + 18 * stressMult, 0, 100);
  }
  target.lastAttackT = g.time;
  target.bandaged = false;

  if (cause === "gunshot" && target.faction === "threat") {
    g.adaptive.shotsEndured++;
    target.attackCd = Math.max(target.attackCd, 0.48);
  }

  const source = g.entities.find((e) => e.id === sourceId);
  if (source) {
    source.lastAttackT = g.time;
    if (source.faction === "threat") {
      registerHostile(g, source, cause === "gunshot" ? 0.25 : 0.45);
    }
    // Friendly-fire blame: crew shooting crew is a decision everyone remembers.
    if (
      source.faction === "crew" &&
      target.faction === "crew" &&
      source.id !== target.id &&
      (cause === "gunshot" || cause === "misfire")
    ) {
      source.friendlyFire = (source.friendlyFire ?? 0) + 1;
      source.crewDistrust = clamp((source.crewDistrust ?? 0) + 0.34, 0, 1);
      const line =
        target.id === g.playerId
          ? `[PLEA: ${source.callsign}! Watch where you're pointing that!]`
          : `[ORDER: ${source.callsign} — weapon safe! You hit ${target.callsign}!]`;
      say(g, target.name, line, "plea", "LOCAL", target.id);
      floatText(g, source.pos, "BLAMED", "#e08a7a");
      for (const witness of g.entities) {
        if (
          witness.faction !== "crew" ||
          witness.id === source.id ||
          witness.id === target.id ||
          witness.dead ||
          witness.downed ||
          !canSee(g, witness, source, false)
        ) {
          continue;
        }
        say(g, witness.name, `[ORDER: ${source.callsign}, lower that weapon before someone dies.]`, "order", "LOCAL", witness.id);
        witness.quickChatCd = 6;
        break;
      }
    }
  }

  if (target.hp <= 0 && !target.downed) {
    target.downed = true;
    target.state = "downed";
    target.grabbedBy = null;
    target.draggedBy = null;
    target.unconscious = false;
    target.bleed = clamp(target.bleed + 18, 0, 100);
    g.stats.downed++;
    if (target.faction === "crew") {
      say(g, target.name, "[PLEA: I'm down — bleeding out!]", "plea", "LOCAL", target.id);
    } else {
      say(g, "SHIP", "[TELEMETRY: Unit 07 chassis incapacitated — restrain now!]", "order", "SHIP");
    }
    if (source?.faction === "threat") {
      registerNonHostile(g, source, 0.38, "subdued its target without killing");
    }
  }
  if (target.hp <= -25) {
    if (source?.faction === "threat") registerHostile(g, source, 0.9);
    killEntity(g, target);
  }
}

export function resolveMelee(g: Game, e: Entity) {
  const reach = e.weapon === "claws" ? 2.05 : 1.78;
  const targets = g.entities.filter((t) => {
    if (t.id === e.id || t.dead || t.faction === e.faction) return false;
    if (dist(t.pos, e.pos) > reach) return false;
    const bearing = Math.atan2(t.pos.y - e.pos.y, t.pos.x - e.pos.x);
    return Math.abs(angleDiff(e.facing, bearing)) < 1.05;
  });

  if (targets.length > 0) {
    targets.sort((a, b) => dist(a.pos, e.pos) - dist(b.pos, e.pos));
    const t = targets[0];
    let dmg =
      e.weapon === "claws"
        ? rand(22, 34)
        : e.weapon === "wrench"
          ? rand(12, 20)
          : rand(9, 15);
    if (e.cyber.includes("hydraulic_arm")) dmg *= 1.4;
    dmg *= woundMods(e).melee;
    const cause = e.weapon === "scalpel" ? "scalpel" : "melee";
    applyDamage(g, t, dmg, cause, e.id);
    t.attackCd = Math.max(t.attackCd, 0.34);
    // Subtle knockback impulse
    const kb = e.faction === "threat" ? 3.2 : 1.8;
    t.vel.x += Math.cos(e.facing) * kb;
    t.vel.y += Math.sin(e.facing) * kb;
    floatText(g, t.pos, `-${Math.round(dmg)}`, "#ff9a7a");
    spawnBlood(g, t.pos, e.weapon === "claws" ? 10 : 5, t.name);
    pushSfx(g, "hit", t.pos, 0.9);
    g.cameraShake = Math.max(g.cameraShake, e.id === g.playerId ? 0.28 : 0.14);
    if (e.id === g.playerId || t.id === g.playerId) g.hitstopT = 0.032;
    return;
  }

  // Check if striking a barricaded hatch ahead
  const bx = Math.floor(e.pos.x + Math.cos(e.facing) * 1.1);
  const by = Math.floor(e.pos.y + Math.sin(e.facing) * 1.1);
  if (g.barricades[barricadeKey(bx, by)]) {
    let structDmg = e.faction === "threat" ? 34 : 22;
    if (e.cyber.includes("hydraulic_arm")) structDmg *= 1.5;
    damageBarricade(g, bx, by, structDmg, e);
  }
}

export function fireSidearm(
  g: Game,
  shooter: Entity,
  target: Entity | undefined,
  acc: number,
  dmgMin: number,
  dmgMax: number
) {
  shooter.ammo--;
  shooter.muzzleT = 0.08;
  const spread = (1 - acc) * 1.25;
  const baseAng =
    target && shooter.id !== g.playerId
      ? Math.atan2(target.pos.y - shooter.pos.y, target.pos.x - shooter.pos.x)
      : shooter.facing;
  const ang = baseAng + (Math.random() - 0.5) * spread;
  const hitWallDist = castRay(g.map, shooter.pos, ang, 12, g.barricades, 0.12);
  let endPt: Vec = {
    x: shooter.pos.x + Math.cos(ang) * hitWallDist,
    y: shooter.pos.y + Math.sin(ang) * hitWallDist,
  };

  const didHit = !!(target && Math.random() < acc);
  if (didHit && target) {
    endPt = { ...target.pos };
    if (shooter.id === g.playerId) g.stats.hits++;
    const dmg = rand(dmgMin, dmgMax);
    applyDamage(g, target, dmg, "gunshot", shooter.id);
    target.vel.x += Math.cos(baseAng) * 2.2;
    target.vel.y += Math.sin(baseAng) * 2.2;
    spawnBlood(g, target.pos, 8, target.name);
    floatText(g, target.pos, `-${Math.round(dmg)}`, "#ffb08a");
    pushSfx(g, "hit", target.pos, 0.85);
    if (shooter.id === g.playerId) g.hitstopT = 0.035;
  } else {
    if (hitWallDist < 11.9) {
      spawnSparks(g, endPt, 7, "#ffd996");
      addDecal(g, "scorch", endPt, "9MM RICOCHET", ang);
    }
    if (target && shooter.id === g.playerId) {
      floatText(g, target.pos, `MISS (${Math.round(acc * 100)}%)`, "#8fa3a8");
    }
  }

  g.tracers.push({ a: { ...shooter.pos }, b: endPt, t: 0.15, maxT: 0.15, color: "#ffd9a0" });
  pushSfx(g, "shot", shooter.pos, 1);
  emitSound(g, shooter.pos, shooter, 14, "GUNSHOT", "rgba(255,190,110,0.85)");
  say(
    g,
    "SHIP",
    `[ALERT: Firearm discharge — ${roomName(roomAt(shooter.pos.x, shooter.pos.y))}]`,
    "alert",
    "SHIP"
  );
}

/** Kinematic throw: launches target with high impulse; wall/barricade impact resolves in updateKinematics. */
export function throwTarget(g: Game, e: Entity, target: Entity) {
  target.grabbedBy = null;
  target.draggedBy = null;
  const speed = e.faction === "threat" ? 11.5 : 8.2 + (e.cyber.includes("hydraulic_arm") ? 2.5 : 0);
  target.vel.x = Math.cos(e.facing) * speed;
  target.vel.y = Math.sin(e.facing) * speed;
  target.thrownBy = e.id;
  target.attackCd = Math.max(target.attackCd, 0.85);
  applyDamage(g, target, rand(8, 13), "throw", e.id);
  g.stats.throws++;
  g.cameraShake = Math.max(g.cameraShake, 0.28);
  pushSfx(g, "throw", e.pos, 0.95);
  floatText(g, target.pos, "THROWN", "#ffd08a");
  if (e.faction === "threat") registerHostile(g, e, 0.35);
}

/** Starts the hermetic airlock depressurization cycle, sealing D-AIRLOCK. */
export function startAirlockCycle(g: Game, initiator: Entity, target: Entity): boolean {
  if (g.ejectT > 0) return false;
  if (!isInAirlock(target.pos)) return false;
  target.draggedBy = null;  g.ejectT = EJECT_CYCLE;
  g.ejectTargetId = target.id;
  g.airlockInitiatorId = initiator.id;
  g.airlockSealHp = 60;
  g.airlockSealed = true;
  // Clear any entity straddling the mag-sealed hatch tile cleanly to its nearer side
  for (const e of g.entities) {
    if (e.ejected) continue;
    const overlapsX =
      e.pos.x + ENTITY_RADIUS > AIRLOCK_DOOR.x && e.pos.x - ENTITY_RADIUS < AIRLOCK_DOOR.x + 1;
    const overlapsY =
      e.pos.y + ENTITY_RADIUS > AIRLOCK_DOOR.y && e.pos.y - ENTITY_RADIUS < AIRLOCK_DOOR.y + 1;
    if (overlapsX && overlapsY) {
      e.pos.x =
        e.id === initiator.id || e.pos.x < AIRLOCK_DOOR.x + 0.5
          ? AIRLOCK_DOOR.x - ENTITY_RADIUS - 0.08
          : AIRLOCK_DOOR.x + 1 + ENTITY_RADIUS + 0.08;
      e.pos.y = AIRLOCK_DOOR.y + 0.5;
    }
  }
  pushSfx(g, "alarm", AIRLOCK_PANEL_POS, 1);
  emitSound(g, { x: 27.5, y: 10.5 }, initiator, 10, "AIRLOCK KLAXON", "rgba(255,120,90,0.85)");
  say(
    g,
    "SHIP",
    `[AIRLOCK: Inner hatch sealed. Depressurising — ${EJECT_CYCLE.toFixed(1)}s]`,
    "alert",
    "SHIP"
  );
  return true;
}

// ─── care: tending & tucking in (Unit 07's gentler verbs) ────────────────────
export function nearestBed(pos: Vec, range: number): Prop | undefined {
  let best: Prop | undefined;
  let bd = range;
  for (const pr of PROPS) {
    if (pr.kind !== "bed" && pr.kind !== "bunk") continue;
    const d = Math.hypot(pr.x + 0.5 - pos.x, pr.y + 0.5 - pos.y);
    if (d < bd) {
      bd = d;
      best = pr;
    }
  }
  return best;
}

/** Clear a sleeper's reservation when they stand, are moved, or the slot expires. */
export function releaseBunk(g: Game, e: Entity) {
  if (!e.restBunkId) return;
  const reservation = g.ship.bunkReservations[e.restBunkId];
  if (reservation?.entityId === e.id) delete g.ship.bunkReservations[e.restBunkId];
  e.restBunkId = null;
}

/**
 * Pick an unoccupied bunk (or Medbay bed) for a sleeping crewmember.
 * Assignments rotate deterministically so workers do not all pile onto one bed.
 */
export function assignBunk(g: Game, e: Entity): Prop | undefined {
  if (e.restBunkId) {
    const existing = PROPS.find((pr) => pr.id === e.restBunkId);
    const reservation = g.ship.bunkReservations[e.restBunkId];
    if (existing && reservation?.entityId === e.id) return existing;
    releaseBunk(g, e);
  }
  for (const [id, reservation] of Object.entries(g.ship.bunkReservations)) {
    const holder = g.entities.find((other) => other.id === reservation.entityId);
    // Expire by time/death/ejection only. Never evict a live worker's bunk
    // simply because the caller is a different crewmember.
    if (g.time > reservation.until || !holder || holder.dead || holder.ejected) {
      delete g.ship.bunkReservations[id];
    }
  }
  const beds = PROPS.filter((pr) => pr.kind === "bunk" || pr.kind === "bed");
  for (let i = 0; i < beds.length; i++) {
    const bed = beds[(i + e.shiftSlot) % beds.length];
    const reservation = g.ship.bunkReservations[bed.id];
    // A live reservation belongs to somebody else, even when their timer is
    // still ticking. Never hand the same bunk to two different workers.
    if (!reservation) {
      g.ship.bunkReservations[bed.id] = { entityId: e.id, until: e.dutyUntil };
      e.restBunkId = bed.id;
      return bed;
    }
    if (reservation.entityId !== e.id) continue;
    // The existing assignment belongs to this worker; extend its lease only.
    e.restBunkId = bed.id;
    return bed;
  }
  return undefined;
}

/** Waking hours and heavy work tire people out; insomniacs tire more slowly. */
export function accumulateFatigue(e: Entity, dt: number, multiplier = 1): void {
  const insomniaFactor = e.traits.includes("insomniac") ? 0.55 : 1;
  e.fatigue = Math.min(100, e.fatigue + dt * multiplier * insomniaFactor);
}

/** Does a crewmember need a rest? Slot-based windows keep at least two on watch. */
export function needsRest(g: Game, e: Entity): boolean {
  if (e.fatigue >= 72 || e.dutyUntil <= g.time) return true;
  return false;
}

/** Starts a non-emergency rest window and reserves a bed if one is available. */
export function scheduleRest(g: Game, e: Entity): boolean {
  if (!needsRest(g, e)) return false;
  const bed = assignBunk(g, e);
  if (!bed) {
    e.dutyUntil = g.time + 45; // retry when another sleeper frees a bed
    return false;
  }
  const duration = e.fatigue >= 70 ? 42 : 26;
  // Travel time is not rest. Never start the recovery timer before the worker
  // has actually reached the reserved bunk, otherwise a blocked route sleeps forever.
  e.dutyUntil = g.time + duration;
  const reservation = g.ship.bunkReservations[bed.id];
  if (reservation) reservation.until = g.time + duration + 45;
  e.state = "rest";
  e.goal = { x: bed.x + 0.5, y: bed.y + 0.5 };
  e.goalId = `rest:${bed.id}`;
  if (e.quickChatCd <= 0) {
    say(g, e.name, `[STATUS: Off watch for ${duration}s. Back up after a bunk rest.]`, "status", "LOCAL", e.id);
    e.quickChatCd = 8;
  }
  return true;
}

/** Presses a wound closed: stops bleeding and dresses every wound. Crew notice. */
export function tendWounds(g: Game, carer: Entity, victim: Entity) {
  victim.bleed = 0;
  victim.bandaged = true;
  for (const w of victim.wounds) w.bandaged = true;
  victim.hp = Math.max(victim.hp, Math.min(victim.maxHp, victim.hp + 10));
  victim.stress = Math.max(0, victim.stress - 20);
  pushSfx(g, "ui", victim.pos, 0.8);
  floatText(g, victim.pos, "TENDED", "#9fe0d4");
  if (carer.faction === "threat") {
    registerNonHostile(g, carer, 0.45, "stopped a worker's bleeding with her own hands");
    say(g, carer.name, "[There. Hold still for me. It will stop hurting soon.]", "plea", "LOCAL", carer.id);
  }
}

/** Lays a carried body in a bunk under a blanket; they rest, heal and wake later. */
export function tuckIn(g: Game, carrier: Entity, victim: Entity, bed?: Prop) {  victim.draggedBy = null;
  victim.carried = false;
  if (bed) {
    victim.pos.x = bed.x + 0.5;
    victim.pos.y = bed.y + 0.5;
  }
  victim.bleed = 0;
  victim.bandaged = true;
  for (const w of victim.wounds) w.bandaged = true;  victim.unconscious = true;
  victim.rememberedKindness = true;
  victim.tuckedT = 16;
  victim.vel.x = 0;
  victim.vel.y = 0;
  floatText(g, victim.pos, "TUCKED IN", "#9fe0d4");
  pushSfx(g, "ui", victim.pos, 0.8);
  toast(g, `${victim.callsign} TUCKED IN`);
  if (carrier.faction === "threat") {
    registerNonHostile(g, carrier, 0.55, "carried a worker to a bunk and tucked them in");
    say(g, carrier.name, "[Rest now, little one. I will keep the corridor quiet.]", "plea", "LOCAL", carrier.id);
  }
}
