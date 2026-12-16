// ─── HOLLOW VESSEL · ship geometry, props, pathfinding & 9-rule validator ────
// Source of truth for the enclosed 30×20 hull documented in [[05_Ship_Map_&_Tooling]]

import { BARRICADE_SPLINTER_HP, ENTITY_RADIUS } from "./catalog";
import type {
  Barricade,
  Door,
  Game,
  Prop,
  Room,
  RoomId,
  ShipMap,
  ValidationRuleResult,
  Vec,
} from "./types";

export const MAP_ROWS: string[] = [
  "##############################", // 0
  "#BBBBBBBBv..##..##..vMMMMMMMM#", // 1
  "#BBBBBBBB#..........#MMMMMMMM#", // 2
  "#BBBBBBBB+..........+MMMMMMMM#", // 3
  "#BBBBBBBB#..........#MMMMMMMM#", // 4
  "#BBBBBBBB#..##..##..#MMMMMMMM#", // 5
  "##v#+#####..........###v#+####", // 6
  "#............................#", // 7
  "#........###v+#####.......####", // 8
  "#..###...#CCCCCCCC#..##...#AA#", // 9
  "#........+CCCCCCCC+.......+AA#", // 10
  "#..###...#CCCCCCCC#..##...#AA#", // 11
  "#........#####+####.......####", // 12
  "#............................#", // 13
  "##v#+#####..........###v#+####", // 14
  "#EEEEEEEE#..##..##..vQQQQQQQQ#", // 15
  "#EEEEEEEEv..........#QQQQQQQQ#", // 16
  "#EEEEEEEE+..........+QQQQQQQQ#", // 17
  "#EEEEEEEE#..........#QQQQQQQQ#", // 18
  "##############################", // 19
];

export const MAP_W = MAP_ROWS[0].length;
export const MAP_H = MAP_ROWS.length;
export const SHIP_MAP: ShipMap = { rows: MAP_ROWS, w: MAP_W, h: MAP_H };

export const ROOMS: Room[] = [
  { id: "bridge", code: "01", name: "BRIDGE", x0: 1, y0: 1, x1: 8, y1: 5, tint: "#1a2b32", accent: "#6ec2d6" },
  { id: "medbay", code: "02", name: "MEDBAY", x0: 21, y0: 1, x1: 28, y1: 5, tint: "#1c2d29", accent: "#8fd6c0" },
  { id: "cargo", code: "03", name: "CARGO", x0: 10, y0: 9, x1: 17, y1: 11, tint: "#29241e", accent: "#c8b482" },
  { id: "engineering", code: "04", name: "ENGINEERING", x0: 1, y0: 15, x1: 8, y1: 18, tint: "#2b241c", accent: "#e0a958" },
  { id: "quarters", code: "05", name: "QUARTERS", x0: 21, y0: 15, x1: 28, y1: 18, tint: "#242030", accent: "#b7a6d6" },
  { id: "airlock", code: "06", name: "AIRLOCK", x0: 27, y0: 9, x1: 28, y1: 11, tint: "#2d1a1a", accent: "#e06a5a" },
];

export const DOOR_HP = 140;

/** Static hatch catalog. Runtime state lives in per-game `Game.doors` clones. */
const DOOR_CATALOG: Omit<Door, "open" | "openT" | "closeT" | "hp">[] = [
  { id: "D-BRIDGE-E", x: 9, y: 3, label: "BRIDGE EAST HATCH", orientation: "v" },
  { id: "D-BRIDGE-S", x: 4, y: 6, label: "BRIDGE SOUTH HATCH", orientation: "h" },
  { id: "D-MED-W", x: 20, y: 3, label: "MEDBAY WEST HATCH", orientation: "v" },
  { id: "D-MED-S", x: 25, y: 6, label: "MEDBAY SOUTH HATCH", orientation: "h" },
  { id: "D-CARGO-N", x: 13, y: 8, label: "CARGO NORTH HATCH", orientation: "h" },
  { id: "D-CARGO-W", x: 9, y: 10, label: "CARGO WEST HATCH", orientation: "v" },
  { id: "D-CARGO-E", x: 18, y: 10, label: "CARGO EAST HATCH", orientation: "v" },
  { id: "D-CARGO-S", x: 14, y: 12, label: "CARGO SOUTH HATCH", orientation: "h" },
  { id: "D-AIRLOCK", x: 26, y: 10, label: "AIRLOCK INNER HATCH", orientation: "v" },
  { id: "D-ENG-N", x: 4, y: 14, label: "ENGINEERING NORTH HATCH", orientation: "h" },
  { id: "D-ENG-E", x: 9, y: 17, label: "ENGINEERING EAST HATCH", orientation: "v" },
  { id: "D-QTR-N", x: 25, y: 14, label: "QUARTERS NORTH HATCH", orientation: "h" },
  { id: "D-QTR-W", x: 20, y: 17, label: "QUARTERS WEST HATCH", orientation: "v" },
];

