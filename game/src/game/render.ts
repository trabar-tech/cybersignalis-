// ─── HOLLOW VESSEL · isometric 2.5D renderer & lighting pass ─────────────────
// Implements [[01_Engine_&_Camera]]: zoomable iso projection, PZ wall cutaway,
// offscreen fog-of-war lighting (raycast cone + peripheral halo + fixture pools),
// articulated crew/Replika silhouettes, true-pose memory ghosts, speech barks,
// and SIGNALIS converging reticle.

import {
  TILE_H,
  TILE_W,
  WALL_H,
  createIsoCamera,
  renderFirstPersonVisor,
  screenToWorld,
  worldDirToIso,
  worldToScreen,
} from "./camera";
import { EJECT_CYCLE, LAUNCH_TIME, PERIPHERAL_RANGE } from "./catalog";
import { accuracyOf, canSee, getPlayer, viewFov, viewRange } from "./sim";
import {
  AIRLOCK_DOOR,
  AIRLOCK_TILES,
  PROPS,
  ROOMS,
  SHIP_LIGHTS,
  barricadeStage,
  castRay,
  roomAt,
} from "./ship";
import { drawEntityModel } from "./models";
import type { Decal, Door, Game, MemoryEntry, Prop, Vec } from "./types";

export { worldToScreen, screenToWorld };

export interface ViewState {
  w: number;
  h: number;
  camX: number;
  camY: number;
  zoom: number;
}

export function computeCamera(g: Game, w: number, h: number): ViewState {
  const p = getPlayer(g);
  const cam = createIsoCamera(p ? p.pos : { x: 15, y: 10 }, w, h, g.zoom);
  return { w, h, camX: cam.camX, camY: cam.camY, zoom: g.zoom };
}

const ROOM_TINT: Record<string, string> = {
  bridge: "#1a2c33",
  medbay: "#1b2e29",
  engineering: "#2b241c",
  quarters: "#242030",
  cargo: "#29241e",
  airlock: "#2e1a1a",
  corridor: "#151e22",
};

const SHADE_CACHE = new Map<string, string>();
function shade(hex: string, amt: number): string {
  const k = `${hex}:${amt}`;
  const hit = SHADE_CACHE.get(k);
  if (hit) return hit;
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 0xff) + amt));
  const b = Math.max(0, Math.min(255, (n & 0xff) + amt));
  const out = `rgb(${r},${g},${b})`;
  SHADE_CACHE.set(k, out);
  return out;
}

