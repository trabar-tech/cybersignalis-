import { useEffect, useRef } from "react";
import { flushSfxQueue, initAudio, setTension } from "@/game/audio";
import {
  canSee,
  doAttack,
  doEject,
  doGesture,
  doGrab,  doCarry,
  doDoorAction,
  doInteract,
  doQuickSwap,
  doStowWeapon,
  doTackle,
  doToggleProne,
  doToggleWalk,
doQuickChat,
  doRestrain,
  doSwapWeapon,
  doThrow,
  doThrowLure,
  getPlayer,
  getThreat,
  pickExamineTarget,
  setChoke,
  setSpeed,
  setZoom,
  stepGame,
  toggleCameraMode,
  togglePause,  useBandage,
  useNeuro,
  useStim,
} from "@/game/engine";
import { computeCamera, renderGame, screenToWorld } from "@/game/render";
import type { ExamineTarget, Game } from "@/game/types";

interface Props {
  game: Game;
  modalOpen: boolean;
  onTick: () => void;
  onExamine: (target: ExamineTarget | null) => void;
  onEscape: () => void;
  onToggleMute: () => void;
  onToggleHud: () => void;
}

const MOVE_KEYS: Record<string, "up" | "down" | "left" | "right"> = {
  w: "up",
  arrowup: "up",
  s: "down",
  arrowdown: "down",
  a: "left",
  arrowleft: "left",
  d: "right",
  arrowright: "right",
};

function clearInputs(game: Game) {
  game.input.up = false;
  game.input.down = false;
  game.input.left = false;
  game.input.right = false;
  game.input.sprint = false;
  game.input.aim = false;
  game.input.choke = false;
}