export const DOORS: Door[] = DOOR_CATALOG.map((d) => ({
  ...d,
  open: true,
  openT: 1,
  closeT: 0,
  hp: DOOR_HP,
}));

export const AIRLOCK_DOOR: Door = DOORS.find((d) => d.id === "D-AIRLOCK")!;
export const AIRLOCK_PANEL_POS: Vec = { x: 25.5, y: 9.5 };
export const AIRLOCK_STAND_POS: Vec = { x: 25.4, y: 10.5 };

const P = (
  id: string,
  kind: Prop["kind"],
  x: number,
  y: number,
  label: string,
  room: RoomId,
  solid = true,
  tall = true
): Prop => ({ id, kind, x, y, solid, tall, label, room });

export const PROPS: Prop[] = [
  // Bridge (1..8, 1..5) — hatches (9,3) & (4,6) kept clear
  P("console-1", "console", 2, 1, "HELM CONSOLE", "bridge"),
  P("console-2", "console", 4, 1, "NAV CONSOLE", "bridge"),
  P("console-3", "console", 6, 1, "COMMS CONSOLE", "bridge"),
  P("relay-1", "relay", 7, 2, "COMMS RELAY", "bridge"),
  P("chair-1", "chair", 4, 3, "CAPTAIN'S CHAIR", "bridge", false, false),
  P("table-1", "table", 6, 4, "NAV TABLE", "bridge", true, false),
  P("conduit-1", "conduit", 1, 4, "BRIDGE CONDUIT", "bridge"),

  // Medbay (21..28, 1..5) — hatches (20,3) & (25,6) kept clear
  P("bed-1", "bed", 22, 1, "MED BED A", "medbay", false, false),
  P("bed-2", "bed", 25, 1, "MED BED B", "medbay", false, false),
  P("autoclave", "autoclave", 28, 1, "AUTOCLAVE", "medbay"),
  P("surgery", "table", 24, 3, "SURGICAL TABLE", "medbay", true, false),
  P("medlocker", "locker", 21, 5, "MED LOCKER", "medbay"),
  P("morgue", "morgue", 28, 4, "MORGUE DRAWER", "medbay"),

  // Engineering (1..8, 15..18) — hatches (4,14) & (9,17) kept clear
  P("toollocker", "locker", 1, 15, "TOOL LOCKER", "engineering"),
  P("scrubber", "scrubber", 8, 15, "O2 SCRUBBER", "engineering"),
  P("reactor-1", "reactor", 5, 16, "REACTOR CORE A", "engineering"),
  P("reactor-2", "reactor", 6, 16, "REACTOR CORE B", "engineering"),
  P("conduit-2", "conduit", 1, 18, "ENG CONDUIT", "engineering"),
  P("fuelcell", "fuelcell", 7, 18, "FUEL CELL", "engineering"),

  // Quarters (21..28, 15..18) — hatches (25,14) & (20,17) kept clear
  P("bunk-1", "bunk", 22, 15, "BUNK A", "quarters", false, false),
  P("bunk-2", "bunk", 27, 15, "BUNK B", "quarters", false, false),
  P("bunk-3", "bunk", 22, 18, "BUNK C", "quarters", false, false),
  P("bunk-4", "bunk", 27, 18, "BUNK D", "quarters", false, false),
  P("locker-q", "locker", 28, 16, "CREW LOCKER", "quarters"),
  P("table-q", "table", 25, 17, "MESS TABLE", "quarters", true, false),
  P("conduit-3", "conduit", 28, 18, "QUARTERS CONDUIT", "quarters"),

  // Cargo (10..17, 9..11) — all 4 hatches N(13,8) W(9,10) E(18,10) S(14,12) kept clear
  P("weapons", "weaponlocker", 10, 9, "WEAPON LOCKER", "cargo"),
  P("crate-1", "crate", 15, 9, "CARGO CRATE", "cargo"),
  P("conduit-4", "conduit", 17, 9, "CARGO CONDUIT", "cargo"),
  P("crate-2", "crate", 10, 11, "CARGO CRATE", "cargo"),
  P("rations", "crate", 12, 11, "RATION CRATE", "cargo"),
  P("crate-3", "crate", 17, 11, "CARGO CRATE", "cargo"),

  // Corridor & exterior Airlock manifold
  P("airlock-panel", "console", 25, 9, "AIRLOCK CONTROL", "corridor"),
  P("pipe-1", "pipe", 14, 1, "CONDUIT RUN", "corridor", true, false),
  P("pipe-2", "pipe", 15, 18, "CONDUIT RUN", "corridor", true, false),
  P("pipe-3", "pipe", 1, 8, "CONDUIT RUN", "corridor", true, false),
  P("pipe-4", "pipe", 1, 12, "CONDUIT RUN", "corridor", true, false),
];

