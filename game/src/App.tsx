import { useCallback, useEffect, useMemo, useState } from "react";
import { GameCanvas } from "@/components/GameCanvas";
import {
  ActionBar,
  CommsPanel,
  CrewRoster,
  Minimap,
  ObjectivesPanel,
  ScreenEffects,
  TacticalPauseBanner,
  ThreatBadge,
  ThreatIndicator,
  ToastLayer,
  TopBar,
  VitalsPanel,
} from "@/components/Hud";
import {
  EndingModal,
  ExaminePanel,
  PauseMenu,
  TitleScreen,
  VaultBrowser,
} from "@/components/Screens";
import { initAudio, isMuted, setTension, sfx, toggleMuted } from "@/game/audio";
import { continueRun, createGame, examineAny, togglePause } from "@/game/engine";
import { loadGameFromSnapshot } from "@/game/save";
import { validateShip } from "@/game/ship";
import type { ExamineTarget, Game, GameOptions } from "@/game/types";

const DEFAULT_CONFIG: GameOptions = {
  role: "security",
  npcCount: 5,
  aggression: 1,
  mutation: 1,
  traitSpread: 1,
  scarcity: 1,
  darkness: true,
  adaptiveLearning: true,
};

export default function App() {
  const [screen, setScreen] = useState<"title" | "game">("title");
  const [config, setConfig] = useState<GameOptions>(DEFAULT_CONFIG);
  const [game, setGame] = useState<Game | null>(null);
  const [, setTick] = useState(0);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [examineTarget, setExamineTarget] = useState<ExamineTarget | null>(null);
  const [pauseOpen, setPauseOpen] = useState(false);
  const [wasPausedBeforeOverlay, setWasPausedBeforeOverlay] = useState(false);
  const [hudCollapsed, setHudCollapsed] = useState(false);
  const [muted, setMutedState] = useState(() => isMuted());

  const bump = useCallback(() => setTick((t) => t + 1), []);

  const hullErrors = useMemo(() => validateShip(), []);
  useEffect(() => {
    if (hullErrors.length) console.warn("[HOLLOW VESSEL] hull validation:", hullErrors);
  }, [hullErrors]);

  const endingKind = game?.ending?.kind;
  useEffect(() => {
    if (endingKind) sfx("alarm");
  }, [endingKind]);

  // Allow Esc to close Vault on the title screen too
  useEffect(() => {
    if (screen !== "title" || !vaultOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setVaultOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [screen, vaultOpen]);

  const start = useCallback(() => {
    initAudio();
    sfx("alarm");
    const g = createGame(config);
    setGame(g);
    setScreen("game");
    setExamineTarget(null);
    setPauseOpen(false);
    setVaultOpen(false);
    setWasPausedBeforeOverlay(false);
    bump();
  }, [config, bump]);

  const continueGame = useCallback(() => {
    initAudio();
    sfx("alarm");
    const g = loadGameFromSnapshot((cfg) => createGame(cfg));
    if (!g) return;
    setConfig(g.config);
    setGame(g);
    setScreen("game");
    setExamineTarget(null);
    setPauseOpen(false);
    setVaultOpen(false);
    setWasPausedBeforeOverlay(false);
    bump();
  }, [bump]);

  const handleToggleMute = useCallback(() => {
    initAudio();
    setMutedState(toggleMuted());
  }, []);

  const handleTogglePause = useCallback(() => {
    if (!game) return;
    togglePause(game);
    bump();
  }, [game, bump]);

  const openExamine = useCallback(
    (target: ExamineTarget | null) => {
      if (!game || !target) {
        setExamineTarget(null);
        return;
      }
      if (!examineAny(game, target)) return;
      if (!examineTarget && !pauseOpen && !vaultOpen) {
        setWasPausedBeforeOverlay(game.paused);
      }
      game.paused = true;
      setExamineTarget(target);
    },
    [game, examineTarget, pauseOpen, vaultOpen]
  );

  const closeExamine = useCallback(() => {
    setExamineTarget(null);
    if (game && !game.ending && !pauseOpen && !vaultOpen) {
      game.paused = wasPausedBeforeOverlay;
    }
    bump();
  }, [game, pauseOpen, vaultOpen, wasPausedBeforeOverlay, bump]);

  const openPauseMenu = useCallback(() => {
    if (!game) return;
    if (!pauseOpen && !examineTarget && !vaultOpen) {
      setWasPausedBeforeOverlay(game.paused);
    }
    game.paused = true;
    setPauseOpen(true);
  }, [game, pauseOpen, examineTarget, vaultOpen]);

  const closePauseMenu = useCallback(() => {
    setPauseOpen(false);
    if (game && !game.ending && !vaultOpen && !examineTarget) {
      game.paused = false;
    }
    bump();
  }, [game, vaultOpen, examineTarget, bump]);

  const openVault = useCallback(() => {
    if (game) {
      if (!vaultOpen && !pauseOpen && !examineTarget) {
        setWasPausedBeforeOverlay(game.paused);
      }
      game.paused = true;
    }
    setVaultOpen(true);
  }, [game, vaultOpen, pauseOpen, examineTarget]);

  const closeVault = useCallback(() => {
    setVaultOpen(false);
    if (game && !game.ending && !pauseOpen && !examineTarget) {
      game.paused = wasPausedBeforeOverlay;
    }
    bump();
  }, [game, pauseOpen, examineTarget, wasPausedBeforeOverlay, bump]);

  // Clean topmost-overlay Escape stack
  const handleEscape = useCallback(() => {
    if (vaultOpen) closeVault();
    else if (examineTarget) closeExamine();
    else if (pauseOpen) closePauseMenu();
    else if (game && !game.ending) openPauseMenu();
  }, [vaultOpen, examineTarget, pauseOpen, game, closeVault, closeExamine, closePauseMenu, openPauseMenu]);

  const quit = useCallback(() => {
    setTension(0, false);
    setScreen("title");
    setGame(null);
    setPauseOpen(false);
    setExamineTarget(null);
    setVaultOpen(false);
  }, []);

  if (screen === "title" || !game) {
    return (
      <>
        <TitleScreen
          config={config}
          setConfig={setConfig}
          onStart={start}
          onContinue={continueGame}
          onVault={() => setVaultOpen(true)}
        />
        {vaultOpen && <VaultBrowser onClose={() => setVaultOpen(false)} />}
      </>
    );
  }

  const modalOpen = vaultOpen || !!examineTarget || pauseOpen || !!game.ending;

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#05080a]">
      <TopBar
        game={game}
        muted={muted}
        hudCollapsed={hudCollapsed}
        onTogglePause={handleTogglePause}
        onToggleMute={handleToggleMute}
        onToggleHud={() => setHudCollapsed((c) => !c)}
        onVault={openVault}
        onMenu={openPauseMenu}
      />

      <div className="relative min-h-0 flex-1">
        <GameCanvas
          game={game}
          modalOpen={modalOpen}
          onTick={bump}
          onExamine={openExamine}
          onEscape={handleEscape}
          onToggleMute={handleToggleMute}
          onToggleHud={() => setHudCollapsed((c) => !c)}
        />

        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col">
          <div className="flex min-h-0 flex-1">
            {!hudCollapsed && (
              <div className="scroll-thin pointer-events-auto hidden w-[228px] shrink-0 flex-col gap-2 overflow-y-auto p-2 md:flex">
                <VitalsPanel game={game} />
                <Minimap game={game} />
                <ThreatBadge game={game} onExamine={openExamine} />
              </div>
            )}
            <div className="min-w-0 flex-1" />
            {!hudCollapsed && (
              <div className="scroll-thin pointer-events-auto hidden w-[274px] shrink-0 flex-col gap-2 overflow-y-auto p-2 lg:flex">
                <ObjectivesPanel game={game} />
                <CommsPanel game={game} />
                <CrewRoster game={game} onExamine={openExamine} />
              </div>
            )}
          </div>
          <ActionBar game={game} onExamine={openExamine} />
        </div>

        <TacticalPauseBanner game={game} modalOpen={modalOpen} />
        <ThreatIndicator game={game} />
        <ToastLayer game={game} />
        <ScreenEffects game={game} />
      </div>

      {examineTarget && (
        <ExaminePanel game={game} target={examineTarget} onClose={closeExamine} />
      )}
      {pauseOpen && !game.ending && (
        <PauseMenu
          game={game}
          muted={muted}
          onToggleMute={handleToggleMute}
          onMutateConfig={setConfig}
          onResume={closePauseMenu}
          onRestart={start}
          onSaveAndQuit={quit}
          onQuit={quit}
          onVault={openVault}
        />
      )}
      {game.ending && (
        <EndingModal
          game={game}
          onContinue={() => {
            continueRun(game);
            bump();
          }}
          onRestart={start}
          onEnd={quit}
        />
      )}
      {vaultOpen && <VaultBrowser onClose={closeVault} />}
    </div>
  );
}