export function GameCanvas({
  game,
  modalOpen,
  onTick,
  onExamine,
  onEscape,
  onToggleMute,
  onToggleHud,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const camRef = useRef({ x: 0, y: 0, init: false });
  const hoverIdRef = useRef<string | null>(null);
  const lastMouseXRef = useRef<number | null>(null);

  const modalRef = useRef(modalOpen);
  const tickRef = useRef(onTick);
  const examineRef = useRef(onExamine);
  const escapeRef = useRef(onEscape);
  const muteRef = useRef(onToggleMute);
  const hudRef = useRef(onToggleHud);
  modalRef.current = modalOpen;
  tickRef.current = onTick;
  examineRef.current = onExamine;
  escapeRef.current = onEscape;
  muteRef.current = onToggleMute;
  hudRef.current = onToggleHud;

  // Release held keys whenever an overlay opens
  useEffect(() => {
    if (modalOpen) clearInputs(game);
  }, [game, modalOpen]);

  // ── render & fixed-step simulation loop ──
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let tensionAcc = 0;
    let disposed = false;

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth || 800;
      const h = canvas.clientHeight || 600;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const loop = (t: number) => {
      if (disposed) return;
      const dt = Math.min(0.1, Math.max(0, (t - last) / 1000));
      last = t;
      stepGame(game, dt);

      const pl = getPlayer(game);
      flushSfxQueue(game.sfxQueue, pl?.pos);

      const w = canvas.clientWidth || 800;
      const h = canvas.clientHeight || 600;
      const target = computeCamera(game, w, h);
      const cam = camRef.current;
      if (!cam.init) {
        cam.x = target.camX;
        cam.y = target.camY;
        cam.init = true;
      } else {
        const k = Math.min(1, dt * 7.5);
        cam.x += (target.camX - cam.x) * k;
        cam.y += (target.camY - cam.y) * k;
      }
      renderGame(ctx, game, { w, h, camX: cam.x, camY: cam.y, zoom: game.zoom }, hoverIdRef.current);

      tensionAcc += dt;
      if (tensionAcc > 0.25) {
        tensionAcc = 0;
        const th = getThreat(game);
        let tension = 0;
        if (pl && th && !th.dead && pl.faction === "crew") {
          const d = Math.hypot(th.pos.x - pl.pos.x, th.pos.y - pl.pos.y);
          tension = canSee(game, pl, th, false) ? 1 : Math.max(0, 1 - d / 14) * 0.55;
        } else if (pl && pl.faction === "threat") {
          tension = Math.max(0.15, 1 - game.threatTrust) * 0.45;
        }
        setTension(tension, !game.paused && !modalRef.current);
      }

      acc += dt;
      if (acc > 0.1) {
        acc = 0;
        tickRef.current();
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [game]);

  useEffect(() => {
    camRef.current.init = false;
    hoverIdRef.current = null;
    lastMouseXRef.current = null;
  }, [game]);

  // ── keyboard ──
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Ignore typing inside search/input controls
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") {
        if (e.key === "Escape") escapeRef.current();
        return;
      }

      initAudio();
      const k = e.key.toLowerCase();
      if (k === "escape") {
        e.preventDefault();
        escapeRef.current();
        return;
      }
      if (k === "m" && !e.repeat) {
        muteRef.current();
        return;
      }
      if (modalRef.current) return;

      if (k === " " || k.startsWith("arrow") || k === "tab") e.preventDefault();
      const move = MOVE_KEYS[k];
      if (move) {
        game.input[move] = true;
        return;
      }
      if (k === "shift") {
        game.input.sprint = true;
        return;
      }
      if (e.repeat) return;

      switch (k) {
        case " ":
          game.input.choke = true;
          setChoke(game, true);
          break;
        case "g":
          doGrab(game);
          break;
        case "t":
          doThrow(game);
          break;
        case "q":
          doThrowLure(game);
          break;
        case "x":
          doSwapWeapon(game);
          break;
        case "z":
          doToggleProne(game);
          break;
        case "l":
          doToggleWalk(game);
          break;
        case "i":
          doTackle(game);
          break;
        case "o":
          doDoorAction(game);
          break;
        case "j":
          doQuickSwap(game);
          break;
        case "k":
          doStowWeapon(game);
          break;
        case "e":
          if (e.shiftKey) doCarry(game);
          else doInteract(game);
          break;
        case "r":
          doRestrain(game);
          break;
        case "v":
          doEject(game);
          break;
        case "h":
          doGesture(game);
          break;
        case "b":
          useBandage(game);
          break;        case "n":
          useStim(game);
          break;
        case "y":
          useNeuro(game);
          break;
        case "c":
          hudRef.current();
          break;
        case "tab":
          toggleCameraMode(game);
          tickRef.current();
          break;
        case "f": {
          const pl = getPlayer(game);
          const picked =
            game.hoverTarget ??
            pickExamineTarget(game, game.aimPoint) ??
            (pl ? ({ kind: "entity", id: pl.id } as ExamineTarget) : null);
          examineRef.current(picked);
          break;
        }
        case "1":
        case "2":
        case "3":
        case "4":
        case "5":
          doQuickChat(game, Number(k) - 1);
          break;
        case "p":
          togglePause(game);
          tickRef.current();
          break;
        case "[":
          setSpeed(game, 1);
          tickRef.current();
          break;
        case "]":
          setSpeed(game, 2);
          tickRef.current();
          break;
        case "\\":
          setSpeed(game, 4);
          tickRef.current();
          break;
        case "=":
        case "+":
          setZoom(game, game.zoom + 0.12);
          break;
        case "-":
          setZoom(game, game.zoom - 0.12);
          break;
        default:
          break;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const move = MOVE_KEYS[k];
      if (move) game.input[move] = false;
      if (k === "shift") game.input.sprint = false;
      if (k === " ") {
        game.input.choke = false;
        setChoke(game, false);
      }
    };
    const onBlur = () => clearInputs(game);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [game]);

  const updateMouse = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas || modalRef.current) return;
    const rect = canvas.getBoundingClientRect();
    const mx = clientX - rect.left;
    const my = clientY - rect.top;

    if (game.cameraMode === "fp") {
      const pl = getPlayer(game);
      if (pl) {
        if (lastMouseXRef.current !== null) {
          const deltaX = mx - lastMouseXRef.current;
          pl.facing += deltaX * 0.0085;
          game.aimPoint = {
            x: pl.pos.x + Math.cos(pl.facing) * 4,
            y: pl.pos.y + Math.sin(pl.facing) * 4,
          };
        }
        lastMouseXRef.current = mx;
        const ahead = {
          x: pl.pos.x + Math.cos(pl.facing) * 1.6,
          y: pl.pos.y + Math.sin(pl.facing) * 1.6,
        };
        const t = pickExamineTarget(game, ahead);
        game.hoverTarget = t;
        hoverIdRef.current = t?.kind === "entity" ? t.id : null;
        game.hoverId = hoverIdRef.current;
      }
      return;
    }

    lastMouseXRef.current = null;
    const world = screenToWorld(mx, my, camRef.current.x, camRef.current.y, game.zoom);
    game.aimPoint = world;
    const target = pickExamineTarget(game, world);
    game.hoverTarget = target;
    hoverIdRef.current = target?.kind === "entity" ? target.id : null;
    game.hoverId = hoverIdRef.current;
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#05080a]">
      <canvas
        ref={canvasRef}
        className="h-full w-full cursor-crosshair"
        onMouseMove={(e) => updateMouse(e.clientX, e.clientY)}
        onMouseDown={(e) => {
          if (modalRef.current) return;
          initAudio();
          updateMouse(e.clientX, e.clientY);
          if (e.button === 1 || (e.button === 0 && e.altKey)) {
            e.preventDefault();
            const picked = game.hoverTarget ?? pickExamineTarget(game, game.aimPoint);
            if (picked) examineRef.current(picked);
            return;
          }
          if (e.button === 0) doAttack(game);
          if (e.button === 2) game.input.aim = true;
        }}
        onMouseUp={(e) => {
          if (e.button === 2) game.input.aim = false;
        }}
        onMouseLeave={() => {
          game.input.aim = false;
          lastMouseXRef.current = null;
        }}
        onWheel={(e) => {
          if (modalRef.current || game.cameraMode !== "iso") return;
          setZoom(game, game.zoom - Math.sign(e.deltaY) * 0.08);
        }}
        onContextMenu={(e) => e.preventDefault()}
      />
    </div>
  );
}
