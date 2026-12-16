// ─── HOLLOW VESSEL · crew social AI: courage, rescue, mourning, search ───────
// M2.6. Pure helpers used by ai.ts. Keeps the utility maths in one place so the
// GOAP ladder in decideCrew stays readable.

import { SHIFT_PHASE_SECONDS, clamp, dist } from "./catalog";
import { PROPS } from "./ship";
import { canSee, hesitation, pushSfx, say } from "./sim";
import type { DutyPhase, DutyWatch, Entity, Game, RoleId, RoomId, Vec } from "./types";

// ─── M3.0 rotating duty shifts (Alpha / Beta / Gamma) ────────────────────────
const WATCH_ORDER: DutyWatch[] = ["alpha", "beta", "gamma"];
const PHASE_ORDER: DutyPhase[] = ["watch", "mess", "rest"];
const MESS_SEATS: Vec[] = [
  { x: 24.5, y: 17.5 },
  { x: 26.5, y: 17.5 },
  { x: 25.5, y: 16.5 },
  { x: 25.5, y: 18.5 },
];
const ROLE_STATIONS: Record<Exclude<RoleId, "rogue">, RoomId[]> = {
  engineer: ["engineering", "bridge", "cargo"],
  surgeon: ["medbay", "quarters", "bridge"],
  security: ["bridge", "cargo", "corridor", "medbay"],
  quartermaster: ["cargo", "quarters", "engineering"],
};

function slotHash(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h;
}

export function assignDutyWatch(index: number): DutyWatch {
  return WATCH_ORDER[index % WATCH_ORDER.length];
}

export function currentWatchCycle(time: number): number {
  return Math.max(0, Math.floor(time / SHIFT_PHASE_SECONDS));
}

export function phaseForWatch(watch: DutyWatch, time: number): DutyPhase {
  const offset = watch === "beta" ? 1 : watch === "gamma" ? 2 : 0;
  return PHASE_ORDER[(currentWatchCycle(time) + offset) % PHASE_ORDER.length];
}

/** Current duty phase for a crewmember. Insomniacs skip REST; exhausted crew seek a bunk. */
export function dutyPhaseOf(e: Entity, time: number): DutyPhase {
  if (e.faction !== "crew") return "watch";
  const insomniac = e.traits.includes("insomniac");
  if (e.fatigue > 72 && !insomniac) return "rest";
  const base = phaseForWatch(e.dutyWatch ?? "alpha", time);
  if (base === "rest" && (insomniac || e.stress > 65)) return "watch";
  return base;
}

export function watchBellSummary(time: number): string {
  const p = (w: DutyWatch) => phaseForWatch(w, time).toUpperCase();
  return `A:${p("alpha")} · B:${p("beta")} · C:${p("gamma")}`;
}

export function dutyBunkPos(e: Entity): Vec {
  const bunks = PROPS.filter((p) => p.kind === "bunk" && p.room === "quarters");
  if (bunks.length === 0) return { x: 22.5, y: 15.5 };
  const pick = bunks[slotHash(e.id) % bunks.length];
  return { x: pick.x + 0.5, y: pick.y + 0.5 };
}

export function dutyMessSeat(e: Entity): Vec {
  const seat = MESS_SEATS[slotHash(e.id) % MESS_SEATS.length];
  return { ...seat };
}

export function dutyStationRoom(e: Entity): RoomId {
  if (e.role === "rogue") return "cargo";
  const pool = ROLE_STATIONS[e.role];
  return pool[Math.floor(Math.random() * pool.length)];
}

/** Living crew who can currently see / stand near `e` (used as a courage signal). */
export function alliesInSight(g: Game, e: Entity): Entity[] {
  return g.entities.filter(
    (c) =>
      c.faction === "crew" &&
      c.id !== e.id &&
      !c.dead &&
      !c.ejected &&
      !c.downed &&
      !c.unconscious &&
      !c.restrained &&
      dist(c.pos, e.pos) < 9 &&
      canSee(g, e, c, false)
  );
}

function downedAllyNear(g: Game, e: Entity): boolean {
  return g.entities.some((c) => {
    if (c.faction !== "crew" || c.id === e.id) return false;
    if (canSee(g, e, c, true)) {
      return !c.dead && (c.downed || c.unconscious) && dist(c.pos, e.pos) < 8;
    }
    const last = e.memory[c.id];
    return !!last && !last.dead && last.downed && g.time - last.t < 12 && dist(last.pos, e.pos) < 8;
  });
}

/**
 * Fight-or-flight utility in [0,1]. Crew commit to a melee/ranged stand when
 * this clears ~0.6: numbers, health, a loaded weapon, bravery and loyalty push
 * it up; panic, cowardice, fractures and hesitation pull it down.
 */
export function combatScore(g: Game, e: Entity, threat: Entity | undefined): number {
  let s = 0.22;
  s += Math.min(3, alliesInSight(g, e).length) * 0.13;
  s += (e.hp / Math.max(1, e.maxHp)) * 0.2;
  if (e.weapon === "pistol" && e.ammo > 0) s += 0.18;
  if (e.traits.includes("brave")) s += 0.2;
  if (e.traits.includes("loyal") && downedAllyNear(g, e)) s += 0.25;
  if (e.traits.includes("cowardly")) s -= 0.3;
  s -= e.stress / 200;
  s -= hesitation(e) * 0.5;
  if (threat && canSee(g, e, threat, false) && threat.hp < threat.maxHp * 0.5) s += 0.1;
  if (e.wounds.some((w) => w.kind === "fracture" && !w.splint)) s -= 0.15;
  return clamp(s, 0, 1);
}