export const CONDUIT_COORDS = [
  { id: "C1", x: 1, y: 4, hp: 58 },
  { id: "C2", x: 1, y: 18, hp: 44 },
  { id: "C3", x: 28, y: 18, hp: 71 },
  { id: "C4", x: 17, y: 9, hp: 52 },
];

export const AIRLOCK_TILES: Vec[] = [
  { x: 27, y: 9 },
  { x: 28, y: 9 },
  { x: 27, y: 10 },
  { x: 28, y: 10 },
  { x: 27, y: 11 },
  { x: 28, y: 11 },
];

export const CREW_SPAWNS: Vec[] = [
  { x: 23.5, y: 16.5 },
  { x: 24.5, y: 16.5 },
  { x: 26.5, y: 16.5 },
  { x: 23.5, y: 17.5 },
  { x: 26.5, y: 17.5 },
  { x: 22.5, y: 16.5 },
  { x: 24.5, y: 18.5 },
  { x: 26.5, y: 18.5 },
  { x: 21.5, y: 16.5 },
  { x: 24.5, y: 15.5 },
  { x: 26.5, y: 15.5 },
  { x: 23.5, y: 18.5 },
];

export const THREAT_SPAWN: Vec = { x: 13.5, y: 10.5 };

// Maintenance crawlspace vents: walkable shortcuts through bulkheads that block sightlines.
export const VENTS: Vec[] = [
  { x: 9, y: 1 },   // Bridge <-> North corridor
  { x: 2, y: 6 },   // Bridge <-> North corridor (south wall)
  { x: 20, y: 1 },  // Medbay <-> North corridor
  { x: 23, y: 6 },  // Medbay <-> North corridor (south wall)
  { x: 12, y: 8 },  // Cargo <-> North corridor
  { x: 2, y: 14 },  // Engineering <-> South corridor
  { x: 23, y: 14 }, // Quarters <-> South corridor
  { x: 9, y: 16 },  // Engineering <-> South corridor (east wall)
  { x: 20, y: 15 }, // Quarters <-> South corridor (west wall)
];

export function isVentTile(map: ShipMap, x: number, y: number): boolean {
  return tileAt(map, x, y) === "v";
}

export function onVentTile(pos: Vec): boolean {
  return tileAt(SHIP_MAP, Math.floor(pos.x), Math.floor(pos.y)) === "v";
}

const ROOM_ANCHORS: Record<RoomId, Vec> = {
  bridge: { x: 4.5, y: 4.5 },
  medbay: { x: 24.5, y: 4.5 },
  engineering: { x: 4.5, y: 17.5 },
  quarters: { x: 24.5, y: 16.5 },
  cargo: { x: 13.5, y: 10.5 },
  airlock: { x: 27.5, y: 10.5 },
  corridor: { x: 14.5, y: 7.5 },
};

// Static ambient light fixtures used by the offscreen lighting pass
export const SHIP_LIGHTS: { x: number; y: number; r: number; color: string; pulse?: boolean }[] = [
  { x: 4.5, y: 2.2, r: 4.2, color: "rgba(110,194,214,0.34)" },
  { x: 24.5, y: 3.2, r: 4.4, color: "rgba(165,228,210,0.36)" },
  { x: 5.8, y: 16.2, r: 4.6, color: "rgba(245,168,78,0.42)", pulse: true },
  { x: 24.5, y: 16.5, r: 3.6, color: "rgba(183,166,214,0.24)" },
  { x: 13.5, y: 10.5, r: 3.8, color: "rgba(214,180,115,0.22)" },
  { x: 27.5, y: 10.5, r: 3.0, color: "rgba(224,90,74,0.42)", pulse: true },
  { x: 14.5, y: 3.5, r: 3.2, color: "rgba(126,214,200,0.18)" },
  { x: 14.5, y: 16.5, r: 3.2, color: "rgba(126,214,200,0.18)" },
];

// Fast O(1) lookup tables
const PROP_BY_KEY = new Map<string, Prop>(PROPS.map((p) => [`${p.x},${p.y}`, p]));
const DOOR_BY_KEY = new Map<string, Door>(DOORS.map((d) => [`${d.x},${d.y}`, d]));
const SOLID_PROP_KEYS = new Set(PROPS.filter((p) => p.solid).map((p) => `${p.x},${p.y}`));
const TALL_PROP_KEYS = new Set(PROPS.filter((p) => p.tall).map((p) => `${p.x},${p.y}`));
const AIRLOCK_KEYS = new Set(AIRLOCK_TILES.map((t) => `${t.x},${t.y}`));