function diamond(ctx: CanvasRenderingContext2D, sx: number, sy: number, w = TILE_W, h = TILE_H) {
  ctx.beginPath();
  ctx.moveTo(sx, sy - h / 2);
  ctx.lineTo(sx + w / 2, sy);
  ctx.lineTo(sx, sy + h / 2);
  ctx.lineTo(sx - w / 2, sy);
  ctx.closePath();
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

// Reusable ray buffers (zero hot-path allocations)
const CONE_RAYS = 68;
const PERIPH_RAYS = 32;
const CONE_PTS: Vec[] = Array.from({ length: CONE_RAYS + 2 }, () => ({ x: 0, y: 0 }));
const PERIPH_PTS: Vec[] = Array.from({ length: PERIPH_RAYS + 1 }, () => ({ x: 0, y: 0 }));

// Cached half-res offscreen lighting canvas for crisp, soft fog-of-war
let lightCanvas: HTMLCanvasElement | null = null;
let lightCtx: CanvasRenderingContext2D | null = null;

function ensureLightCanvas(w: number, h: number) {
  const lw = Math.max(1, Math.floor(w * 0.5));
  const lh = Math.max(1, Math.floor(h * 0.5));
  if (!lightCanvas) {
    lightCanvas = document.createElement("canvas");
    lightCtx = lightCanvas.getContext("2d");
  }
  if (lightCanvas.width !== lw || lightCanvas.height !== lh) {
    lightCanvas.width = lw;
    lightCanvas.height = lh;
  }
  return { canvas: lightCanvas, ctx: lightCtx, scale: 0.5 };
}

export function renderGame(
  ctx: CanvasRenderingContext2D,
  g: Game,
  view: ViewState,
  hoverId: string | null
) {
  const { w, h, camX, camY, zoom } = view;
  const p = getPlayer(g);

  if (g.cameraMode === "fp" && p) {
    renderFirstPersonVisor(ctx, g, p, w, h);
    return;
  }

  const shake = g.cameraShake;
  const ox = shake > 0 ? (Math.random() - 0.5) * shake * 14 : 0;
  const oy = shake > 0 ? (Math.random() - 0.5) * shake * 14 : 0;
  const lowIntegrity = g.ship.integrity < 50;
  const emergencyFlicker = lowIntegrity ? 0.04 + Math.max(0, Math.sin(g.time * 5.2)) * 0.065 : 0;

  // Screen-space projection helper (includes zoom + camera + shake)
  const S = (x: number, y: number) => {
    const s = worldToScreen(x, y, zoom);
    return { x: s.sx + camX + ox, y: s.sy + camY + oy };
  };

  ctx.save();
  ctx.clearRect(0, 0, w, h);
  const bg = ctx.createRadialGradient(w / 2, h / 2, 60, w / 2, h / 2, Math.max(w, h) * 0.8);
  bg.addColorStop(0, lowIntegrity ? "#120c0e" : "#091013");
  bg.addColorStop(1, "#030608");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Enter zoomed world transform (unit = unzoomed iso pixel)
  ctx.save();
  ctx.translate(camX + ox, camY + oy);
  ctx.scale(zoom, zoom);

  const W = (x: number, y: number) => {
    const s = worldToScreen(x, y, 1);
    return { x: s.sx, y: s.sy };
  };
  const invLeft = (-camX - 120) / zoom;
  const invRight = (w - camX + 120) / zoom;
  const invTop = (-camY - 140) / zoom;
  const invBottom = (h - camY + 120) / zoom;
  const inView = (x: number, y: number) =>
    x >= invLeft && x <= invRight && y >= invTop && y <= invBottom;

  // ── 1. floor diamonds ──
  for (let y = 0; y < g.map.h; y++) {
    for (let x = 0; x < g.map.w; x++) {
      const ch = g.map.rows[y][x];
      if (ch === "#") continue;
      const c = W(x + 0.5, y + 0.5);
      if (!inView(c.x, c.y)) continue;
      const room = roomAt(x, y);
      const base = ROOM_TINT[room] ?? "#151e22";
      diamond(ctx, c.x, c.y);
      ctx.fillStyle = (x + y) % 2 === 0 ? base : shade(base, 5);
      ctx.fill();
      if (emergencyFlicker > 0) {
        ctx.fillStyle = `rgba(195,58,44,${emergencyFlicker})`;
        ctx.fill();
      }
      ctx.strokeStyle = "rgba(150,200,205,0.06)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Subtle corridor spine guide line along y=7, y=10, y=13
      if (room === "corridor" && (y === 7 || y === 13 || (y === 10 && x >= 19 && x <= 25))) {
        ctx.strokeStyle =
          y === 10 && x >= 19 ? "rgba(224,106,90,0.18)" : "rgba(126,214,200,0.10)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(c.x - TILE_W * 0.25, c.y - TILE_H * 0.25);
        ctx.lineTo(c.x + TILE_W * 0.25, c.y + TILE_H * 0.25);
        ctx.stroke();
      }      if (ch === "v") {
        diamond(ctx, c.x, c.y, TILE_W - 14, TILE_H - 8);
        ctx.fillStyle = "#0d1517";
        ctx.fill();
        ctx.strokeStyle = "rgba(126,214,200,0.42)";
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.strokeStyle = "rgba(126,214,200,0.24)";
        ctx.beginPath();
        ctx.moveTo(c.x - 12, c.y - 3);
        ctx.lineTo(c.x + 12, c.y + 3);
        ctx.moveTo(c.x - 12, c.y + 3);
        ctx.lineTo(c.x + 12, c.y - 3);
        ctx.stroke();
      }
      if (ch === "+") {
        diamond(ctx, c.x, c.y);
        ctx.fillStyle =
          x === AIRLOCK_DOOR.x && y === AIRLOCK_DOOR.y
            ? "rgba(224,106,90,0.22)"
            : "rgba(214,164,74,0.16)";
        ctx.fill();
        ctx.strokeStyle =
          x === AIRLOCK_DOOR.x && y === AIRLOCK_DOOR.y
            ? "rgba(224,106,90,0.68)"
            : "rgba(214,164,74,0.52)";
        ctx.stroke();
      }
      if (room === "airlock") {
        diamond(ctx, c.x, c.y);
        ctx.fillStyle =
          g.ejectT > 0
            ? `rgba(220,65,48,${0.18 + Math.sin(g.time * 12) * 0.1})`
            : "rgba(180,60,50,0.12)";
        ctx.fill();
      }
    }
  }

  // ── 2. diegetic stenciled room labels on deck ──
  ctx.save();
  ctx.textAlign = "center";
  ctx.font = '600 10px "IBM Plex Mono", monospace';
  for (const r of ROOMS) {
    const c = W((r.x0 + r.x1 + 1) / 2, (r.y0 + r.y1 + 1) / 2);
    if (!inView(c.x, c.y)) continue;
    ctx.fillStyle = r.accent;
    ctx.globalAlpha = 0.22;
    ctx.fillText(`${r.code} // ${r.name}`, c.x, c.y + 4);
  }
  ctx.restore();

  // ── 3. static grime + airlock chevrons + dynamic forensic decals ──
  for (let i = 0; i < 24; i++) {
    const seed = i * 97.13;
    const x = 1.5 + ((seed * 7.3) % 27);
    const y = 1.5 + ((seed * 3.7) % 17);
    if (g.map.rows[Math.floor(y)]?.[Math.floor(x)] === "#") continue;
    const c = W(x, y);
    if (!inView(c.x, c.y)) continue;
    const r = 6 + ((i * 13) % 15);
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, r, r * 0.45, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.fill();
  }
  for (const t of AIRLOCK_TILES) {
    const c = W(t.x + 0.5, t.y + 0.5);
    diamond(ctx, c.x, c.y, TILE_W - 10, TILE_H - 5);
    ctx.strokeStyle = g.ejectT > 0 ? "rgba(255,105,72,0.72)" : "rgba(214,120,74,0.26)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  for (const dec of g.decals) {
    const c = W(dec.pos.x, dec.pos.y);
    if (inView(c.x, c.y)) drawDecal(ctx, dec, c);
  }

  // ── 4. compute player vision cone & peripheral halo ──
  let hasCone = false;
  if (p && !p.dead && !p.unconscious) {
    hasCone = true;
    CONE_PTS[0].x = p.pos.x;
    CONE_PTS[0].y = p.pos.y;
    const half = viewFov(p) / 2;
    const range = viewRange(p);
    for (let i = 0; i <= CONE_RAYS; i++) {
      const a = p.facing - half + (i / CONE_RAYS) * half * 2;
      const d = castRay(g.map, p.pos, a, range, g.barricades, 0.14, g.doors);
      CONE_PTS[i + 1].x = p.pos.x + Math.cos(a) * d;
      CONE_PTS[i + 1].y = p.pos.y + Math.sin(a) * d;
    }
    for (let i = 0; i <= PERIPH_RAYS; i++) {
      const a = (i / PERIPH_RAYS) * Math.PI * 2;
      const d = castRay(g.map, p.pos, a, PERIPHERAL_RANGE, g.barricades, 0.16, g.doors);
      PERIPH_PTS[i].x = p.pos.x + Math.cos(a) * d;
      PERIPH_PTS[i].y = p.pos.y + Math.sin(a) * d;
    }

    // Subtle additive cone tint on the deck
    ctx.beginPath();
    for (let i = 0; i < CONE_RAYS + 2; i++) {
      const c = W(CONE_PTS[i].x, CONE_PTS[i].y);
      if (i === 0) ctx.moveTo(c.x, c.y);
      else ctx.lineTo(c.x, c.y);
    }
    ctx.closePath();
    const origin = W(p.pos.x, p.pos.y);
    const grad = ctx.createRadialGradient(
      origin.x,
      origin.y,
      8,
      origin.x,
      origin.y,
      range * TILE_W * 0.6
    );
    const warm = p.faction === "threat";
    grad.addColorStop(0, warm ? "rgba(200,72,62,0.22)" : "rgba(126,214,200,0.18)");
    grad.addColorStop(0.55, warm ? "rgba(150,50,45,0.09)" : "rgba(100,180,175,0.07)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = warm ? "rgba(210,92,80,0.2)" : "rgba(126,214,200,0.16)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // ── 5. ambient colored fixture glow on floor ──
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const lt of SHIP_LIGHTS) {
    const c = W(lt.x, lt.y);
    if (!inView(c.x, c.y)) continue;
    const rad = lt.r * TILE_W * 0.48;
    const pulse = lt.pulse ? 0.72 + Math.sin(g.time * 2.8 + lt.x) * 0.28 : 1;
    ctx.globalAlpha = 0.28 * pulse;
    const gr = ctx.createRadialGradient(c.x, c.y, 4, c.x, c.y, rad);
    gr.addColorStop(0, lt.color);
    gr.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, rad, rad * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // ── 6. drag tethers (under entities; skipped when carried in arms) ──
  for (const e of g.entities) {
    if (!e.draggedBy || e.ejected || e.carried) continue;
    const dr = g.entities.find((x) => x.id === e.draggedBy);
    if (!dr || dr.faction === "threat") continue;
    if (p && !canSee(g, p, e, true) && dr.id !== p.id) continue;
    const a = W(dr.pos.x, dr.pos.y);
    const b = W(e.pos.x, e.pos.y);
    ctx.save();
    ctx.strokeStyle = "rgba(214,164,74,0.55)";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y - 10);
    ctx.lineTo(b.x, b.y - 4);
    ctx.stroke();
    ctx.restore();
  }

  // ── 7. depth-sorted bulkheads (with PZ cutaway), doors, barricades, props & entities ──
  type Item = { d: number; draw: () => void };
  const items: Item[] = [];
  const pIso = p ? W(p.pos.x, p.pos.y) : null;

  for (let y = 0; y < g.map.h; y++) {
    for (let x = 0; x < g.map.w; x++) {
      if (g.map.rows[y][x] !== "#") continue;
      const c = W(x + 0.5, y + 0.5);
      if (!inView(c.x, c.y)) continue;
      const isHullEdge = x === 0 || y === 0 || x === g.map.w - 1 || y === g.map.h - 1;
      // PZ-style wall cutaway when a bulkhead stands directly in front of the player
      let cutaway = false;
      if (p && pIso && x + y > p.pos.x + p.pos.y - 0.1) {
        const dx = Math.abs(c.x - pIso.x);
        const dy = c.y - pIso.y;
        if (dx < TILE_W * 1.15 && dy > -6 && dy < WALL_H + TILE_H * 0.95) {
          cutaway = true;
        }
      }
      const wh = cutaway ? WALL_H * 0.34 : WALL_H;
      items.push({
        d: x + y + 0.2,
        draw: () => {
          ctx.save();
          if (cutaway) ctx.globalAlpha = 0.48;
          const topY = c.y - wh;
          // Top cap
          ctx.beginPath();
          ctx.moveTo(c.x, topY - TILE_H / 2);
          ctx.lineTo(c.x + TILE_W / 2, topY);
          ctx.lineTo(c.x, topY + TILE_H / 2);
          ctx.lineTo(c.x - TILE_W / 2, topY);
          ctx.closePath();
          ctx.fillStyle = isHullEdge ? "#202a2e" : "#2a363b";
          ctx.fill();
          ctx.strokeStyle = "rgba(150,195,200,0.16)";
          ctx.lineWidth = 1;
          ctx.stroke();

          // Left face
          ctx.beginPath();
          ctx.moveTo(c.x - TILE_W / 2, topY);
          ctx.lineTo(c.x, topY + TILE_H / 2);
          ctx.lineTo(c.x, c.y + TILE_H / 2);
          ctx.lineTo(c.x - TILE_W / 2, c.y);
          ctx.closePath();
          ctx.fillStyle = "#161f23";
          ctx.fill();

          // Right face
          ctx.beginPath();
          ctx.moveTo(c.x + TILE_W / 2, topY);
          ctx.lineTo(c.x, topY + TILE_H / 2);
          ctx.lineTo(c.x, c.y + TILE_H / 2);
          ctx.lineTo(c.x + TILE_W / 2, c.y);
          ctx.closePath();
          ctx.fillStyle = "#0f1619";
          ctx.fill();

          // Brutalist accent stripe & vertical rib on full-height walls
          if (!cutaway) {
            ctx.strokeStyle = "rgba(126,214,200,0.08)";
            ctx.beginPath();
            ctx.moveTo(c.x - TILE_W / 2, topY + 9);
            ctx.lineTo(c.x, topY + TILE_H / 2 + 9);
            ctx.lineTo(c.x + TILE_W / 2, topY + 9);
            ctx.stroke();
            if ((x + y) % 2 === 0) {
              ctx.strokeStyle = "rgba(0,0,0,0.32)";
              ctx.beginPath();
              ctx.moveTo(c.x - TILE_W / 4, topY + TILE_H / 4);
              ctx.lineTo(c.x - TILE_W / 4, c.y + TILE_H / 4);
              ctx.moveTo(c.x + TILE_W / 4, topY + TILE_H / 4);
              ctx.lineTo(c.x + TILE_W / 4, c.y + TILE_H / 4);
              ctx.stroke();
            }
          }
          ctx.restore();
        },
      });
    }
  }

  // Hatch frames & sealed airlock door
  for (const d of g.doors) {
    const c = W(d.x + 0.5, d.y + 0.5);
    if (!inView(c.x, c.y)) continue;
    items.push({
      d: d.x + d.y + 0.25,
      draw: () => drawDoorFrame(ctx, d, c.x, c.y, g),
    });
  }

  // Barricades
  for (const [k, b] of Object.entries(g.barricades)) {
    if (b.hp <= 0) continue;
    const [bx, by] = k.split(",").map(Number);
    const c = W(bx + 0.5, by + 0.5);
    if (!inView(c.x, c.y)) continue;
    const splintered = barricadeStage(b) === "SPLINTERED";
    items.push({
      d: bx + by + 0.45,
      draw: () => {
        ctx.save();
        ctx.translate(c.x, c.y - 10);
        const planks = splintered ? 2 : 3;
        for (let i = 0; i < planks; i++) {
          ctx.save();
          ctx.rotate(splintered ? (i === 0 ? 0.2 : -0.26) : (i - 1) * 0.08);
          ctx.fillStyle = splintered ? "#5e4124" : i % 2 ? "#6f5532" : "#85683c";
          ctx.fillRect(-24, -13 + i * 9, 48, 6.5);
          ctx.fillStyle = "rgba(0,0,0,0.32)";
          ctx.fillRect(-24, -8 + i * 9, 48, 2);
          ctx.fillStyle = "#b89c68";
          ctx.fillRect(-21, -11 + i * 9, 2, 2);
          ctx.fillRect(19, -11 + i * 9, 2, 2);
          ctx.restore();
        }
        const ratio = b.hp / b.max;
        ctx.fillStyle = "rgba(0,0,0,0.7)";
        ctx.fillRect(-22, -24, 44, 3);
        ctx.fillStyle = splintered ? "#e06a54" : "#d6a44a";
        ctx.fillRect(-22, -24, 44 * ratio, 3);
        ctx.restore();
      },
    });
  }

  // Props
  for (const pr of PROPS) {
    const c = W(pr.x + 0.5, pr.y + 0.5);
    if (!inView(c.x, c.y)) continue;
    items.push({ d: pr.x + pr.y + 0.35, draw: () => drawProp(ctx, pr, c.x, c.y, g) });
  }

  // Entities (including visible corpses!)
  for (const e of g.entities) {
    if (e.ejected) continue;
    const c = W(e.pos.x, e.pos.y);
    if (!inView(c.x, c.y)) continue;
    const visible = p ? e.id === p.id || canSee(g, p, e, true) : true;
    if (!visible) continue;
    items.push({
      d: e.pos.x + e.pos.y + (e.dead || e.downed || e.prone || e.downT > 0 ? 0.38 : 0.6),
      draw: () => drawEntityModel(ctx, e, c.x, c.y, g, e.id === hoverId),
    });
  }

  items.sort((a, b) => a.d - b.d);
  for (const it of items) it.draw();

  // Exit zoomed world transform before compositing screen-space fog-of-war
  ctx.restore();

  // ── 8. offscreen lighting / darkness shroud ──
  if (typeof document !== "undefined" && p && !p.dead) {
    const { canvas: lc, ctx: lctx, scale: ls } = ensureLightCanvas(w, h);
    if (lctx) {
      lctx.save();
      lctx.setTransform(1, 0, 0, 1, 0, 0);
      lctx.clearRect(0, 0, lc.width, lc.height);
      lctx.fillStyle = g.config.darkness ? "rgba(2, 5, 8, 0.72)" : "rgba(2, 5, 8, 0.18)";
      lctx.fillRect(0, 0, lc.width, lc.height);

      lctx.globalCompositeOperation = "destination-out";

      // Soft ambient fixture pools so ship architecture stays eerily readable
      for (const lt of SHIP_LIGHTS) {
        const c = S(lt.x, lt.y);
        const rad = lt.r * TILE_W * 0.48 * zoom * ls;
        const pulse = lt.pulse ? 0.8 + Math.sin(g.time * 2.8 + lt.x) * 0.2 : 1;
        const gr = lctx.createRadialGradient(c.x * ls, c.y * ls, 2, c.x * ls, c.y * ls, rad);
        gr.addColorStop(0, `rgba(0,0,0,${0.32 * pulse})`);
        gr.addColorStop(1, "rgba(0,0,0,0)");
        lctx.fillStyle = gr;
        lctx.beginPath();
        lctx.arc(c.x * ls, c.y * ls, rad, 0, Math.PI * 2);
        lctx.fill();
      }

      if (hasCone) {
        const origin = S(p.pos.x, p.pos.y);
        // Raycasted 360° peripheral awareness halo (obeys walls!)
        lctx.beginPath();
        for (let i = 0; i <= PERIPH_RAYS; i++) {
          const c = S(PERIPH_PTS[i].x, PERIPH_PTS[i].y);
          if (i === 0) lctx.moveTo(c.x * ls, c.y * ls);
          else lctx.lineTo(c.x * ls, c.y * ls);
        }
        lctx.closePath();
        const pRad = PERIPHERAL_RANGE * TILE_W * 0.65 * zoom * ls;
        const pGrad = lctx.createRadialGradient(
          origin.x * ls,
          origin.y * ls,
          4,
          origin.x * ls,
          origin.y * ls,
          pRad
        );
        pGrad.addColorStop(0, "rgba(0,0,0,0.96)");
        pGrad.addColorStop(0.7, "rgba(0,0,0,0.72)");
        pGrad.addColorStop(1, "rgba(0,0,0,0)");
        lctx.fillStyle = pGrad;
        lctx.fill();

        // Raycasted primary vision cone
        lctx.beginPath();
        for (let i = 0; i < CONE_RAYS + 2; i++) {
          const c = S(CONE_PTS[i].x, CONE_PTS[i].y);
          if (i === 0) lctx.moveTo(c.x * ls, c.y * ls);
          else lctx.lineTo(c.x * ls, c.y * ls);
        }
        lctx.closePath();
        const cRad = viewRange(p) * TILE_W * 0.66 * zoom * ls;
        const cGrad = lctx.createRadialGradient(
          origin.x * ls,
          origin.y * ls,
          6,
          origin.x * ls,
          origin.y * ls,
          cRad
        );
        cGrad.addColorStop(0, "rgba(0,0,0,1)");
        cGrad.addColorStop(0.72, "rgba(0,0,0,0.92)");
        cGrad.addColorStop(1, "rgba(0,0,0,0.18)");
        lctx.fillStyle = cGrad;
        lctx.fill();

        // Slight vertical lift around player head so sprite is always crisp
        const hGrad = lctx.createRadialGradient(
          origin.x * ls,
          (origin.y - 18 * zoom) * ls,
          2,
          origin.x * ls,
          (origin.y - 18 * zoom) * ls,
          44 * zoom * ls
        );
        hGrad.addColorStop(0, "rgba(0,0,0,0.95)");
        hGrad.addColorStop(1, "rgba(0,0,0,0)");
        lctx.fillStyle = hGrad;
        lctx.beginPath();
        lctx.arc(origin.x * ls, (origin.y - 18 * zoom) * ls, 44 * zoom * ls, 0, Math.PI * 2);
        lctx.fill();
      }
      lctx.restore();
      ctx.drawImage(lc, 0, 0, w, h);
    }
  }

  // ── 9. screen-space telemetry overlays (above fog-of-war) ──
  // Last-seen memory ghosts (true silhouettes!)
  if (p) {
    for (const [id, mem] of Object.entries(p.memory)) {
      const target = g.entities.find((e) => e.id === id);
      if (!target || target.ejected) continue;
      if (canSee(g, p, target, true)) continue;
      if (mem.confidence <= 0.08) continue;
      const c = S(mem.pos.x, mem.pos.y);
      drawGhost(ctx, mem, c.x, c.y, zoom, g.time);
    }

    // Cyberpsychosis phantom echoes
    for (const ph of g.phantoms) {
      const c = S(ph.pos.x, ph.pos.y);
      const fade = Math.sin((ph.t / ph.life) * Math.PI);
      const jitter = Math.sin(g.time * 24 + ph.id) * 3;
      ctx.save();
      ctx.translate(c.x + jitter, c.y);
      ctx.scale(zoom, zoom);
      ctx.globalAlpha = fade * 0.45;
      ctx.strokeStyle = "#b98ad6";
      ctx.lineWidth = 1.4;
      ctx.setLineDash([2, 3]);
      roundedRect(ctx, -10, -34, 20, 30, 5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -41, 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '8px "IBM Plex Mono", monospace';
      ctx.fillStyle = "#c9a6e0";
      ctx.textAlign = "center";
      ctx.fillText("SYNC ECHO", 0, -52);
      ctx.restore();
    }
  }

  // Acoustic sound-wave ripples (visible through walls)
  for (const sw of g.soundWaves) {
    const prog = sw.t / sw.dur;
    const rWorld = sw.maxR * prog;
    const c = S(sw.pos.x, sw.pos.y);
    const rx = rWorld * TILE_W * 0.45 * zoom;
    const ry = rWorld * TILE_H * 0.45 * zoom;
    ctx.save();
    ctx.globalAlpha = (1 - prog) * 0.75;
    ctx.strokeStyle = sw.color;
    ctx.lineWidth = sw.maxR >= 8 ? 2 : 1.2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, Math.max(4, rx), Math.max(2, ry), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    if (sw.maxR >= 6.5 && prog < 0.7) {
      ctx.font = '8px "IBM Plex Mono", monospace';
      ctx.fillStyle = sw.color;
      ctx.textAlign = "center";
      ctx.fillText(`[${sw.label}]`, c.x, c.y - ry - 4);
    }
    ctx.restore();
  }

  // Ballistic tracers
  for (const t of g.tracers) {
    const a = S(t.a.x, t.a.y);
    const b = S(t.b.x, t.b.y);
    ctx.save();
    ctx.globalAlpha = Math.max(0, t.t / t.maxT);
    ctx.strokeStyle = t.color;
    ctx.lineWidth = 2;
    ctx.shadowColor = t.color;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y - 16 * zoom);
    ctx.lineTo(b.x, b.y - 14 * zoom);
    ctx.stroke();
    ctx.restore();
  }

  // Particles
  for (const pt of g.particles) {
    const c = S(pt.pos.x, pt.pos.y);
    ctx.globalAlpha = Math.max(0, 1 - pt.t / pt.life);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(c.x, c.y - 6 * zoom, pt.size * zoom, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Diegetic speech barks above visible/nearby speakers
  for (const bk of g.barks) {
    const speaker = g.entities.find((e) => e.id === bk.entityId);
    if (!speaker || speaker.ejected) continue;
    if (p && speaker.id !== p.id && !canSee(g, p, speaker, false)) {
      if (Math.hypot(speaker.pos.x - p.pos.x, speaker.pos.y - p.pos.y) > 8) continue;
    }
    const c = S(speaker.pos.x, speaker.pos.y);
    const fade = bk.t < 0.2 ? bk.t / 0.2 : Math.min(1, (bk.life - bk.t) / 0.5);
    const yOff = (speaker.faction === "threat" ? 78 : 66) * zoom;
    ctx.save();
    ctx.globalAlpha = Math.max(0, fade * 0.92);
    ctx.font = '9px "IBM Plex Mono", monospace';
    const tw = ctx.measureText(bk.text).width + 12;
    ctx.fillStyle = "rgba(6,11,13,0.88)";
    ctx.strokeStyle =
      bk.tone === "alert" || bk.tone === "threat"
        ? "rgba(224,106,90,0.65)"
        : bk.tone === "plea"
          ? "rgba(214,164,74,0.65)"
          : bk.tone === "confused"
            ? "rgba(185,138,214,0.65)"
            : "rgba(126,214,200,0.45)";
    ctx.lineWidth = 1;
    ctx.fillRect(c.x - tw / 2, c.y - yOff - 14, tw, 16);
    ctx.strokeRect(c.x - tw / 2, c.y - yOff - 14, tw, 16);
    ctx.fillStyle = "#e2ddd0";
    ctx.textAlign = "center";
    ctx.fillText(bk.text, c.x, c.y - yOff - 3);
    ctx.restore();
  }

  // Floating combat text
  for (const f of g.floats) {
    const c = S(f.pos.x, f.pos.y);
    ctx.globalAlpha = Math.max(0, Math.min(1, f.t));
    ctx.font = 'bold 11px "IBM Plex Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(0,0,0,0.78)";
    ctx.fillText(f.text, c.x + 1, c.y - 38 * zoom + 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, c.x, c.y - 38 * zoom);
  }
  ctx.globalAlpha = 1;

  // Hover bracket for props, doors & forensic decals
  if (g.hoverTarget && g.hoverTarget.kind !== "entity") {
    let hx = 0;
    let hy = 0;
    let label = "";
    if (g.hoverTarget.kind === "prop") {
      const pr = PROPS.find((x) => x.id === g.hoverTarget?.id);
      if (pr) {
        const c = S(pr.x + 0.5, pr.y + 0.5);
        hx = c.x;
        hy = c.y - 14 * zoom;
        label = pr.label;
      }
    } else if (g.hoverTarget.kind === "door") {
      const d = g.doors.find((x) => x.id === g.hoverTarget?.id);
      if (d) {
        const c = S(d.x + 0.5, d.y + 0.5);
        hx = c.x;
        hy = c.y - 10 * zoom;
        label = d.label;
      }
    } else if (g.hoverTarget.kind === "decal") {
      const dec = g.decals.find((x) => x.id === g.hoverTarget?.id);
      if (dec) {
        const c = S(dec.pos.x, dec.pos.y);
        hx = c.x;
        hy = c.y;
        label = "FORENSIC TRACE";
      }
    }
    if (label) {
      const sz = 18 * zoom;
      ctx.save();
      ctx.strokeStyle = "rgba(214,164,74,0.8)";
      ctx.lineWidth = 1.2;
      ctx.strokeRect(hx - sz, hy - sz, sz * 2, sz * 2);
      ctx.font = '8.5px "IBM Plex Mono", monospace';
      ctx.fillStyle = "#e8c98a";
      ctx.textAlign = "center";
      ctx.fillText(`[F] ${label}`, hx, hy - sz - 5);
      ctx.restore();
    }
  }

  // SIGNALIS converging focus reticle + aim wander
  if (p && !p.dead && !p.downed && !p.unconscious) {
    const rawAim = S(g.aimPoint.x, g.aimPoint.y);
    const effAim = S(g.effectiveAim.x, g.effectiveAim.y);
    const isGun = p.weapon === "pistol";
    const focus = isGun ? p.focus : 0;
    const moving = g.input.up || g.input.down || g.input.left || g.input.right;
    const acc = isGun ? accuracyOf(g, p, moving) : 0;
    const spread = isGun ? 32 - focus * 24 : 16;

    if (Math.hypot(effAim.x - rawAim.x, effAim.y - rawAim.y) > 3) {
      ctx.fillStyle = "rgba(255,255,255,0.24)";
      ctx.fillRect(rawAim.x - 1.5, rawAim.y - 11.5, 3, 3);
    }

    ctx.save();
    ctx.translate(effAim.x, effAim.y - 10);
    const col = isGun
      ? p.ammo <= 0
        ? "rgba(192,90,74,0.8)"
        : focus > 0.8
          ? "rgba(126,214,200,0.96)"
          : "rgba(255,214,150,0.9)"
      : "rgba(205,120,110,0.78)";
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.5;

    const br = 6;
    ctx.beginPath();
    ctx.moveTo(-spread, -spread + br);
    ctx.lineTo(-spread, -spread);
    ctx.lineTo(-spread + br, -spread);
    ctx.moveTo(spread - br, -spread);
    ctx.lineTo(spread, -spread);
    ctx.lineTo(spread, -spread + br);
    ctx.moveTo(spread, spread - br);
    ctx.lineTo(spread, spread);
    ctx.lineTo(spread - br, spread);
    ctx.moveTo(-spread + br, spread);
    ctx.lineTo(-spread, spread);
    ctx.lineTo(-spread, spread - br);
    ctx.stroke();

    if (isGun && focus > 0.6) {
      ctx.save();
      ctx.rotate(Math.PI / 4);
      const dSize = 5 + (1 - focus) * 10;
      ctx.strokeRect(-dSize / 2, -dSize / 2, dSize, dSize);
      ctx.restore();
    }

    ctx.fillStyle = col;
    ctx.fillRect(-1.5, -1.5, 3, 3);

    if (isGun) {
      ctx.font = '9px "IBM Plex Mono", monospace';
      ctx.fillStyle = col;
      ctx.textAlign = "center";
      ctx.fillText(
        p.ammo <= 0
          ? "EMPTY · [X] SWAP"
          : `LOCK ${Math.round(focus * 100)}% · HIT ${Math.round(acc * 100)}%`,
        0,
        spread + 15
      );
    }
    ctx.restore();

    const from = S(p.pos.x, p.pos.y);
    ctx.save();
    ctx.setLineDash([2, 6]);
    ctx.strokeStyle = isGun ? "rgba(255,214,150,0.18)" : "rgba(205,120,110,0.14)";
    ctx.beginPath();
    ctx.moveTo(from.x, from.y - 14 * zoom);
    ctx.lineTo(effAim.x, effAim.y - 10);
    ctx.stroke();
    ctx.restore();
  }

  // Airlock cycle ring
  if (g.ejectT > 0) {
    const c = S(27.5, 10.5);
    ctx.save();
    ctx.strokeStyle = "rgba(255,115,85,0.92)";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(
      c.x,
      c.y,
      30 * zoom,
      -Math.PI / 2,
      -Math.PI / 2 + (1 - g.ejectT / EJECT_CYCLE) * Math.PI * 2
    );
    ctx.stroke();
    ctx.font = 'bold 10px "IBM Plex Mono", monospace';
    ctx.fillStyle = "#ff9a80";
    ctx.textAlign = "center";    ctx.fillText(
      g.airlockSealHp < 60
        ? `VENTING ${g.ejectT.toFixed(1)}s · SEAL ${Math.round((g.airlockSealHp / 60) * 100)}%`
        : `VENTING ${g.ejectT.toFixed(1)}s`,
      c.x,
      c.y - 36 * zoom
    );
    ctx.restore();
  }

  // Bridge shuttle launch ring
  if (g.ship.shuttleReady && g.ship.launchT > 0.05) {
    const c = S(4.5, 3.5);
    ctx.save();
    ctx.strokeStyle = "rgba(126,214,200,0.9)";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(
      c.x,
      c.y,
      34 * zoom,
      -Math.PI / 2,
      -Math.PI / 2 + Math.min(1, g.ship.launchT / LAUNCH_TIME) * Math.PI * 2
    );
    ctx.stroke();
    ctx.font = 'bold 10px "IBM Plex Mono", monospace';
    ctx.fillStyle = "#8fd6c0";
    ctx.textAlign = "center";
    ctx.fillText(
      `LAUNCH ${(LAUNCH_TIME - g.ship.launchT).toFixed(1)}s`,
      c.x,
      c.y - 40 * zoom
    );
    ctx.restore();
  }

  ctx.restore();
}

function drawDoorFrame(ctx: CanvasRenderingContext2D, d: Door, x: number, y: number, g: Game) {
  const sealed = g.airlockSealed && d.id === "D-AIRLOCK";
  const isAirlock = d.id === "D-AIRLOCK";
  ctx.save();
  ctx.translate(x, y);
  // Twin bulkhead jamb posts
  const col = sealed ? "#e06a5a" : isAirlock ? "#b85a4a" : "#4b5d62";
  ctx.fillStyle = col;
  if (d.orientation === "h") {
    ctx.fillRect(-TILE_W * 0.34, -22, 4, 22);
    ctx.fillRect(TILE_W * 0.34 - 4, -22, 4, 22);
  } else {
    ctx.fillRect(-16, -24, 4, 22);
    ctx.fillRect(12, -20, 4, 22);
  }
  // Status LED
  ctx.fillStyle = sealed ? "#ff5a45" : isAirlock ? "#e08a7a" : "#7ed6c8";
  ctx.fillRect(-2, -24, 4, 2);

  // Mag-sealed sliding slab with reinforced viewport
  if (sealed) {
    ctx.fillStyle = "rgba(95,32,28,0.88)";
    ctx.fillRect(-15, -24, 30, 24);
    ctx.strokeStyle = "#ff7a6a";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-15, -24, 30, 24);
    ctx.fillStyle = "rgba(255,140,110,0.28)";
    ctx.fillRect(-8, -18, 16, 7);
  }
  ctx.restore();
}

function drawGhost(
  ctx: CanvasRenderingContext2D,
  mem: MemoryEntry,
  x: number,
  y: number,
  zoom: number,
  now: number
) {
  const isThreat = mem.faction === "threat";
  const scale = isThreat ? 1.34 : 1;
  const stroke = isThreat ? "#d46252" : "#8fb6b0";
  const fill = isThreat ? "rgba(155,52,44,0.20)" : "rgba(110,155,148,0.16)";
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(zoom, zoom);
  ctx.globalAlpha = Math.min(0.62, mem.confidence * 0.68);
  ctx.strokeStyle = stroke;
  ctx.fillStyle = fill;
  ctx.lineWidth = 1.3;
  ctx.setLineDash([3, 3]);

  if (mem.downed || mem.dead) {
    ctx.beginPath();
    ctx.ellipse(0, -4, 17 * scale, 7 * scale, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    const bh = 26 * scale;
    roundedRect(ctx, -8.5 * scale, -bh, 17 * scale, bh - 4, 4);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -bh - 5 * scale, 6 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Last-known facing tick
    const dir = worldDirToIso(mem.facing);
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(dir.x * 9, -bh * 0.6 + dir.y * 9);
    ctx.lineTo(dir.x * 18, -bh * 0.6 + dir.y * 18);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Confidence bar + age
  const top = mem.downed || mem.dead ? -18 : -(isThreat ? 52 : 42);
  ctx.fillStyle = "rgba(0,0,0,0.6)";
  ctx.fillRect(-16, top + 3, 32, 2.5);
  ctx.fillStyle = stroke;
  ctx.fillRect(-16, top + 3, 32 * mem.confidence, 2.5);
  ctx.font = '8px "IBM Plex Mono", monospace';
  ctx.textAlign = "center";
  const tag = mem.dead ? "CORPSE" : mem.action === "noise" ? "HEARD" : "LAST SEEN";
  ctx.fillText(`${tag} ${Math.max(0, Math.round(now - mem.t))}s`, 0, top);
  ctx.restore();
}

function drawDecal(ctx: CanvasRenderingContext2D, dec: Decal, c: { x: number; y: number }) {
  ctx.save();
  ctx.translate(c.x, c.y);
  if (dec.kind === "blood_pool") {
    ctx.fillStyle = "rgba(108, 20, 18, 0.58)";
    ctx.beginPath();
    ctx.ellipse(0, 0, 16, 8, dec.angle, 0, Math.PI * 2);
    ctx.fill();
  } else if (dec.kind === "blood_drop") {
    ctx.fillStyle = "rgba(132, 26, 22, 0.54)";
    ctx.beginPath();
    ctx.ellipse(0, 0, 6, 3.2, dec.angle, 0, Math.PI * 2);
    ctx.fill();
  } else if (dec.kind === "drag_streak") {
    ctx.strokeStyle = "rgba(115, 26, 22, 0.44)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-8, -3);
    ctx.lineTo(8, 3);
    ctx.moveTo(-6, 2);
    ctx.lineTo(10, 7);
    ctx.stroke();
  } else if (dec.kind === "splinter") {
    ctx.strokeStyle = "rgba(168, 128, 68, 0.58)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-9, -4);
    ctx.lineTo(7, 3);
    ctx.moveTo(-4, 5);
    ctx.lineTo(9, -3);
    ctx.stroke();
  } else if (dec.kind === "scorch") {
    ctx.fillStyle = "rgba(12, 12, 12, 0.6)";
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.5, 2.4, dec.angle, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawProp(ctx: CanvasRenderingContext2D, pr: Prop, x: number, y: number, g: Game) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "rgba(0,0,0,0.36)";
  ctx.beginPath();
  ctx.ellipse(0, 2, 20, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  const box = (w: number, h: number, top: string, left: string, right: string) => {
    ctx.fillStyle = left;
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h);
    ctx.lineTo(0, -h + w / 4);
    ctx.lineTo(0, w / 4);
    ctx.lineTo(-w / 2, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = right;
    ctx.beginPath();
    ctx.moveTo(w / 2, -h);
    ctx.lineTo(0, -h + w / 4);
    ctx.lineTo(0, w / 4);
    ctx.lineTo(w / 2, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = top;
    ctx.beginPath();
    ctx.moveTo(0, -h - w / 4);
    ctx.lineTo(w / 2, -h);
    ctx.lineTo(0, -h + w / 4);
    ctx.lineTo(-w / 2, -h);
    ctx.closePath();
    ctx.fill();
  };

  const glint = (gy: number, col = "#e8c98a") => {
    const a = 0.45 + Math.sin(g.time * 3 + pr.x) * 0.3;
    ctx.fillStyle = col;
    ctx.globalAlpha = a;
    ctx.fillRect(-1.5, gy, 3, 3);
    ctx.globalAlpha = 1;
  };

  switch (pr.kind) {
    case "console":
      box(30, 21, "#33474c", "#1b2629", "#141d20");
      ctx.fillStyle =
        pr.id === "airlock-panel"
          ? g.ejectT > 0
            ? "rgba(255,95,70,0.9)"
            : "rgba(224,120,90,0.65)"
          : "rgba(126,214,200,0.58)";
      ctx.fillRect(-10, -23, 20, 6);
      ctx.fillStyle = "rgba(255,255,255,0.25)";
      ctx.fillRect(-8, -21, 8, 1.5);
      break;
    case "crate":
      box(30, 22, g.looted[pr.id] ? "#322a1e" : "#4d402a", "#2e2618", "#221b11");
      ctx.strokeStyle = "rgba(200,170,110,0.28)";
      ctx.beginPath();
      ctx.moveTo(-12, -18);
      ctx.lineTo(0, -12);
      ctx.lineTo(12, -18);
      ctx.stroke();
      if (!g.looted[pr.id]) glint(-28);
      break;
    case "locker":
      box(26, 34, g.looted[pr.id] ? "#293336" : "#3a484c", "#1d2528", "#161d20");
      ctx.fillStyle = g.looted[pr.id] ? "rgba(120,140,140,0.2)" : "rgba(200,170,110,0.55)";
      ctx.fillRect(-3, -30, 6, 2);
      if (!g.looted[pr.id]) glint(-40, "#7ed6c8");
      break;
    case "weaponlocker":
      box(26, 34, "#4c362c", "#2c1e18", "#201612");
      ctx.fillStyle = g.looted[pr.id] ? "rgba(120,80,70,0.25)" : "rgba(224,96,74,0.75)";
      ctx.fillRect(-9, -28, 18, 3);
      if (!g.looted[pr.id]) glint(-40, "#e08a7a");
      break;
    case "bed":
    case "bunk":
      box(34, 12, "#3a4a48", "#222d2c", "#1b2423");
      ctx.fillStyle = pr.kind === "bed" ? "rgba(216,224,220,0.3)" : "rgba(175,185,195,0.18)";
      ctx.fillRect(-13, -14, 26, 6);
      if (pr.kind === "bed") {
        ctx.fillStyle = "rgba(192,90,74,0.7)";
        ctx.fillRect(-2, -13, 4, 1.5);
        ctx.fillRect(-0.75, -14.2, 1.5, 4);
      }
      break;
    case "table":
      box(30, 16, pr.id === "surgery" ? "#465c5e" : "#3c4548", "#232a2c", "#1c2224");
      if (pr.id === "surgery") {
        ctx.fillStyle = "rgba(143,214,192,0.45)";
        ctx.fillRect(-10, -18, 20, 4);
      }
      break;
    case "chair":
      box(20, 20, "#2f3a3d", "#1b2325", "#151c1e");
      break;
    case "reactor": {
      box(30, 30, "#3a3a34", "#222220", "#1a1a18");
      const pulse = 0.42 + Math.sin(g.time * 2.5 + pr.x) * 0.22;
      const grad = ctx.createRadialGradient(0, -26, 2, 0, -26, 30);
      grad.addColorStop(0, `rgba(255,175,82,${pulse})`);
      grad.addColorStop(1, "rgba(255,120,40,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, -26, 30, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "scrubber":
      box(28, 28, "#3b4a42", "#202a25", "#19211d");
      ctx.fillStyle =
        g.ship.scrubber.hp > 65 ? "rgba(126,214,180,0.65)" : "rgba(224,95,74,0.8)";
      ctx.fillRect(-8, -26, 16, 4);
      break;
    case "conduit": {
      box(22, 24, "#3a3a30", "#22221c", "#1a1a16");
      const node = g.ship.conduits.find((c) => c.x === pr.x && c.y === pr.y);
      const degraded = node && node.hp < 75;
      ctx.fillStyle = degraded ? "rgba(230,120,68,0.85)" : "rgba(126,214,180,0.6)";
      ctx.fillRect(-6, -22, 12, 3);
      if (degraded && Math.sin(g.time * 14 + pr.x * 3) > 0.72) {
        ctx.fillStyle = "#ffe09a";
        ctx.fillRect(-2, -26, 4, 4);
      }
      break;
    }
    case "morgue":
      box(30, 26, "#39464a", "#1e2629", "#171e21");
      ctx.fillStyle =
        g.morgueStorage.length > 0 ? "rgba(185,138,214,0.58)" : "rgba(180,200,200,0.18)";
      ctx.fillRect(-12, -24, 24, 3);
      ctx.fillRect(-12, -18, 24, 3);
      if (g.morgueStorage.length > 0) glint(-33, "#c9a6e0");
      break;
    case "autoclave":
      box(26, 26, "#3d4a4a", "#212a2a", "#1a2121");
      ctx.fillStyle = g.ship.autoclaveCharged
        ? "rgba(126,214,200,0.62)"
        : "rgba(140,110,80,0.35)";
      ctx.fillRect(-6, -24, 12, 3);
      break;
    case "fuelcell":
      box(22, 26, "#4a4030", "#2a2418", "#211c13");
      ctx.fillStyle = "rgba(230,175,85,0.5)";
      ctx.fillRect(-4, -22, 8, 10);
      break;
    case "relay": {
      const hp = g.ship.comms.hp;
      box(20, 28, "#2f3b40", "#1e272a", "#161d20");
      ctx.strokeStyle = "#71838a";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -26);
      ctx.lineTo(0, -56);
      ctx.moveTo(-8, -46);
      ctx.lineTo(8, -46);
      ctx.moveTo(-5, -38);
      ctx.lineTo(5, -38);
      ctx.stroke();
      const lamp =
        hp > 60
          ? "rgba(126,214,200,0.95)"
          : hp > 20
            ? "rgba(232,164,74,0.95)"
            : "rgba(224,95,74,0.95)";
      ctx.globalAlpha = hp > 60 ? 1 : Math.sin(g.time * 9 + pr.x * 2) > 0.2 ? 1 : 0.25;
      ctx.fillStyle = lamp;
      ctx.beginPath();
      ctx.arc(0, -58, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = lamp;
      ctx.fillRect(-5, -22, 10, 3);
      break;
    }
    case "pipe":
      box(34, 14, "#333f42", "#1d2628", "#171f21");
      break;
    default:
      box(24, 18, "#333d40", "#1c2426", "#161d1f");
  }
  ctx.restore();
}