/** The downed/unconscious crewmate this entity is currently hauling, if any. */
export function carriedBy(g: Game, e: Entity): Entity | undefined {
  return g.entities.find((x) => x.draggedBy === e.id && x.carried);
}

export interface RescueLead {
  entity: Entity;
  pos: Vec; // verified sight or last-seen position, not hidden live coordinates
}

export function casualtyLead(g: Game, rescuer: Entity, target: Entity): { pos: Vec; visible: boolean } | null {
  if (canSee(g, rescuer, target, true)) {
    if (target.dead || !(target.downed || target.unconscious) || target.draggedBy || target.restrained) {
      return null;
    }
    return { pos: { ...target.pos }, visible: true };
  }
  const memory = rescuer.memory[target.id];
  if (!memory || memory.dead || !memory.downed || g.time - memory.t >= 12) return null;
  return { pos: { ...memory.pos }, visible: false };
}

/** A casualty worth rescuing, from direct sight or a recent downed memory. */
export function rescueCandidate(
  g: Game,
  e: Entity,
  threat: Entity | undefined
): RescueLead | undefined {
  if (e.traits.includes("cowardly")) return undefined;
  const sees = !!(threat && !threat.dead && canSee(g, e, threat, false));
  const memory = threat ? e.memory[threat.id] : undefined;
  const knownThreatPos = sees
    ? threat?.pos
    : memory && g.time - memory.t < 12 && memory.confidence > 0.12
      ? memory.pos
      : undefined;
  if (knownThreatPos && dist(e.pos, knownThreatPos) < 9) return undefined;
  let best: RescueLead | undefined;
  let bd = 16;
  for (const c of g.entities) {
    if (c.faction !== "crew" || c.id === e.id) continue;
    const lead = casualtyLead(g, e, c);
    if (!lead) continue;
    const { pos } = lead;
    if (knownThreatPos && dist(pos, knownThreatPos) < 6) continue;
    const d = dist(e.pos, pos);
    if (d < bd) {
      bd = d;
      best = { entity: c, pos: { ...pos } };
    }
  }
  return best;
}

/** Scoops a downed crewmate into their arms (wife carry, NPC edition). */
export function startCarryNPC(g: Game, carrier: Entity, victim: Entity) {
  victim.draggedBy = carrier.id;
  victim.carried = true;
  victim.grabbedBy = null;
  victim.vel = { x: 0, y: 0 };
  pushSfx(g, "ui", victim.pos, 0.6);
  say(g, carrier.name, `[STATUS: Got you, ${victim.callsign}. Bed. Now.]`, "status", "LOCAL", carrier.id);
}

export function dropCarry(victim: Entity) {
  victim.draggedBy = null;
  victim.carried = false;
}

/**
 * Mourning: the first time a crewmate sees a corpse of a colleague, they stop,
 * lose composure and (if Unit 07 is close) get more wary. Once per corpse.
 */
export function witnessReactions(g: Game, e: Entity, threat: Entity | undefined) {
  if (!e.mourned) e.mourned = [];
  for (const c of g.entities) {
    if (c.faction !== "crew" || !c.dead || c.id === e.id || e.mourned.includes(c.id)) continue;
    if (!canSee(g, e, c, true)) continue;
    e.mourned.push(c.id);
    e.stress = clamp(e.stress + 12, 0, 100);
    if (e.traits.includes("loyal") || e.role === "surgeon") {
      say(g, e.name, `[STATUS: ${c.callsign} is gone. Oh— no. No.]`, "alert", "LOCAL", e.id);
    } else {
      say(g, e.name, `[ALERT: ${c.callsign} is down. Everyone keep low.]`, "alert", "LOCAL", e.id);
    }
    const threatKnown = threat &&
      (canSee(g, e, threat, false)
        ? threat.pos
        : e.memory[threat.id] && g.time - e.memory[threat.id].t < 12
          ? e.memory[threat.id].pos
          : undefined);
    if (threatKnown && dist(e.pos, threatKnown) < 9) {
      e.hostileScore = clamp(e.hostileScore + 0.12, 0, 2.2);
    }
    break; // one reaction per think tick keeps the radio readable
  }
}

/**
 * Search lead: a loyal crewmate or the surgeon who lost sight of a colleague
 * 8–35 s ago goes to look where they were last seen. Rate-limited via searchAt.
 */
export function missingAllyLead(
  g: Game,
  e: Entity
): { id: string; pos: Vec; callsign: string } | undefined {
  if (!(e.traits.includes("loyal") || e.role === "surgeon")) return undefined;
  if (e.searchAt !== undefined && g.time < e.searchAt) return undefined;
  for (const [id, mem] of Object.entries(e.memory)) {
    const c = g.entities.find((x) => x.id === id);
    if (!c || c.faction !== "crew" || mem.dead || c.id === e.id) continue;
    const age = g.time - mem.t;
    if (age < 8 || age > 35) continue;
    if (canSee(g, e, c, true)) continue;
    return { id, pos: { ...mem.pos }, callsign: c.callsign };
  }
  return undefined;
}