export function tileAt(map: ShipMap, x: number, y: number): string {
  if (x < 0 || y < 0 || x >= map.w || y >= map.h) return "#";
  return map.rows[y][x];
}

export function isWallTile(map: ShipMap, x: number, y: number): boolean {
  return tileAt(map, x, y) === "#";
}

export function isDoorTile(map: ShipMap, x: number, y: number): boolean {
  return tileAt(map, x, y) === "+";
}

export function isInAirlock(pos: Vec): boolean {
  return AIRLOCK_KEYS.has(`${Math.floor(pos.x)},${Math.floor(pos.y)}`);
}

export function roomAt(x: number, y: number): RoomId {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  for (const r of ROOMS) {
    if (ix >= r.x0 && ix <= r.x1 && iy >= r.y0 && iy <= r.y1) return r.id;
  }
  return "corridor";
}

export function roomInfo(id: RoomId): Room | undefined {
  return ROOMS.find((r) => r.id === id);
}

export function roomName(id: RoomId): string {
  return ROOMS.find((r) => r.id === id)?.name ?? "CORRIDOR";
}

export function roomAnchor(id: RoomId): Vec {
  const a = ROOM_ANCHORS[id];
  return a ? { x: a.x, y: a.y } : { x: 14.5, y: 7.5 };
}

export function propAt(x: number, y: number): Prop | undefined {
  return PROP_BY_KEY.get(`${x},${y}`);
}

export function doorAt(x: number, y: number): Door | undefined {
  return DOOR_BY_KEY.get(`${x},${y}`);
}

/** Runtime door lookup on the per-game door list. */
export function runtimeDoorAt(doors: readonly Door[], x: number, y: number): Door | undefined {
  for (const d of doors) if (d.x === x && d.y === y) return d;
  return undefined;
}

/** DS `doorPassable`: aperture is far enough open, or the hatch is breached. */
export function doorPassable(d: Door): boolean {
  return d.openT > 0.58 || d.hp <= 0;
}

/** DS `doorOccupied`: an actor body is standing in the threshold. */
export function doorOccupied(g: Game, d: Door, radius = 0.35): boolean {
  const cx = d.x + 0.5;
  const cy = d.y + 0.5;
  return g.entities.some(
    (e) => !e.ejected && !e.dead && Math.hypot(e.pos.x - cx, e.pos.y - cy) < radius
  );
}

export function barricadeKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function barricadeStage(b?: Barricade): "NONE" | "SPLINTERED" | "INTACT" {
  if (!b || b.hp <= 0) return "NONE";
  if (b.hp <= BARRICADE_SPLINTER_HP) return "SPLINTERED";
  return "INTACT";
}

/** Tile occupancy test: hull, solid props, active barricades, and sealed airlock hatch. */
export function isBlocked(
  map: ShipMap,
  barricades: Record<string, Barricade>,
  x: number,
  y: number,
  airlockSealed = false,
  doors?: readonly Door[]
): boolean {
  if (isWallTile(map, x, y)) return true;
  if (SOLID_PROP_KEYS.has(`${x},${y}`)) return true;
  if (airlockSealed && x === AIRLOCK_DOOR.x && y === AIRLOCK_DOOR.y) return true;
  if (doors) {
    const d = runtimeDoorAt(doors, x, y);
    if (d && !doorPassable(d)) return true;
  }
  const b = barricades[barricadeKey(x, y)];
  return !!(b && b.hp > 0);
}

/** Radius-aware circle-vs-tile collision so entities never clip into bulkheads. */
export function isCircleBlocked(
  map: ShipMap,
  barricades: Record<string, Barricade>,
  wx: number,
  wy: number,
  radius = ENTITY_RADIUS,
  airlockSealed = false,
  doors?: readonly Door[]
): boolean {
  const minX = Math.floor(wx - radius);
  const maxX = Math.floor(wx + radius);
  const minY = Math.floor(wy - radius);
  const maxY = Math.floor(wy + radius);
  for (let ty = minY; ty <= maxY; ty++) {
    for (let tx = minX; tx <= maxX; tx++) {
      if (!isBlocked(map, barricades, tx, ty, airlockSealed, doors)) continue;
      const cx = Math.max(tx, Math.min(wx, tx + 1));
      const cy = Math.max(ty, Math.min(wy, ty + 1));
      const dx = wx - cx;
      const dy = wy - cy;
      if (dx * dx + dy * dy < radius * radius) return true;
    }
  }
  return false;
}

/** Sightline check: walls, tall props, and INTACT barricades (>30 HP) block LOS. */
export function isBlockedForSight(
  map: ShipMap,
  x: number,
  y: number,
  barricades?: Record<string, Barricade>,
  airlockSealed = false,
  doors?: readonly Door[]
): boolean {  if (isWallTile(map, x, y)) return true;
  if (tileAt(map, x, y) === "v") return true; // vent grates block sightlines
  if (TALL_PROP_KEYS.has(`${x},${y}`)) return true;
  if (airlockSealed && x === AIRLOCK_DOOR.x && y === AIRLOCK_DOOR.y) return false; // viewport glass
  if (doors) {
    const d = runtimeDoorAt(doors, x, y);
    if (d && !doorPassable(d)) return true; // closed hatch seals the sightline
  }
  if (barricades) {
    const b = barricades[barricadeKey(x, y)];
    if (b && b.hp > BARRICADE_SPLINTER_HP) return true;
  }
  return false;
}

export function lineOfSight(
  map: ShipMap,
  a: Vec,
  b: Vec,
  barricades?: Record<string, Barricade>,
  doors?: readonly Door[]
): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const steps = Math.max(2, Math.ceil(d * 6));
  const ax = Math.floor(a.x);
  const ay = Math.floor(a.y);
  const bx = Math.floor(b.x);
  const by = Math.floor(b.y);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = Math.floor(a.x + dx * t);
    const y = Math.floor(a.y + dy * t);
    if ((x === ax && y === ay) || (x === bx && y === by)) continue;
    if (isBlockedForSight(map, x, y, barricades, false, doors)) return false;
  }
  return true;
}

export function castRay(
  map: ShipMap,
  origin: Vec,
  angle: number,
  maxDist: number,
  barricades?: Record<string, Barricade>,
  step = 0.14,
  doors?: readonly Door[]
): number {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  for (let d = step; d <= maxDist; d += step) {
    const x = Math.floor(origin.x + cos * d);
    const y = Math.floor(origin.y + sin * d);
    if (isBlockedForSight(map, x, y, barricades, false, doors)) {
      // One binary refinement step for crisp wall-hugging shadow edges
      const mid = d - step * 0.5;
      if (isBlockedForSight(map, Math.floor(origin.x + cos * mid), Math.floor(origin.y + sin * mid), barricades, false, doors)) {
        return Math.max(0, d - step * 0.75);
      }
      return Math.max(0, d - step * 0.25);
    }
  }
  return maxDist;
}

const DIRS: Vec[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

const EMPTY_BARRICADES: Record<string, Barricade> = {};

/** Fast BFS path over walkable tiles (O(1) head-pointer queue). */
export function findPath(
  map: ShipMap,
  barricades: Record<string, Barricade>,
  from: Vec,
  to: Vec,
  canBreach = false,
  airlockSealed = false
): Vec[] {
  const primary = findPathInternal(map, barricades, from, to, airlockSealed);
  if (primary.length > 0 || !canBreach) return primary;
  return findPathInternal(map, EMPTY_BARRICADES, from, to, airlockSealed);
}

function findPathInternal(
  map: ShipMap,
  barricades: Record<string, Barricade>,
  from: Vec,
  to: Vec,
  airlockSealed: boolean
): Vec[] {
  const sx = Math.floor(from.x);
  const sy = Math.floor(from.y);
  let tx = Math.floor(to.x);
  let ty = Math.floor(to.y);
  if (sx === tx && sy === ty) return [];
  if (isBlocked(map, barricades, tx, ty, airlockSealed)) {
    let best: Vec | null = null;
    let bestD = Infinity;
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const nx = tx + ox;
        const ny = ty + oy;
        if (isBlocked(map, barricades, nx, ny, airlockSealed)) continue;
        const d = Math.hypot(nx - tx, ny - ty) + Math.hypot(nx - sx, ny - sy) * 0.01;
        if (d < bestD) {
          bestD = d;
          best = { x: nx, y: ny };
        }
      }
    }
    if (!best) return [];
    tx = best.x;
    ty = best.y;
    if (sx === tx && sy === ty) return [];
  }

  const total = map.w * map.h;
  const key = (x: number, y: number) => y * map.w + x;
  const prev = new Int32Array(total).fill(-1);
  const seen = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  const startK = key(sx, sy);
  const goalK = key(tx, ty);
  queue[tail++] = startK;
  seen[startK] = 1;
  let found = false;

  while (head < tail) {
    const cur = queue[head++];
    if (cur === goalK) {
      found = true;
      break;
    }
    const cx = cur % map.w;
    const cy = (cur / map.w) | 0;
    for (const d of DIRS) {
      const nx = cx + d.x;
      const ny = cy + d.y;
      if (nx < 0 || ny < 0 || nx >= map.w || ny >= map.h) continue;
      const k = key(nx, ny);
      if (seen[k]) continue;
      if (isBlocked(map, barricades, nx, ny, airlockSealed)) continue;
      seen[k] = 1;
      prev[k] = cur;
      queue[tail++] = k;
    }
  }

  if (!found) return [];
  const path: Vec[] = [];
  let cur = goalK;
  let guard = 0;
  while (cur !== startK && guard++ < total) {
    const cx = cur % map.w;
    const cy = (cur / map.w) | 0;
    path.push({ x: cx + 0.5, y: cy + 0.5 });
    cur = prev[cur];
    if (cur < 0) break;
  }
  return path.reverse();
}

/** Full 9-rule validator documented in [[05_Ship_Map_&_Tooling]]. */
export function validateShipDetailed(): ValidationRuleResult[] {
  const results: ValidationRuleResult[] = [];

  // R1. Grid Geometry & Outer Perimeter
  const badRows = MAP_ROWS.filter((r) => r.length !== MAP_W).length;
  let perimeterSealed = true;
  for (let x = 0; x < MAP_W; x++) {
    if (tileAt(SHIP_MAP, x, 0) !== "#" || tileAt(SHIP_MAP, x, MAP_H - 1) !== "#")
      perimeterSealed = false;
  }
  for (let y = 0; y < MAP_H; y++) {
    if (tileAt(SHIP_MAP, 0, y) !== "#" || tileAt(SHIP_MAP, MAP_W - 1, y) !== "#")
      perimeterSealed = false;
  }
  const geoOk = MAP_H === 20 && MAP_W === 30 && badRows === 0 && perimeterSealed;
  results.push({
    id: "R1_GEOMETRY",
    name: "Hull Grid & Perimeter",
    ok: geoOk,
    detail: geoOk ? `${MAP_W}×${MAP_H} sealed outer bulkhead` : `Dimension or perimeter fault`,
  });

  // R2. Walkable Connectivity (accounting for solid props)
  const start = { x: Math.floor(CREW_SPAWNS[0].x), y: Math.floor(CREW_SPAWNS[0].y) };
  const seen = new Set<string>();
  const stack: Vec[] = [start];
  while (stack.length) {
    const c = stack.pop()!;
    const k = `${c.x},${c.y}`;
    if (seen.has(k)) continue;
    if (isBlocked(SHIP_MAP, EMPTY_BARRICADES, c.x, c.y)) continue;
    seen.add(k);
    for (const d of DIRS) stack.push({ x: c.x + d.x, y: c.y + d.y });
  }
  let totalUnblocked = 0;
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (!isBlocked(SHIP_MAP, EMPTY_BARRICADES, x, y)) totalUnblocked++;
    }
  }
  const connOk = seen.size === totalUnblocked && totalUnblocked > 0;
  results.push({
    id: "R2_CONNECTIVITY",
    name: "Single Walkable Component",
    ok: connOk,
    detail: `${seen.size}/${totalUnblocked} unblocked deck tiles connected`,
  });

  // R3. Compartment Anchors
  const badAnchors = ROOMS.filter((r) => {
    const a = roomAnchor(r.id);
    return isBlocked(SHIP_MAP, EMPTY_BARRICADES, Math.floor(a.x), Math.floor(a.y));
  }).map((r) => r.name);
  results.push({
    id: "R3_ANCHORS",
    name: "Compartment Anchors",
    ok: badAnchors.length === 0,
    detail:
      badAnchors.length === 0
        ? `${ROOMS.length}/${ROOMS.length} room anchors clear`
        : `Blocked: ${badAnchors.join(", ")}`,
  });

  // R4. Hatch Adjacency & Registry Parity
  const badDoors: string[] = [];
  let mapDoorCount = 0;
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (isDoorTile(SHIP_MAP, x, y)) mapDoorCount++;
    }
  }
  if (mapDoorCount !== DOORS.length) {
    badDoors.push(`ASCII has ${mapDoorCount} '+' vs ${DOORS.length} registered`);
  }
  for (const d of DOORS) {
    if (!isDoorTile(SHIP_MAP, d.x, d.y)) {
      badDoors.push(`${d.id} (not +)`);
      continue;
    }
    const openAdj = DIRS.filter(
      (dir) => !isBlocked(SHIP_MAP, EMPTY_BARRICADES, d.x + dir.x, d.y + dir.y)
    ).length;
    if (openAdj < 2) badDoors.push(`${d.id} (blocked threshold)`);
  }
  results.push({
    id: "R4_HATCHES",
    name: "Hatch Parity & Clearance",
    ok: badDoors.length === 0,
    detail:
      badDoors.length === 0
        ? `${DOORS.length}/${DOORS.length} hatches registered & unobstructed`
        : badDoors.join(", "),
  });

  // R5. Prop Placement & Duplicate Check
  const badProps: string[] = [];
  const seenProp = new Set<string>();
  for (const p of PROPS) {
    const k = `${p.x},${p.y}`;
    if (isWallTile(SHIP_MAP, p.x, p.y) || isDoorTile(SHIP_MAP, p.x, p.y)) {
      badProps.push(`${p.id} (on wall/hatch)`);
    }
    if (seenProp.has(k)) badProps.push(`${p.id} (overlap ${k})`);
    seenProp.add(k);
  }
  results.push({
    id: "R5_PROPS",
    name: "Prop Placement & Overlap",
    ok: badProps.length === 0,
    detail:
      badProps.length === 0
        ? `${PROPS.length}/${PROPS.length} fixtures uniquely placed`
        : badProps.join(", "),
  });

  // R6. Airlock Hermetic Gate
  const airlockDoors = DOORS.filter((d) =>
    DIRS.some((dir) => AIRLOCK_KEYS.has(`${d.x + dir.x},${d.y + dir.y}`))
  );
  const airlockReachable = AIRLOCK_TILES.some((t) => seen.has(`${t.x},${t.y}`));
  const airlockOk = airlockReachable && airlockDoors.length === 1;
  results.push({
    id: "R6_AIRLOCK",
    name: "Airlock Containment Gate",
    ok: airlockOk,
    detail: airlockOk
      ? `Hermetic · gated solely by ${airlockDoors[0].id}`
      : `Reachable=${airlockReachable}, hatches=${airlockDoors.length}`,
  });

  // R7. Interactive Node & Loot Reachability
  const unreachableProps = PROPS.filter((p) => {
    if (seen.has(`${p.x},${p.y}`)) return false;
    return !DIRS.some((d) => seen.has(`${p.x + d.x},${p.y + d.y}`));
  }).map((p) => p.id);
  results.push({
    id: "R7_REACHABILITY",
    name: "Loot & System Node Access",
    ok: unreachableProps.length === 0,
    detail:
      unreachableProps.length === 0
        ? "All lockers, conduits, reactor & surgical nodes reachable"
        : `Unreachable: ${unreachableProps.join(", ")}`,
  });

  // R8. True Compartment Enclosure (every room exits ONLY through '+' hatches)
  const leakyRooms: string[] = [];
  for (const r of ROOMS) {
    let leaks = 0;
    for (let y = r.y0; y <= r.y1; y++) {
      for (let x = r.x0; x <= r.x1; x++) {
        for (const d of DIRS) {
          const nx = x + d.x;
          const ny = y + d.y;
          if (nx >= r.x0 && nx <= r.x1 && ny >= r.y0 && ny <= r.y1) continue;
          const ch = tileAt(SHIP_MAP, nx, ny);
          if (ch !== "#" && ch !== "+" && ch !== "v") leaks++;
        }
      }
    }
    if (leaks > 0) leakyRooms.push(`${r.name}(${leaks})`);
  }
  results.push({
    id: "R8_ENCLOSURE",
    name: "Bulkhead Room Enclosure",
    ok: leakyRooms.length === 0,
    detail:
      leakyRooms.length === 0
        ? `All ${ROOMS.length} compartments sealed by bulkheads & hatches`
        : `Unsealed: ${leakyRooms.join(", ")}`,
  });

  // R9. Spawn Clearance
  const badSpawns: string[] = [];
  CREW_SPAWNS.forEach((s, i) => {
    if (isCircleBlocked(SHIP_MAP, EMPTY_BARRICADES, s.x, s.y)) badSpawns.push(`crew[${i}]`);
  });
  if (isCircleBlocked(SHIP_MAP, EMPTY_BARRICADES, THREAT_SPAWN.x, THREAT_SPAWN.y)) {
    badSpawns.push("threat");
  }
  results.push({
    id: "R9_SPAWNS",
    name: "Spawn Clearance",
    ok: badSpawns.length === 0,
    detail:
      badSpawns.length === 0
        ? `${CREW_SPAWNS.length} crew + 1 threat spawns unobstructed`        : `Blocked: ${badSpawns.join(", ")}`,
  });

  // R10. Vent Topology (crawlspace shortcuts: >=2 open sides, no vent chains)
  const ventTiles: Vec[] = [];
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (tileAt(SHIP_MAP, x, y) === "v") ventTiles.push({ x, y });
    }
  }
  const badVents: string[] = [];
  for (const v of ventTiles) {
    const open = DIRS.filter(
      (d) => !isBlocked(SHIP_MAP, EMPTY_BARRICADES, v.x + d.x, v.y + d.y)
    ).length;
    const chained = DIRS.some((d) => tileAt(SHIP_MAP, v.x + d.x, v.y + d.y) === "v");
    if (open < 2 || chained) badVents.push(`(${v.x},${v.y})`);
  }
  results.push({
    id: "R10_VENTS",
    name: "Vent Topology",
    ok: ventTiles.length >= 6 && badVents.length === 0,
    detail:
      badVents.length === 0
        ? `${ventTiles.length} crawlspace vents link compartments to corridors`
        : `Bad vents: ${badVents.join(", ")}`,
  });

  return results;
}

export function validateShip(): string[] {
  return validateShipDetailed()
    .filter((r) => !r.ok)
    .map((r) => `${r.name}: ${r.detail}`);
}

export function exportBlueprintJson(): string {
  return JSON.stringify(
    {
      vessel: "PALE_HORSE_MK2",
      width: MAP_W,
      height: MAP_H,
      rows: MAP_ROWS,
      rooms: ROOMS,
      doors: DOORS,
      vents: VENTS,
      props: PROPS,
      spawns: { crew: CREW_SPAWNS, threat: THREAT_SPAWN },
    },
    null,
    2
  );
}

/** Validates an imported/candidate JSON hull blueprint before modular assembly (M3 tooling). */
export function validateBlueprintJson(raw: string): { ok: boolean; errors: string[]; summary: string } {
  let data: Record<string, unknown>;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, errors: ["Root value must be a JSON object."], summary: "INVALID JSON" };
    }
    data = parsed as Record<string, unknown>;
  } catch (err) {
    return {
      ok: false,
      errors: [`Parse error: ${err instanceof Error ? err.message : "malformed JSON"}`],
      summary: "PARSE ERROR",
    };
  }
  const errors: string[] = [];
  const rows = Array.isArray(data.rows) ? data.rows.filter((r): r is string => typeof r === "string") : [];
  const w = typeof data.width === "number" ? data.width : 0;
  const h = typeof data.height === "number" ? data.height : 0;
  if (w < 8 || h < 8 || w > 64 || h > 64) errors.push("Dimensions width/height must be between 8 and 64.");
  if (rows.length !== h) errors.push(`Expected ${h} rows, got ${rows.length}.`);
  const badWidth = rows.findIndex((r) => r.length !== w);
  if (badWidth >= 0) errors.push(`Row ${badWidth} length is ${rows[badWidth].length}, expected ${w}.`);
  if (rows.length === h && badWidth < 0 && w >= 8 && h >= 8) {
    let sealed = true;
    for (let x = 0; x < w; x++) {
      if (rows[0][x] !== "#" || rows[h - 1][x] !== "#") sealed = false;
    }
    for (let y = 0; y < h; y++) {
      if (rows[y][0] !== "#" || rows[y][w - 1] !== "#") sealed = false;
    }
    if (!sealed) errors.push("Outer perimeter must be sealed with '#' bulkheads.");
    let hatchCount = 0;
    let firstOpen: Vec | null = null;
    let openTotal = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const ch = rows[y][x];
        if (ch !== "#") {
          openTotal++;
          if (!firstOpen) firstOpen = { x, y };
        }
        if (ch === "+") hatchCount++;
      }
    }
    if (firstOpen) {
      const seen = new Set<number>();
      const stack = [firstOpen];
      while (stack.length) {
        const c = stack.pop()!;
        if (c.x < 0 || c.y < 0 || c.x >= w || c.y >= h) continue;
        const k = c.y * w + c.x;
        if (seen.has(k) || rows[c.y][c.x] === "#") continue;
        seen.add(k);
        for (const d of DIRS) stack.push({ x: c.x + d.x, y: c.y + d.y });
      }
      if (seen.size !== openTotal) {
        errors.push(`Disconnected hull: ${seen.size}/${openTotal} open tiles reachable.`);
      }
    } else {
      errors.push("Blueprint has no walkable tiles.");
    }
    const doors = Array.isArray(data.doors) ? data.doors : [];
    if (doors.length !== hatchCount) {
      errors.push(`Hatch mismatch: ${hatchCount} '+' tiles vs ${doors.length} door entries.`);
    }
  }
  const rooms = Array.isArray(data.rooms) ? data.rooms : [];
  const props = Array.isArray(data.props) ? data.props : [];
  if (rooms.length === 0) errors.push("At least one room entry is required.");
  const vessel = typeof data.vessel === "string" && data.vessel.trim() ? data.vessel.trim() : "UNNAMED";
  return {
    ok: errors.length === 0,
    errors,
    summary:
      errors.length === 0
        ? `${vessel} · ${w}×${h} · ${rooms.length} rooms · ${props.length} props`
        : `${errors.length} error(s) found`,
  };
}
