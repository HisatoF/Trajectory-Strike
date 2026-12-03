import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BattleHud } from './components/BattleHud';
import {
  GameOverModal,
  HandoffCurtain,
  HelpModal,
  PauseModal,
  PuzzleResultModal,
  SurvivalStageModal,
} from './components/GameModals';
import { MenuView, TitleScreen } from './components/TitleScreen';
import {
  GAUNTLET_STAGES,
  generateCpuActions,
  getCpuPresetForMode,
  getGauntletStageConfig,
} from './game/ai';
import { soundEngine } from './game/audio';
import { createInitialUnits, simulateTurn } from './game/engine';
import {
  MatchHighlights,
  computeMatchHighlights,
  computeTurnLog,
} from './game/highlights';
import { PUZZLES, getPuzzleMission } from './game/puzzles';
import {
  ProgressState,
  SkinDef,
  SkinId,
  getSelectedSkin,
  loadProgress,
  recordGauntletStageClear,
  recordMatchWin,
  recordPuzzleClear,
  saveProgress,
  selectSkin,
} from './game/progression';
import {
  buildSwipeAction,
  buildTapAction,
  clampToArena,
  clampToRadius,
  distance,
  getPlannedCursorState,
  rechainPlottedActions,
} from './game/math';
import { Play, Pointer, Spline } from 'lucide-react';
import { SkillIcon } from './components/SkillIcon';
import {
  ArenaVfxPool,
  renderPlotScene,
  renderResolutionScene,
  isArenaShrinkAnimating,
  renderTitleBackdrop,
  setCanvasTextScale,
} from './game/renderer';
import {
  ANCHOR_NEAR_THRESHOLD,
  ARENA_SIZE,
  DEFAULT_ENEMY_LOADOUT,
  DEFAULT_ENEMY_ULT,
  DEFAULT_PLAYER_LOADOUT,
  DEFAULT_PLAYER_ULT,
  MAX_AP,
  MAX_HP,
  MAX_INK,
  MAX_ULT_CHARGE,
  RESOLUTION_DURATION,
  SHIELD_DEPLOY_RADIUS,
  SKILLS,
  ULT_HOLD_MS,
  computeReserveUltBonus,
  isAnchorOriginSwipeSkill,
  isAnchorTapSkill,
  resolveSmartSkillForGesture,
} from './game/skills';
import {
  CombatEvent,
  CoreSkillId,
  CpuDifficulty,
  GameScreenState,
  LocalPlotStage,
  MatchStats,
  OpponentMode,
  PlottedAction,
  PuzzleDef,
  SkillId,
  TurnPhase,
  TurnResult,
  UltSkillId,
  UnitState,
  Vec2,
} from './game/types';

function shouldAutostart(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

// 初回プレイの操作ガイド（なぞる→タップ→実行）を見たかどうか
const COACH_STORAGE_KEY = 'kiseki.coach.v1';
function loadCoachSeen(): boolean {
  try {
    return window.localStorage.getItem(COACH_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}
function saveCoachSeen(): void {
  try {
    window.localStorage.setItem(COACH_STORAGE_KEY, '1');
  } catch {
    // 保存できなくても毎回ガイドが出るだけ
  }
}

function triggerHaptic(pattern: number | number[]) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore unsupported environments
  }
}

const SWIPE_THRESHOLD_WORLD = 14;

type ResolvedTurnRecord = {
  turn: number;
  result: TurnResult;
  playerActions: PlottedAction[];
  enemyActions: PlottedAction[];
};

function computeSurvivalCarryover(playerHp: number, ultCharge: number) {
  return {
    nextHp: Math.min(MAX_HP, Math.max(1, Math.round(playerHp)) + 35),
    carriedUlt: Math.min(MAX_ULT_CHARGE, Math.max(25, Math.round(ultCharge * 0.6))),
  };
}

function computeMatchBadges(params: {
  stats: MatchStats;
  playerHp: number;
  lastEvents: CombatEvent[];
  gravityPullCount: number;
  usedUltInFinalTurn: boolean;
}): string[] {
  const { stats, playerHp, lastEvents, gravityPullCount, usedUltInFinalTurn } =
    params;
  const badges: string[] = [];
  if (
    stats.gauntletStage &&
    stats.gauntletStage === (stats.gauntletTotal ?? 3) &&
    stats.winner === 'player'
  ) {
    badges.push('3連戦制覇');
  }
  if (stats.winner === 'player' && stats.damageTaken === 0) {
    badges.push('ノーダメージ完封');
  }
  if (stats.winner === 'player' && playerHp > 0 && playerHp <= 25) {
    badges.push('ミリ残り逆転');
  }
  if (
    stats.winner === 'player' &&
    lastEvents.some(
      (e) => e.kind === 'parry' && e.source === 'player' && e.damage > 0
    )
  ) {
    badges.push('パリィ反撃決着');
  }
  if (stats.winner === 'player' && usedUltInFinalTurn) {
    badges.push('奥義フィニッシュ');
  }
  if (
    stats.winner === 'player' &&
    lastEvents.some((e) => e.kind === 'trap_explode' && e.source === 'player')
  ) {
    badges.push('罠・爆破フィニッシュ');
  }
  if (
    stats.winner === 'player' &&
    lastEvents.some((e) => e.kind === 'ring_burn' && e.target === 'enemy')
  ) {
    badges.push('外周リング決着');
  }
  if (gravityPullCount >= 2) {
    badges.push('重力パルス制圧');
  }
  if (stats.dodges >= 2) {
    badges.push('回避マスター');
  }
  if (stats.clashes >= 2) {
    badges.push('相殺バトル');
  }
  return Array.from(new Set(badges)).slice(0, 3);
}

/**
 * 盤の外周の余白（ワールド座標）。アリーナ円の半径は265なので、600四方のうち
 * 外側の余白を描画から外して、同じ画面幅でも盤とユニットを約1割大きく見せる。
 */
const VIEW_INSET = 28;
const VIEW_SIZE = ARENA_SIZE - VIEW_INSET * 2;

export default function App() {
  const initialAutostart = shouldAutostart();

  const [screenState, setScreenState] = useState<GameScreenState>(
    initialAutostart ? 'playing' : 'title'
  );
  const [showHelp, setShowHelp] = useState(false);
  const [muted, setMuted] = useState(false);
  const [opponentMode, setOpponentMode] = useState<OpponentMode>('tactical');
  const [cpuDifficulty, setCpuDifficulty] = useState<CpuDifficulty>('normal');
  const [timerEnabled, setTimerEnabled] = useState(false);
  const smartGesture = true;

  const [playerLoadout, setPlayerLoadout] = useState<CoreSkillId[]>(
    DEFAULT_PLAYER_LOADOUT
  );
  const [playerUltId, setPlayerUltId] =
    useState<UltSkillId>(DEFAULT_PLAYER_ULT);
  const [p2Loadout, setP2Loadout] = useState<CoreSkillId[]>(
    DEFAULT_ENEMY_LOADOUT
  );
  const [p2UltId, setP2UltId] = useState<UltSkillId>(DEFAULT_ENEMY_ULT);
  const [selectedSkillId, setSelectedSkillId] = useState<SkillId>(
    DEFAULT_PLAYER_LOADOUT[0]
  );

  // Match HUD state
  const [turn, setTurn] = useState(1);
  // メニュー内の現在画面（対戦から戻ったとき直前の画面に戻す）
  const [menuView, setMenuView] = useState<MenuView>('home');
  const [coachSeen, setCoachSeen] = useState<boolean>(() => loadCoachSeen());
  const [phase, setPhase] = useState<TurnPhase>('plot');
  const [localPlotStage, setLocalPlotStage] =
    useState<LocalPlotStage>('p1_plot');
  const [playerHp, setPlayerHp] = useState(MAX_HP);
  const [playerGhostHp, setPlayerGhostHp] = useState(MAX_HP);
  const [enemyHp, setEnemyHp] = useState(MAX_HP);
  const [enemyGhostHp, setEnemyGhostHp] = useState(MAX_HP);
  const [playerUltCharge, setPlayerUltCharge] = useState(0);
  const [enemyUltCharge, setEnemyUltCharge] = useState(0);
  const [pendingDelay, setPendingDelay] = useState(0);
  const [plottedActions, setPlottedActions] = useState<PlottedAction[]>([]);
  const [lastPlayerActions, setLastPlayerActions] = useState<PlottedAction[]>(
    []
  );
  const [lastEnemyActions, setLastEnemyActions] = useState<PlottedAction[]>([]);
  const [resolveTime, setResolveTime] = useState(0);
  const [previewTime, setPreviewTime] = useState<number | null>(null);
  const [plotTimerSeconds, setPlotTimerSeconds] = useState<number | null>(15);
  const [matchStats, setMatchStats] = useState<MatchStats | null>(null);
  const [hasLastReplay, setHasLastReplay] = useState(false);
  const [isReplaying, setIsReplaying] = useState(false);
  const [replayTurnNumber, setReplayTurnNumber] = useState<number | null>(null);
  const [replayTotalTurns, setReplayTotalTurns] = useState(0);
  const [replayTurns, setReplayTurns] = useState<number[]>([]);
  const [replaySpeed, setReplaySpeed] = useState(1);
  const [matchHighlights, setMatchHighlights] =
    useState<MatchHighlights | null>(null);
  const [activePuzzleIndex, setActivePuzzleIndex] = useState<number | null>(
    null
  );
  const [puzzleOutcome, setPuzzleOutcome] = useState<
    'cleared' | 'failed' | null
  >(null);
  const [gauntletStage, setGauntletStage] = useState<number | null>(null);
  const [survivalStageCleared, setSurvivalStageCleared] = useState(false);

  // 永続進行 (localStorage): 解放状態と選択中スキンをセッション跨ぎで保持
  const [progress, setProgress] = useState<ProgressState>(() => loadProgress());
  const selectedSkin = getSelectedSkin(progress);

  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  // 課題クリアを記録する（ULT / 相手モード / スキンの解放条件）
  useEffect(() => {
    if (puzzleOutcome !== 'cleared' || activePuzzleIndex === null) return;
    const puzzleId = getPuzzleMission(activePuzzleIndex).id;
    setProgress((prev) => recordPuzzleClear(prev, puzzleId));
  }, [puzzleOutcome, activePuzzleIndex]);

  // 3連戦のステージ到達を記録する
  useEffect(() => {
    if (!survivalStageCleared || gauntletStage === null) return;
    setProgress((prev) =>
      recordGauntletStageClear(prev, gauntletStage, GAUNTLET_STAGES.length)
    );
  }, [survivalStageCleared, gauntletStage]);

  // 試合終了時: 勝利数と、3連戦最終ステージ勝利なら制覇を記録する
  useEffect(() => {
    if (!matchStats) return;
    if (matchStats.winner === 'player') {
      setProgress((prev) => recordMatchWin(prev));
    }
    if (
      matchStats.gauntletStage &&
      matchStats.gauntletTotal &&
      matchStats.gauntletStage >= matchStats.gauntletTotal &&
      matchStats.winner === 'player'
    ) {
      setProgress((prev) =>
        recordGauntletStageClear(
          prev,
          matchStats.gauntletStage!,
          matchStats.gauntletTotal!
        )
      );
    }
  }, [matchStats]);

  const handleSelectSkin = useCallback((skinId: SkinId) => {
    setProgress((prev) => selectSkin(prev, skinId));
  }, []);

  // Canvas & simulation refs (decoupled from React 60Hz re-renders)
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const vfxRef = useRef(new ArenaVfxPool());

  const initialUnits = useRef(createInitialUnits());
  const simRef = useRef<{
    screenState: GameScreenState;
    opponentMode: OpponentMode;
    cpuDifficulty: CpuDifficulty;
    activePuzzle: PuzzleDef | null;
    turn: number;
    phase: TurnPhase;
    localPlotStage: LocalPlotStage;
    playerUnit: UnitState;
    enemyUnit: UnitState;
    playerLoadout: CoreSkillId[];
    playerUltId: UltSkillId;
    enemyLoadout: CoreSkillId[];
    enemyUltId: UltSkillId;
    playerUltCharge: number;
    enemyUltCharge: number;
    smartGesture: boolean;
    pendingDelay: number;
    plottedActions: PlottedAction[];
    p1StashedActions: PlottedAction[];
    lastPlayerActions: PlottedAction[];
    lastEnemyActions: PlottedAction[];
    selectedSkillId: SkillId;
    activeDraftSkillId: SkillId;
    previewTime: number | null;
    isDragging: boolean;
    hasMovedSwipe: boolean;
    dragStartWorld: Vec2 | null;
    dragAnchorOffset: Vec2 | null;
    ultHoldStartAt: number | null;
    ultHoldArmed: boolean;
    ultHoldTimerId: number | null;
    hoverPos: Vec2 | null;
    rawDragPoints: Vec2[];
    draftPreviewPoints: Vec2[];
    activeTurnResult: TurnResult | null;
    activePlayerActions: PlottedAction[];
    activeEnemyActions: PlottedAction[];
    matchReplayHistory: ResolvedTurnRecord[];
    replayIndex: number;
    replaySpeed: number;
    isReplayMode: boolean;
    replayReturnTo: 'plot' | 'gameover' | 'puzzle' | 'survival';
    resolveElapsed: number;
    triggeredEventIds: Set<string>;
    koTriggeredThisResolve: boolean;
    finishBeatTimer: number;
    pendingWinner: 'player' | 'enemy' | 'draw' | null;
    gauntletStage: number | null;
    gauntletTotal: number;
    playerSkin: SkinDef;
    gravityPullCount: number;
    stats: MatchStats;
    canvasCssSize: number;
    plotDirty: boolean;
  }>({
    screenState: initialAutostart ? 'playing' : 'title',
    opponentMode: 'tactical',
    cpuDifficulty: 'normal',
    activePuzzle: null,
    turn: 1,
    phase: 'plot',
    localPlotStage: 'p1_plot',
    playerUnit: initialUnits.current.player,
    enemyUnit: initialUnits.current.enemy,
    playerLoadout: DEFAULT_PLAYER_LOADOUT,
    playerUltId: DEFAULT_PLAYER_ULT,
    enemyLoadout: DEFAULT_ENEMY_LOADOUT,
    enemyUltId: DEFAULT_ENEMY_ULT,
    playerUltCharge: 0,
    enemyUltCharge: 0,
    smartGesture: true,
    pendingDelay: 0,
    plottedActions: [],
    p1StashedActions: [],
    lastPlayerActions: [],
    lastEnemyActions: [],
    selectedSkillId: DEFAULT_PLAYER_LOADOUT[0],
    activeDraftSkillId: DEFAULT_PLAYER_LOADOUT[0],
    previewTime: null,
    isDragging: false,
    hasMovedSwipe: false,
    dragStartWorld: null,
    dragAnchorOffset: null,
    ultHoldStartAt: null,
    ultHoldArmed: false,
    ultHoldTimerId: null,
    hoverPos: null,
    rawDragPoints: [],
    draftPreviewPoints: [],
    activeTurnResult: null,
    activePlayerActions: [],
    activeEnemyActions: [],
    matchReplayHistory: [],
    replayIndex: 0,
    replaySpeed: 1,
    isReplayMode: false,
    replayReturnTo: 'plot',
    resolveElapsed: 0,
    triggeredEventIds: new Set(),
    koTriggeredThisResolve: false,
    finishBeatTimer: 0,
    pendingWinner: null,
    gauntletStage: null,
    gauntletTotal: GAUNTLET_STAGES.length,
    playerSkin: getSelectedSkin(progress),
    gravityPullCount: 0,
    stats: {
      turnsPlayed: 0,
      damageDealt: 0,
      damageTaken: 0,
      clashes: 0,
      parries: 0,
      dodges: 0,
      ultsUsed: 0,
      winner: 'draw',
    },
    canvasCssSize: 560,
    plotDirty: true,
  });

  // Derive active enemy loadout & ULT based on opponentMode
  const cpuPreset = getCpuPresetForMode(opponentMode);
  const activeOpponentLoadout =
    opponentMode === 'local_pvp' ? p2Loadout : cpuPreset.loadout;
  const activeOpponentUltId =
    opponentMode === 'local_pvp' ? p2UltId : cpuPreset.ultId;

  // Sync React state -> simRef
  useEffect(() => {
    document.body.dataset.state = screenState;
    simRef.current.screenState = screenState;
    simRef.current.plotDirty = true;
  }, [screenState]);

  // 対戦中は画面が暗くならないようにする（読み合い中にスリープすると流れが切れる）
  useEffect(() => {
    if (screenState !== 'playing') return;
    type WakeLockSentinelLike = { release: () => Promise<void> };
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    };
    if (!nav.wakeLock) return;
    let sentinel: WakeLockSentinelLike | null = null;
    let cancelled = false;
    const acquire = () => {
      if (document.visibilityState !== 'visible') return;
      nav.wakeLock
        ?.request('screen')
        .then((lock) => {
          if (cancelled) lock.release().catch(() => {});
          else sentinel = lock;
        })
        .catch(() => {});
    };
    acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', acquire);
      sentinel?.release().catch(() => {});
    };
  }, [screenState]);

  // 初回ガイドは最初のターンを実行した時点で完了
  useEffect(() => {
    if (!coachSeen && turn > 1) {
      setCoachSeen(true);
      saveCoachSeen();
    }
  }, [coachSeen, turn]);

  useEffect(() => {
    if (!simRef.current.activePuzzle && simRef.current.gauntletStage === null) {
      simRef.current.opponentMode = opponentMode;
      simRef.current.plotDirty = true;
    }
  }, [opponentMode]);

  useEffect(() => {
    if (simRef.current.gauntletStage === null) {
      simRef.current.cpuDifficulty = cpuDifficulty;
    }
  }, [cpuDifficulty]);

  useEffect(() => {
    simRef.current.localPlotStage = localPlotStage;
    simRef.current.plotDirty = true;
  }, [localPlotStage]);

  useEffect(() => {
    simRef.current.playerSkin = selectedSkin;
    simRef.current.plotDirty = true;
  }, [selectedSkin]);

  useEffect(() => {
    if (!simRef.current.activePuzzle) {
      simRef.current.playerLoadout = playerLoadout;
      simRef.current.plotDirty = true;
    }
  }, [playerLoadout]);

  useEffect(() => {
    if (!simRef.current.activePuzzle) {
      simRef.current.playerUltId = playerUltId;
      simRef.current.plotDirty = true;
    }
  }, [playerUltId]);

  useEffect(() => {
    if (!simRef.current.activePuzzle && simRef.current.gauntletStage === null) {
      simRef.current.enemyLoadout = activeOpponentLoadout;
      simRef.current.enemyUltId = activeOpponentUltId;
      simRef.current.plotDirty = true;
    }
  }, [activeOpponentLoadout, activeOpponentUltId]);

  useEffect(() => {
    simRef.current.pendingDelay = pendingDelay;
  }, [pendingDelay]);

  useEffect(() => {
    simRef.current.selectedSkillId = selectedSkillId;
    simRef.current.plotDirty = true;
  }, [selectedSkillId]);

  useEffect(() => {
    simRef.current.previewTime = previewTime;
    simRef.current.plotDirty = true;
  }, [previewTime]);

  const startBattle = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    const fresh = createInitialUnits();
    vfxRef.current.reset();
    const s = simRef.current;
    s.activePuzzle = null;
    s.gauntletStage = null;
    s.gravityPullCount = 0;
    s.opponentMode = opponentMode;
    s.cpuDifficulty = cpuDifficulty;
    s.playerLoadout = [...playerLoadout];
    s.playerUltId = playerUltId;
    s.enemyLoadout = [...activeOpponentLoadout];
    s.enemyUltId = activeOpponentUltId;
    s.turn = 1;
    s.phase = 'plot';
    s.localPlotStage = 'p1_plot';
    s.playerUnit = fresh.player;
    s.enemyUnit = fresh.enemy;
    s.playerUltCharge = 0;
    s.enemyUltCharge = 0;
    s.pendingDelay = 0;
    s.plottedActions = [];
    s.p1StashedActions = [];
    s.lastPlayerActions = [];
    s.lastEnemyActions = [];
    s.previewTime = null;
    if (s.ultHoldTimerId !== null) {
      window.clearTimeout(s.ultHoldTimerId);
      s.ultHoldTimerId = null;
    }
    s.isDragging = false;
    s.hasMovedSwipe = false;
    s.dragStartWorld = null;
    s.ultHoldStartAt = null;
    s.ultHoldArmed = false;
    s.hoverPos = null;
    s.rawDragPoints = [];
    s.draftPreviewPoints = [];
    s.activeTurnResult = null;
    s.activePlayerActions = [];
    s.activeEnemyActions = [];
    s.matchReplayHistory = [];
    s.replayIndex = 0;
    s.isReplayMode = false;
    s.replayReturnTo = 'plot';
    s.resolveElapsed = 0;
    s.triggeredEventIds.clear();
    s.koTriggeredThisResolve = false;
    s.finishBeatTimer = 0;
    s.pendingWinner = null;
    s.stats = {
      turnsPlayed: 0,
      damageDealt: 0,
      damageTaken: 0,
      clashes: 0,
      parries: 0,
      dodges: 0,
      ultsUsed: 0,
      winner: 'draw',
    };

    const firstSkill = playerLoadout[0] ?? 'dash_slash';
    s.selectedSkillId = firstSkill;
    s.activeDraftSkillId = firstSkill;
    setSelectedSkillId(firstSkill);
    setActivePuzzleIndex(null);
    setPuzzleOutcome(null);
    setGauntletStage(null);
    setSurvivalStageCleared(false);
    setHasLastReplay(false);
    setIsReplaying(false);
    setReplayTurnNumber(null);
    setReplayTotalTurns(0);
    setReplayTurns([]);
    setTurn(1);
    setPhase('plot');
    setLocalPlotStage('p1_plot');
    setPlayerHp(MAX_HP);
    setPlayerGhostHp(MAX_HP);
    setEnemyHp(MAX_HP);
    setEnemyGhostHp(MAX_HP);
    setPlayerUltCharge(0);
    setEnemyUltCharge(0);
    setPendingDelay(0);
    setPlottedActions([]);
    setLastPlayerActions([]);
    setLastEnemyActions([]);
    setResolveTime(0);
    setPreviewTime(null);
    setPlotTimerSeconds(15);
    setMatchStats(null);
    setMatchHighlights(null);
    setShowHelp(false);
    setScreenState('playing');
    soundEngine.playPlotPlace();
  }, [
    opponentMode,
    cpuDifficulty,
    playerLoadout,
    playerUltId,
    activeOpponentLoadout,
    activeOpponentUltId,
  ]);

  const setupSurvivalStage = useCallback(
    (
      stage: number,
      carryHp: number,
      carryUlt: number,
      resetStats: boolean
    ) => {
      const cfg = getGauntletStageConfig(stage);
      const preset = getCpuPresetForMode(cfg.mode);
      const fresh = createInitialUnits();
      fresh.player.hp = carryHp;
      fresh.enemy.hp = cfg.enemyHp;
      vfxRef.current.reset();

      const s = simRef.current;
      s.activePuzzle = null;
      s.gauntletStage = stage;
      s.gauntletTotal = GAUNTLET_STAGES.length;
      s.opponentMode = cfg.mode;
      s.cpuDifficulty = cfg.difficulty;
      s.playerLoadout = [...playerLoadout];
      s.playerUltId = playerUltId;
      s.enemyLoadout = [...preset.loadout];
      s.enemyUltId = preset.ultId;
      s.turn = 1;
      s.phase = 'plot';
      s.localPlotStage = 'p1_plot';
      s.playerUnit = fresh.player;
      s.enemyUnit = fresh.enemy;
      s.playerUltCharge = carryUlt;
      s.enemyUltCharge = 0;
      s.pendingDelay = 0;
      s.plottedActions = [];
      s.p1StashedActions = [];
      s.lastPlayerActions = [];
      s.lastEnemyActions = [];
      s.previewTime = null;
      if (s.ultHoldTimerId !== null) {
        window.clearTimeout(s.ultHoldTimerId);
        s.ultHoldTimerId = null;
      }
      s.isDragging = false;
      s.hasMovedSwipe = false;
      s.dragStartWorld = null;
      s.ultHoldStartAt = null;
      s.ultHoldArmed = false;
      s.hoverPos = null;
      s.rawDragPoints = [];
      s.draftPreviewPoints = [];
      s.activeTurnResult = null;
      s.activePlayerActions = [];
      s.activeEnemyActions = [];
      s.matchReplayHistory = [];
      s.replayIndex = 0;
      s.isReplayMode = false;
      s.replayReturnTo = 'plot';
      s.resolveElapsed = 0;
      s.triggeredEventIds.clear();
      s.koTriggeredThisResolve = false;
      s.finishBeatTimer = 0;
      s.pendingWinner = null;

      if (resetStats) {
        s.gravityPullCount = 0;
        s.stats = {
          turnsPlayed: 0,
          damageDealt: 0,
          damageTaken: 0,
          clashes: 0,
          parries: 0,
          dodges: 0,
          ultsUsed: 0,
          winner: 'draw',
        };
      }

      const firstSkill = playerLoadout[0] ?? 'dash_slash';
      s.selectedSkillId = firstSkill;
      s.activeDraftSkillId = firstSkill;
      setSelectedSkillId(firstSkill);
      setActivePuzzleIndex(null);
      setPuzzleOutcome(null);
      setGauntletStage(stage);
      setSurvivalStageCleared(false);
      setHasLastReplay(false);
      setIsReplaying(false);
      setReplayTurnNumber(null);
      setReplayTotalTurns(0);
      setReplayTurns([]);
      setTurn(1);
      setPhase('plot');
      setLocalPlotStage('p1_plot');
      setPlayerHp(carryHp);
      setPlayerGhostHp(carryHp);
      setEnemyHp(cfg.enemyHp);
      setEnemyGhostHp(cfg.enemyHp);
      setPlayerUltCharge(carryUlt);
      setEnemyUltCharge(0);
      setPendingDelay(0);
      setPlottedActions([]);
      setLastPlayerActions([]);
      setLastEnemyActions([]);
      setResolveTime(0);
      setPreviewTime(null);
      setPlotTimerSeconds(15);
      setMatchStats(null);
      setMatchHighlights(null);
      setShowHelp(false);
      setScreenState('playing');
      soundEngine.playPlotPlace();
    },
    [playerLoadout, playerUltId]
  );

  const startSurvival = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setupSurvivalStage(1, MAX_HP, 0, true);
  }, [setupSurvivalStage]);

  const advanceSurvivalStage = useCallback(() => {
    const s = simRef.current;
    if (s.gauntletStage === null || s.gauntletStage >= s.gauntletTotal) return;
    const { nextHp, carriedUlt } = computeSurvivalCarryover(
      s.playerUnit.hp,
      s.playerUltCharge
    );
    setupSurvivalStage(s.gauntletStage + 1, nextHp, carriedUlt, false);
  }, [setupSurvivalStage]);

  const startPuzzle = useCallback((index: number) => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    const safeIdx = ((index % PUZZLES.length) + PUZZLES.length) % PUZZLES.length;
    const pz = getPuzzleMission(safeIdx);
    vfxRef.current.reset();
    const s = simRef.current;
    s.activePuzzle = pz;
    s.gauntletStage = null;
    s.gravityPullCount = 0;
    s.opponentMode = 'tactical';
    s.cpuDifficulty = 'normal';
    s.playerLoadout = [...pz.playerLoadout];
    s.playerUltId = pz.playerUltId;
    s.enemyLoadout = [...DEFAULT_ENEMY_LOADOUT];
    s.enemyUltId = DEFAULT_ENEMY_ULT;
    s.turn = 1;
    s.phase = 'plot';
    s.localPlotStage = 'p1_plot';
    s.playerUnit = { ...pz.playerStart };
    s.enemyUnit = { ...pz.enemyStart };
    s.playerUltCharge = pz.playerUltCharge;
    s.enemyUltCharge = 0;
    s.pendingDelay = 0;
    s.plottedActions = [];
    s.p1StashedActions = [];
    s.lastPlayerActions = [];
    s.lastEnemyActions = pz.enemyActions.map((a) => ({
      ...a,
      points: a.points.map((pt) => ({ ...pt })),
    }));
    s.previewTime = null;
    if (s.ultHoldTimerId !== null) {
      window.clearTimeout(s.ultHoldTimerId);
      s.ultHoldTimerId = null;
    }
    s.isDragging = false;
    s.hasMovedSwipe = false;
    s.dragStartWorld = null;
    s.ultHoldStartAt = null;
    s.ultHoldArmed = false;
    s.hoverPos = null;
    s.rawDragPoints = [];
    s.draftPreviewPoints = [];
    s.activeTurnResult = null;
    s.activePlayerActions = [];
    s.activeEnemyActions = [];
    s.matchReplayHistory = [];
    s.replayIndex = 0;
    s.isReplayMode = false;
    s.replayReturnTo = 'puzzle';
    s.resolveElapsed = 0;
    s.triggeredEventIds.clear();
    s.koTriggeredThisResolve = false;
    s.finishBeatTimer = 0;
    s.pendingWinner = null;

    const firstSkill = pz.playerLoadout[0] ?? 'dash_slash';
    s.selectedSkillId = firstSkill;
    s.activeDraftSkillId = firstSkill;

    // Preserve user's TitleScreen opponentMode / playerLoadout / playerUltId!
    setSelectedSkillId(firstSkill);
    setActivePuzzleIndex(safeIdx);
    setPuzzleOutcome(null);
    setGauntletStage(null);
    setSurvivalStageCleared(false);
    setHasLastReplay(false);
    setIsReplaying(false);
    setReplayTurnNumber(null);
    setReplayTotalTurns(0);
    setReplayTurns([]);
    setTurn(1);
    setPhase('plot');
    setLocalPlotStage('p1_plot');
    setPlayerHp(pz.playerStart.hp);
    setPlayerGhostHp(pz.playerStart.hp);
    setEnemyHp(pz.enemyStart.hp);
    setEnemyGhostHp(pz.enemyStart.hp);
    setPlayerUltCharge(pz.playerUltCharge);
    setEnemyUltCharge(0);
    setPendingDelay(0);
    setPlottedActions([]);
    setLastPlayerActions([]);
    setLastEnemyActions(s.lastEnemyActions);
    setResolveTime(0);
    setPreviewTime(null);
    setPlotTimerSeconds(null);
    setMatchStats(null);
    setMatchHighlights(null);
    setShowHelp(false);
    setScreenState('playing');
    soundEngine.playPlotPlace();
  }, []);

  const stopReplay = useCallback(() => {
    const s = simRef.current;
    if (!s.isReplayMode) return;
    const returnTo = s.replayReturnTo;
    s.isReplayMode = false;
    s.replayIndex = 0;
    s.activeTurnResult = null;
    s.activePlayerActions = [];
    s.activeEnemyActions = [];
    s.resolveElapsed = 0;
    s.triggeredEventIds.clear();
    s.koTriggeredThisResolve = false;
    s.finishBeatTimer = 0;
    s.pendingWinner = null;
    s.phase = 'plot';
    s.plotDirty = true;
    vfxRef.current.reset();

    setIsReplaying(false);
    setReplayTurnNumber(null);
    setResolveTime(0);
    setPlayerHp(s.playerUnit.hp);
    setPlayerGhostHp(s.playerUnit.hp);
    setEnemyHp(s.enemyUnit.hp);
    setEnemyGhostHp(s.enemyUnit.hp);
    setPhase('plot');

    if (returnTo === 'gameover') {
      s.screenState = 'gameover';
      setScreenState('gameover');
    } else if (returnTo === 'puzzle' && s.activePuzzle) {
      const cleared = s.enemyUnit.hp <= 0 && s.playerUnit.hp > 0;
      setPuzzleOutcome(cleared ? 'cleared' : 'failed');
    } else if (returnTo === 'survival' && s.gauntletStage !== null) {
      setSurvivalStageCleared(true);
    }
  }, []);

  const startReplay = useCallback(
    (
      returnTo: 'plot' | 'gameover' | 'puzzle' | 'survival',
      fromTurnIndex = 0
    ) => {
      const s = simRef.current;
      if (s.matchReplayHistory.length === 0) return;
      if (s.phase === 'resolving' && !s.isReplayMode) return;

      const startIndex = Math.min(
        Math.max(0, fromTurnIndex),
        s.matchReplayHistory.length - 1
      );
      const rec = s.matchReplayHistory[startIndex];
      vfxRef.current.reset();
      s.replayIndex = startIndex;
      s.isReplayMode = true;
      s.replayReturnTo = returnTo;
      s.activeTurnResult = rec.result;
      s.activePlayerActions = rec.playerActions;
      s.activeEnemyActions = rec.enemyActions;
      s.resolveElapsed = 0;
      s.triggeredEventIds.clear();
      s.koTriggeredThisResolve = false;
      s.finishBeatTimer = 0;
      s.pendingWinner = null;
      s.phase = 'resolving';
      s.screenState = 'playing';

      setShowHelp(false);
      setPuzzleOutcome(null);
      setSurvivalStageCleared(false);
      setScreenState('playing');
      setIsReplaying(true);
      setReplayTurnNumber(rec.turn);
      setReplayTotalTurns(s.matchReplayHistory.length);
      setReplayTurns(s.matchReplayHistory.map((r) => r.turn));
      setPhase('resolving');
      setResolveTime(0);
      setPlayerHp(rec.result.frames[0]?.player.hp ?? s.playerUnit.hp);
      setPlayerGhostHp(rec.result.frames[0]?.player.hp ?? s.playerUnit.hp);
      setEnemyHp(rec.result.frames[0]?.enemy.hp ?? s.enemyUnit.hp);
      setEnemyGhostHp(rec.result.frames[0]?.enemy.hp ?? s.enemyUnit.hp);
      soundEngine.playExecute();
    },
    []
  );

  /** リプレイ中、指定インデックスのターン先頭へ頭出しする */
  const seekReplayTurn = useCallback((targetIndex: number) => {
    const s = simRef.current;
    if (!s.isReplayMode || s.matchReplayHistory.length === 0) return;
    const idx = Math.min(
      Math.max(0, targetIndex),
      s.matchReplayHistory.length - 1
    );
    const rec = s.matchReplayHistory[idx];
    vfxRef.current.reset();
    s.replayIndex = idx;
    s.activeTurnResult = rec.result;
    s.activePlayerActions = rec.playerActions;
    s.activeEnemyActions = rec.enemyActions;
    s.resolveElapsed = 0;
    s.triggeredEventIds.clear();
    s.koTriggeredThisResolve = false;
    s.finishBeatTimer = 0;
    s.pendingWinner = null;
    s.phase = 'resolving';

    setReplayTurnNumber(rec.turn);
    setResolveTime(0);
    setPlayerHp(rec.result.frames[0]?.player.hp ?? s.playerUnit.hp);
    setPlayerGhostHp(rec.result.frames[0]?.player.hp ?? s.playerUnit.hp);
    setEnemyHp(rec.result.frames[0]?.enemy.hp ?? s.enemyUnit.hp);
    setEnemyGhostHp(rec.result.frames[0]?.enemy.hp ?? s.enemyUnit.hp);
  }, []);

  /** リプレイ再生速度の変更（0.5 / 1 / 2）。次フレームから即時反映される */
  const changeReplaySpeed = useCallback((speed: number) => {
    simRef.current.replaySpeed = speed;
    setReplaySpeed(speed);
  }, []);

  const handleRestart = useCallback(() => {
    if (simRef.current.activePuzzle && activePuzzleIndex !== null) {
      startPuzzle(activePuzzleIndex);
    } else if (simRef.current.gauntletStage !== null) {
      startSurvival();
    } else {
      startBattle();
    }
  }, [activePuzzleIndex, startBattle, startPuzzle, startSurvival]);

  const handleBackToTitle = useCallback(() => {
    const s = simRef.current;
    s.activePuzzle = null;
    s.gauntletStage = null;
    s.opponentMode = opponentMode;
    s.cpuDifficulty = cpuDifficulty;
    s.playerLoadout = [...playerLoadout];
    s.playerUltId = playerUltId;
    s.enemyLoadout = [...activeOpponentLoadout];
    s.enemyUltId = activeOpponentUltId;
    s.isReplayMode = false;
    s.matchReplayHistory = [];
    s.replayIndex = 0;
    setActivePuzzleIndex(null);
    setPuzzleOutcome(null);
    setGauntletStage(null);
    setSurvivalStageCleared(false);
    setHasLastReplay(false);
    setIsReplaying(false);
    setReplayTurnNumber(null);
    setReplayTotalTurns(0);
    setReplayTurns([]);
    setMatchStats(null);
    setMatchHighlights(null);
    setShowHelp(false);
    setScreenState('title');
  }, [
    opponentMode,
    cpuDifficulty,
    playerLoadout,
    playerUltId,
    activeOpponentLoadout,
    activeOpponentUltId,
  ]);

  const swapRoleSkill = (prev: CoreSkillId[], id: CoreSkillId): CoreSkillId[] => {
    if (prev.includes(id)) return prev;
    const role = SKILLS[id].inputType;
    const other = prev.find((item) => SKILLS[item].inputType !== role);
    const swipe = role === 'swipe' ? id : other ?? 'dash_slash';
    const tap = role === 'tap' ? id : other ?? 'meteor_trap';
    return [swipe, tap];
  };

  const handleToggleSkill = useCallback((id: CoreSkillId) => {
    setPlayerLoadout((prev) => swapRoleSkill(prev, id));
  }, []);

  const handleToggleP2Skill = useCallback((id: CoreSkillId) => {
    setP2Loadout((prev) => swapRoleSkill(prev, id));
  }, []);

  const getActiveActorUnit = () => {
    const s = simRef.current;
    return s.opponentMode === 'local_pvp' && s.localPlotStage === 'p2_plot'
      ? s.enemyUnit
      : s.playerUnit;
  };

  const handleUndo = useCallback(() => {
    const s = simRef.current;
    if (s.phase !== 'plot' || s.plottedActions.length === 0) return;
    const next = s.plottedActions.slice(0, -1);
    s.plottedActions = next;
    s.plotDirty = true;
    setPlottedActions(next);
    setPreviewTime(null);
    soundEngine.playUndo();
    triggerHaptic(8);
  }, []);

  const handleRemoveAction = useCallback((idx: number) => {
    const s = simRef.current;
    if (s.phase !== 'plot') return;
    const actorUnit = getActiveActorUnit();
    const filtered = s.plottedActions.filter((_, i) => i !== idx);
    const rechained = rechainPlottedActions(actorUnit, filtered, MAX_INK);
    s.plottedActions = rechained;
    s.plotDirty = true;
    setPlottedActions(rechained);
    setPreviewTime(null);
    soundEngine.playUndo();
    triggerHaptic(8);
  }, []);

  const handleClear = useCallback(() => {
    const s = simRef.current;
    if (s.phase !== 'plot' || s.plottedActions.length === 0) return;
    s.plottedActions = [];
    s.plotDirty = true;
    setPlottedActions([]);
    setPreviewTime(null);
    soundEngine.playUndo();
    triggerHaptic([8, 30, 8]);
  }, []);

  const handleCycleDelay = useCallback(() => {
    const s = simRef.current;
    if (s.phase !== 'plot' || s.plottedActions.length >= MAX_AP) return;
    const cursor = getPlannedCursorState(
      getActiveActorUnit(),
      s.plottedActions
    );
    setPendingDelay((prev) => {
      const candidate = Math.round((prev + 0.4) * 10) / 10;
      if (candidate > 1.2 || cursor.nextStartTime + candidate > 2.65) {
        return 0;
      }
      return candidate;
    });
    soundEngine.playPlotPlace();
    triggerHaptic(6);
  }, []);

  const startP2Plot = useCallback(() => {
    const s = simRef.current;
    if (s.opponentMode !== 'local_pvp' || s.localPlotStage !== 'handoff') return;
    s.localPlotStage = 'p2_plot';
    s.plottedActions = [];
    s.pendingDelay = 0;
    s.hoverPos = null;
    s.plotDirty = true;
    const firstP2 = s.enemyLoadout[0] ?? 'dash_slash';
    s.selectedSkillId = firstP2;
    s.activeDraftSkillId = firstP2;
    setLocalPlotStage('p2_plot');
    setPlottedActions([]);
    setPendingDelay(0);
    setPreviewTime(null);
    setPlotTimerSeconds(15);
    setSelectedSkillId(firstP2);
    soundEngine.playPlotPlace();
  }, []);

  const executeTurn = useCallback(() => {
    const s = simRef.current;
    if (s.screenState !== 'playing' || s.phase !== 'plot') return;
    triggerHaptic(14);
    setCoachSeen((seen) => {
      if (!seen) saveCoachSeen();
      return true;
    });

    if (s.ultHoldTimerId !== null) {
      window.clearTimeout(s.ultHoldTimerId);
      s.ultHoldTimerId = null;
    }
    s.isDragging = false;
    s.hasMovedSwipe = false;
    s.dragStartWorld = null;
    s.ultHoldStartAt = null;
    s.ultHoldArmed = false;
    s.hoverPos = null;
    s.rawDragPoints = [];
    s.draftPreviewPoints = [];
    s.previewTime = null;
    setPreviewTime(null);

    // Local 2P Pass & Play: P1 hands off to P2 before simulating!
    if (s.opponentMode === 'local_pvp' && s.localPlotStage === 'p1_plot') {
      s.p1StashedActions = [...s.plottedActions];
      s.plottedActions = [];
      s.localPlotStage = 'handoff';
      s.pendingDelay = 0;
      s.plotDirty = true;
      setPlottedActions([]);
      setPendingDelay(0);
      setLocalPlotStage('handoff');
      soundEngine.playExecute();
      return;
    }

    if (s.opponentMode === 'local_pvp' && s.localPlotStage === 'handoff') {
      return;
    }

    const p1Actions =
      s.opponentMode === 'local_pvp' && !s.activePuzzle
        ? s.p1StashedActions
        : s.plottedActions;
    const p2Actions = s.activePuzzle
      ? s.activePuzzle.enemyActions.map((a) => ({
          ...a,
          points: a.points.map((pt) => ({ ...pt })),
        }))
      : s.opponentMode === 'local_pvp'
        ? s.plottedActions
        : generateCpuActions({
            turn: s.turn,
            mode: s.opponentMode,
            difficulty: s.cpuDifficulty,
            enemy: s.enemyUnit,
            player: s.playerUnit,
            enemyLoadout: s.enemyLoadout,
            enemyUltCharge: s.enemyUltCharge,
            enemyUltId: s.enemyUltId,
            lastPlayerActions: s.lastPlayerActions,
          });

    const result = simulateTurn({
      turn: s.turn,
      playerStart: s.playerUnit,
      enemyStart: s.enemyUnit,
      playerActions: p1Actions,
      enemyActions: p2Actions,
    });

    s.isReplayMode = false;
    s.activeTurnResult = result;
    s.activePlayerActions = p1Actions;
    s.activeEnemyActions = p2Actions;
    s.resolveElapsed = 0;
    s.triggeredEventIds.clear();
    s.koTriggeredThisResolve = false;
    s.finishBeatTimer = 0;
    s.pendingWinner = null;
    s.phase = 'resolving';
    setIsReplaying(false);
    setPhase('resolving');
    setResolveTime(0);
    soundEngine.playExecute();
  }, []);

  // Plot countdown timer (when enabled)
  useEffect(() => {
    if (
      screenState !== 'playing' ||
      phase !== 'plot' ||
      localPlotStage === 'handoff' ||
      activePuzzleIndex !== null ||
      puzzleOutcome !== null ||
      !timerEnabled ||
      showHelp
    ) {
      return;
    }
    const interval = window.setInterval(() => {
      setPlotTimerSeconds((prev) => {
        if (prev === null) return 15;
        if (prev <= 1) {
          window.setTimeout(() => executeTurn(), 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [
    screenState,
    phase,
    localPlotStage,
    activePuzzleIndex,
    puzzleOutcome,
    timerEnabled,
    showHelp,
    executeTurn,
  ]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;

      if (screenState === 'title') {
        if (e.key === 'Enter' || e.key === ' ') {
          const pvpOk =
            opponentMode !== 'local_pvp' ||
            p2Loadout.length === 2;
          if (playerLoadout.length === 2 && pvpOk) {
            e.preventDefault();
            startBattle();
          }
        }
        return;
      }

      if (e.key === 'm' || e.key === 'M') {
        setMuted((prev) => {
          const next = !prev;
          soundEngine.setMuted(next);
          return next;
        });
        return;
      }

      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (showHelp) {
          setShowHelp(false);
          return;
        }
        if (simRef.current.isReplayMode && e.key === 'Escape') {
          stopReplay();
          return;
        }
        if (screenState === 'playing') {
          setScreenState('paused');
          return;
        }
        if (screenState === 'paused') {
          setScreenState('playing');
          return;
        }
      }

      if (screenState !== 'playing' || showHelp) return;

      if (simRef.current.isReplayMode) {
        if (e.key === ' ') {
          e.preventDefault();
          stopReplay();
        }
        return;
      }

      if (e.key === 'r' || e.key === 'R') {
        handleRestart();
        return;
      }

      if (phase === 'plot' && localPlotStage !== 'handoff' && puzzleOutcome === null) {
        const s = simRef.current;
        const activeLoadout =
          s.opponentMode === 'local_pvp' && s.localPlotStage === 'p2_plot'
            ? s.enemyLoadout
            : s.playerLoadout;
        const activeUlt =
          s.opponentMode === 'local_pvp' && s.localPlotStage === 'p2_plot'
            ? s.enemyUltId
            : s.playerUltId;
        const activeCharge =
          s.opponentMode === 'local_pvp' && s.localPlotStage === 'p2_plot'
            ? s.enemyUltCharge
            : s.playerUltCharge;

        if (e.key === '1' || e.key === '2') {
          const idx = Number(e.key) - 1;
          if (activeLoadout[idx]) {
            setSelectedSkillId(activeLoadout[idx]);
          }
        } else if (e.key === '3' || e.key === '4') {
          const ultAlreadyPlotted = s.plottedActions.some(
            (a) => SKILLS[a.skillId]?.isUlt
          );
          if (activeCharge >= MAX_ULT_CHARGE && !ultAlreadyPlotted) {
            setSelectedSkillId(activeUlt);
          }
        } else if (e.key === 'w' || e.key === 'W') {
          handleCycleDelay();
        } else if (e.key === 'z' || e.key === 'Z') {
          handleUndo();
        } else if (e.key === 'c' || e.key === 'C') {
          handleClear();
        } else if (e.key === ' ') {
          e.preventDefault();
          executeTurn();
        }
      }
    };

    const onBlurOrHide = () => {
      if (simRef.current.ultHoldTimerId !== null) {
        window.clearTimeout(simRef.current.ultHoldTimerId);
        simRef.current.ultHoldTimerId = null;
      }
      simRef.current.isDragging = false;
      simRef.current.hasMovedSwipe = false;
      simRef.current.dragStartWorld = null;
      simRef.current.ultHoldStartAt = null;
      simRef.current.ultHoldArmed = false;
      simRef.current.hoverPos = null;
      simRef.current.rawDragPoints = [];
      simRef.current.draftPreviewPoints = [];
      simRef.current.plotDirty = true;
      // スマホでアプリを切り替えた・画面を消したら自動で一時停止（戻ったとき急に負けていないように）
      if (
        document.visibilityState === 'hidden' &&
        simRef.current.screenState === 'playing' &&
        !simRef.current.isReplayMode
      ) {
        setScreenState('paused');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('blur', onBlurOrHide);
    document.addEventListener('visibilitychange', onBlurOrHide);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('blur', onBlurOrHide);
      document.removeEventListener('visibilitychange', onBlurOrHide);
    };
  }, [
    screenState,
    phase,
    localPlotStage,
    puzzleOutcome,
    showHelp,
    opponentMode,
    playerLoadout,
    p2Loadout,
    startBattle,
    handleRestart,
    stopReplay,
    handleCycleDelay,
    handleUndo,
    handleClear,
    executeTurn,
  ]);

  // Responsive square canvas sizing via ResizeObserver
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const updateSize = () => {
      const cs = window.getComputedStyle(container);
      const padX =
        (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
      const padY =
        (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
      const rect = container.getBoundingClientRect();
      const availW = Math.max(0, rect.width - padX);
      const availH = Math.max(0, rect.height - padY);
      const size = Math.max(200, Math.floor(Math.min(availW, availH)));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.style.width = `${size}px`;
      canvas.style.height = `${size}px`;
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
      simRef.current.canvasCssSize = size;
      // 盤が小さい（スマホ）ほど盤上の文字を相対的に大きくし、画面上で約10px以上を保つ
      setCanvasTextScale((VIEW_SIZE / size) * 1.05);
      simRef.current.plotDirty = true;
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);
    return () => ro.disconnect();
  }, []);

  // Main 60Hz Canvas render + simulation loop (mounted once)
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let titleElapsed = 0;
    let hudSyncAcc = 0;

    const handleCombatSounds = (events: CombatEvent[]) => {
      for (const ev of events) {
        if (ev.kind === 'hit') soundEngine.playHit();
        else if (ev.kind === 'clash') soundEngine.playClash();
        else if (ev.kind === 'parry') soundEngine.playParry();
        else if (ev.kind === 'shield_block' || ev.kind === 'shield_break') {
          soundEngine.playShieldBlock();
        } else if (ev.kind === 'dodge') soundEngine.playDodge();
        else if (
          ev.kind === 'trap_explode' ||
          ev.kind === 'ult_explode' ||
          ev.kind === 'decoy_trigger'
        ) {
          soundEngine.playExplosion();
        } else if (ev.kind === 'gravity_pull') {
          soundEngine.playGravityPull();
        } else if (ev.kind === 'shockwave_burst') {
          soundEngine.playShockwave();
        } else if (ev.kind === 'cross_slash_burst') {
          soundEngine.playCrossSlash();
        } else if (ev.kind === 'chrono_deploy') {
          soundEngine.playChrono();
        } else if (ev.kind === 'hook_pull') {
          soundEngine.playHook();
        }
      }
    };

    const tick = (now: number) => {
      const rawDt = (now - lastTs) / 1000;
      lastTs = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      const s = simRef.current;
      const vfx = vfxRef.current;

      if (canvas && ctx) {
        const dpr = canvas.width / (s.canvasCssSize || 1);
        const scale = (s.canvasCssSize / VIEW_SIZE) * dpr;
        ctx.setTransform(scale, 0, 0, scale, -VIEW_INSET * scale, -VIEW_INSET * scale);

        if (s.screenState === 'title') {
          titleElapsed += dt;
          renderTitleBackdrop(ctx, titleElapsed);
        } else if (s.phase === 'plot') {
          const hadVfx = vfx.hasActive();
          if (hadVfx) vfx.update(dt);
          if (s.plotDirty || hadVfx || s.isDragging || isArenaShrinkAnimating()) {
            s.plotDirty = false;
            const isLocalPvp = s.opponentMode === 'local_pvp';
            const isP2 = isLocalPvp && s.localPlotStage === 'p2_plot';
            const activeSide: 'player' | 'enemy' = isP2 ? 'enemy' : 'player';
            const actorUnit = isP2 ? s.enemyUnit : s.playerUnit;
            const oppUnit = isP2 ? s.playerUnit : s.enemyUnit;
            const activeLoadout = isP2 ? s.enemyLoadout : s.playerLoadout;
            const lastOppActions = s.activePuzzle
              ? s.activePuzzle.enemyActions
              : isP2
                ? s.lastPlayerActions
                : s.lastEnemyActions;

            const activeUltId = isP2 ? s.enemyUltId : s.playerUltId;
            const cursor = getPlannedCursorState(actorUnit, s.plottedActions);
            const canPlotMore = s.plottedActions.length < MAX_AP;

            const ultHoldProgress =
              s.isDragging &&
              !s.hasMovedSwipe &&
              !s.ultHoldArmed &&
              s.ultHoldStartAt !== null
                ? Math.min(1, (now - s.ultHoldStartAt) / ULT_HOLD_MS)
                : 0;

            let hoverSkillId: SkillId | null = null;
            if (s.hoverPos && canPlotMore && s.localPlotStage !== 'handoff') {
              if (SKILLS[s.selectedSkillId]?.isUlt || s.ultHoldArmed) {
                hoverSkillId = activeUltId;
              } else if (s.smartGesture) {
                hoverSkillId =
                  activeLoadout.find((id) => SKILLS[id].inputType === 'tap') ??
                  s.selectedSkillId;
              }
            }

            renderPlotScene({
              ctx,
              turn: s.turn,
              player: s.playerUnit,
              enemy: s.enemyUnit,
              activeSide,
              isLocalPvp,
              playerUltReady: s.playerUltCharge >= MAX_ULT_CHARGE,
              enemyUltReady: s.enemyUltCharge >= MAX_ULT_CHARGE,
              activeUltId,
              ultHoldProgress,
              ultHoldPos: s.dragStartWorld,
              ultHoldArmed: s.ultHoldArmed,
              plottedActions: s.plottedActions,
              lastOpponentActions: lastOppActions,
              isPuzzlePreview: Boolean(s.activePuzzle),
              playerSkin: s.playerSkin,
              draftPoints: s.draftPreviewPoints,
              selectedSkillId: s.selectedSkillId,
              activeDraftSkillId: s.activeDraftSkillId,
              anchorPos: cursor.anchorPos,
              smartEnabled: s.smartGesture,
              canPlotMore,
              hoverPos: s.hoverPos,
              hoverSkillId,
              previewTime: s.previewTime,
              showShieldRange:
                canPlotMore &&
                s.localPlotStage !== 'handoff' &&
                !s.ultHoldArmed &&
                (activeLoadout.includes('energy_shield') ||
                  s.activeDraftSkillId === 'energy_shield'),
              vfx,
            });
          }
        } else if (s.phase === 'resolving' && s.activeTurnResult) {
          // リプレイ中は再生速度を dt に掛けて反映する（通常再生は等倍）
          const replayDt = s.isReplayMode ? dt * s.replaySpeed : dt;
          vfx.update(replayDt);
          const result = s.activeTurnResult;
          const isLocalPvp = !s.activePuzzle && s.opponentMode === 'local_pvp';
          const renderTurn =
            s.isReplayMode && s.matchReplayHistory[s.replayIndex]
              ? s.matchReplayHistory[s.replayIndex].turn
              : s.turn;

          if (s.pendingWinner !== null) {
            s.finishBeatTimer += replayDt;
            const lastFrame = result.frames[result.frames.length - 1];
            renderResolutionScene({
              ctx,
              turn: renderTurn,
              frame: lastFrame,
              isLocalPvp,
              playerActions: s.activePlayerActions,
              enemyActions: s.activeEnemyActions,
              playerSkin: s.playerSkin,
              vfx,
            });
            if (s.finishBeatTimer >= 0.45 && s.screenState === 'playing') {
              if (s.activePuzzle) {
                const cleared =
                  result.finalEnemy.hp <= 0 && result.finalPlayer.hp > 0;
                if (cleared) soundEngine.playVictory();
                else soundEngine.playDefeat();
                s.phase = 'plot';
                s.activeTurnResult = null;
                setPhase('plot');
                setPuzzleOutcome(cleared ? 'cleared' : 'failed');
              } else if (
                s.gauntletStage !== null &&
                s.pendingWinner === 'player' &&
                s.gauntletStage < s.gauntletTotal
              ) {
                soundEngine.playVictory();
                s.phase = 'plot';
                s.activeTurnResult = null;
                setPhase('plot');
                setSurvivalStageCleared(true);
              } else {
                s.stats.winner = s.pendingWinner;
                if (s.gauntletStage !== null) {
                  s.stats.gauntletStage = s.gauntletStage;
                  s.stats.gauntletTotal = s.gauntletTotal;
                }
                s.stats.badges = computeMatchBadges({
                  stats: s.stats,
                  playerHp: s.playerUnit.hp,
                  lastEvents: result.events,
                  gravityPullCount: s.gravityPullCount,
                  usedUltInFinalTurn: s.activePlayerActions.some(
                    (a) => SKILLS[a.skillId]?.isUlt
                  ),
                });
                if (s.pendingWinner === 'player') soundEngine.playVictory();
                else soundEngine.playDefeat();
                s.phase = 'plot';
                s.activeTurnResult = null;
                setPhase('plot');
                setResolveTime(0);
                setMatchStats({ ...s.stats });
                setMatchHighlights(
                  computeMatchHighlights(s.matchReplayHistory)
                );
                setScreenState('gameover');
              }
              s.pendingWinner = null;
            }
          } else {
            if (vfx.hitstopTimer <= 0 && s.screenState === 'playing') {
              s.resolveElapsed = Math.min(
                RESOLUTION_DURATION,
                s.resolveElapsed + replayDt
              );
            }

            const frameIdx = Math.min(
              result.frames.length - 1,
              Math.floor(s.resolveElapsed * 60)
            );
            const frame = result.frames[frameIdx];

            const trailFrames = [
              frameIdx >= 8 ? result.frames[frameIdx - 8] : null,
              frameIdx >= 5 ? result.frames[frameIdx - 5] : null,
              frameIdx >= 2 ? result.frames[frameIdx - 2] : null,
            ].filter((f): f is NonNullable<typeof f> => f !== null);

            // Trigger any combat events up to current resolveElapsed
            const newlyTriggered: CombatEvent[] = [];
            for (const ev of result.events) {
              if (
                ev.time <= s.resolveElapsed &&
                !s.triggeredEventIds.has(ev.id)
              ) {
                s.triggeredEventIds.add(ev.id);
                newlyTriggered.push(ev);
                if (ev.kind === 'clash') {
                  if (!s.isReplayMode) s.stats.clashes++;
                  triggerHaptic([16, 20, 18]);
                }
                if (ev.kind === 'parry') {
                  if (!s.isReplayMode) s.stats.parries++;
                  triggerHaptic([14, 18, 22]);
                }
                if (ev.kind === 'ult_explode') {
                  triggerHaptic([20, 25, 25]);
                }
                if (ev.kind === 'dodge' && !s.isReplayMode) {
                  s.stats.dodges++;
                }
                if (
                  ev.kind === 'gravity_pull' &&
                  ev.source === 'player' &&
                  !s.isReplayMode
                ) {
                  s.gravityPullCount++;
                }
              }
            }
            if (newlyTriggered.length > 0) {
              vfx.triggerCombatEvents(newlyTriggered);
              handleCombatSounds(newlyTriggered);
            }

            // KO Finisher VFX right at lethal moment (no slow-mo, no zoom)
            if (
              !s.koTriggeredThisResolve &&
              (frame.enemy.hp <= 0 || frame.player.hp <= 0)
            ) {
              s.koTriggeredThisResolve = true;
              if (frame.enemy.hp <= 0) {
                vfx.triggerKoFinisher(
                  frame.enemy.x,
                  frame.enemy.y,
                  'K.O.!',
                  '#38BDF8'
                );
              }
              if (frame.player.hp <= 0) {
                vfx.triggerKoFinisher(
                  frame.player.x,
                  frame.player.y,
                  'K.O.!',
                  '#FB7185'
                );
              }
              soundEngine.playKoImpact();
              triggerHaptic([24, 30, 35]);
            }

            hudSyncAcc += dt;
            if (hudSyncAcc >= 0.08 || newlyTriggered.length > 0) {
              hudSyncAcc = 0;
              setResolveTime(s.resolveElapsed);
              setPlayerHp(frame.player.hp);
              setEnemyHp(frame.enemy.hp);
            }

            renderResolutionScene({
              ctx,
              turn: renderTurn,
              frame,
              trailFrames,
              isLocalPvp,
              playerActions: s.activePlayerActions,
              enemyActions: s.activeEnemyActions,
              playerSkin: s.playerSkin,
              vfx,
            });

            if (s.resolveElapsed >= RESOLUTION_DURATION) {
              if (s.isReplayMode) {
                const nextIndex = s.replayIndex + 1;
                if (nextIndex < s.matchReplayHistory.length) {
                  const nextRec = s.matchReplayHistory[nextIndex];
                  s.replayIndex = nextIndex;
                  s.activeTurnResult = nextRec.result;
                  s.activePlayerActions = nextRec.playerActions;
                  s.activeEnemyActions = nextRec.enemyActions;
                  s.resolveElapsed = 0;
                  s.triggeredEventIds.clear();
                  s.koTriggeredThisResolve = false;
                  vfxRef.current.reset();

                  const startPlayerHp =
                    nextRec.result.frames[0]?.player.hp ?? s.playerUnit.hp;
                  const startEnemyHp =
                    nextRec.result.frames[0]?.enemy.hp ?? s.enemyUnit.hp;
                  setReplayTurnNumber(nextRec.turn);
                  setResolveTime(0);
                  setPlayerHp(startPlayerHp);
                  setPlayerGhostHp(startPlayerHp);
                  setEnemyHp(startEnemyHp);
                  setEnemyGhostHp(startEnemyHp);
                } else {
                  stopReplay();
                }
              } else {
                // Append resolved turn record for full-match replay
                s.matchReplayHistory.push({
                  turn: s.turn,
                  result,
                  playerActions: s.activePlayerActions.map((a) => ({
                    ...a,
                    points: a.points.map((pt) => ({ ...pt })),
                  })),
                  enemyActions: s.activeEnemyActions.map((a) => ({
                    ...a,
                    points: a.points.map((pt) => ({ ...pt })),
                  })),
                });
                setHasLastReplay(true);

                // Finalize turn
                const dmgDealt = Math.max(
                  0,
                  s.enemyUnit.hp - result.finalEnemy.hp
                );
                const dmgTaken = Math.max(
                  0,
                  s.playerUnit.hp - result.finalPlayer.hp
                );
                s.stats.turnsPlayed += 1;
                s.stats.damageDealt += dmgDealt;
                s.stats.damageTaken += dmgTaken;

                const playerUsedUlt = s.activePlayerActions.some(
                  (a) => SKILLS[a.skillId]?.isUlt
                );
                const enemyUsedUlt = s.activeEnemyActions.some(
                  (a) => SKILLS[a.skillId]?.isUlt
                );

                if (playerUsedUlt) {
                  s.stats.ultsUsed += 1;
                  s.playerUltCharge = 0;
                } else {
                  s.playerUltCharge = Math.min(
                    MAX_ULT_CHARGE,
                    s.playerUltCharge + result.playerUltGain
                  );
                }

                if (enemyUsedUlt) {
                  s.enemyUltCharge = 0;
                } else {
                  s.enemyUltCharge = Math.min(
                    MAX_ULT_CHARGE,
                    s.enemyUltCharge + result.enemyUltGain
                  );
                }

                setPlayerUltCharge(s.playerUltCharge);
                setEnemyUltCharge(s.enemyUltCharge);

                s.playerUnit = result.finalPlayer;
                s.enemyUnit = result.finalEnemy;
                setPlayerHp(result.finalPlayer.hp);
                setEnemyHp(result.finalEnemy.hp);
                window.setTimeout(() => {
                  setPlayerGhostHp(result.finalPlayer.hp);
                  setEnemyGhostHp(result.finalEnemy.hp);
                }, 360);

                if (s.activePuzzle) {
                  const cleared =
                    result.finalEnemy.hp <= 0 && result.finalPlayer.hp > 0;
                  if (result.finalEnemy.hp <= 0 || result.finalPlayer.hp <= 0) {
                    if (!s.koTriggeredThisResolve) {
                      s.koTriggeredThisResolve = true;
                      if (result.finalEnemy.hp <= 0) {
                        vfx.triggerKoFinisher(
                          result.finalEnemy.x,
                          result.finalEnemy.y,
                          'K.O.!',
                          '#38BDF8'
                        );
                      }
                      if (result.finalPlayer.hp <= 0) {
                        vfx.triggerKoFinisher(
                          result.finalPlayer.x,
                          result.finalPlayer.y,
                          'K.O.!',
                          '#FB7185'
                        );
                      }
                      soundEngine.playKoImpact();
                    }
                    s.pendingWinner = cleared ? 'player' : 'enemy';
                    s.finishBeatTimer = 0;
                  } else {
                    soundEngine.playDefeat();
                    s.phase = 'plot';
                    s.activeTurnResult = null;
                    setPhase('plot');
                    setResolveTime(0);
                    setPuzzleOutcome('failed');
                  }
                } else if (result.winner !== null) {
                  if (!s.koTriggeredThisResolve) {
                    s.koTriggeredThisResolve = true;
                    if (result.finalEnemy.hp <= 0) {
                      vfx.triggerKoFinisher(
                        result.finalEnemy.x,
                        result.finalEnemy.y,
                        'K.O.!',
                        '#38BDF8'
                      );
                    }
                    if (result.finalPlayer.hp <= 0) {
                      vfx.triggerKoFinisher(
                        result.finalPlayer.x,
                        result.finalPlayer.y,
                        'K.O.!',
                        '#FB7185'
                      );
                    }
                    soundEngine.playKoImpact();
                  }
                  s.pendingWinner = result.winner;
                  s.finishBeatTimer = 0;
                } else {
                  const nextTurn = s.turn + 1;
                  s.turn = nextTurn;
                  s.phase = 'plot';
                  s.localPlotStage = 'p1_plot';
                  s.lastPlayerActions = s.activePlayerActions;
                  s.lastEnemyActions = s.activeEnemyActions;
                  s.plottedActions = [];
                  s.p1StashedActions = [];
                  s.pendingDelay = 0;
                  s.activeTurnResult = null;
                  s.plotDirty = true;
                  const fallback = s.playerLoadout[0] ?? 'dash_slash';
                  s.selectedSkillId = fallback;
                  s.activeDraftSkillId = fallback;
                  setSelectedSkillId(fallback);
                  setTurn(nextTurn);
                  setPhase('plot');
                  setLocalPlotStage('p1_plot');
                  setLastPlayerActions(s.activePlayerActions);
                  setLastEnemyActions(s.activeEnemyActions);
                  setPlottedActions([]);
                  setPendingDelay(0);
                  setResolveTime(0);
                  setPlotTimerSeconds(15);
                }
              }
            }
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [stopReplay]);

  // Pointer mapping helper
  const screenToWorld = (clientX: number, clientY: number): Vec2 => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 300, y: 300 };
    const rect = canvas.getBoundingClientRect();
    const x = VIEW_INSET + ((clientX - rect.left) / (rect.width || 1)) * VIEW_SIZE;
    const y = VIEW_INSET + ((clientY - rect.top) / (rect.height || 1)) * VIEW_SIZE;
    return clampToArena({ x, y }, 8);
  };

  const getActivePlotContext = () => {
    const s = simRef.current;
    const isP2 =
      s.opponentMode === 'local_pvp' && s.localPlotStage === 'p2_plot';
    return {
      isP2,
      actorUnit: isP2 ? s.enemyUnit : s.playerUnit,
      oppUnit: isP2 ? s.playerUnit : s.enemyUnit,
      loadout: isP2 ? s.enemyLoadout : s.playerLoadout,
      ultId: isP2 ? s.enemyUltId : s.playerUltId,
      ultCharge: isP2 ? s.enemyUltCharge : s.playerUltCharge,
    };
  };

  const commitPlottedAction = (act: PlottedAction) => {
    const s = simRef.current;
    const { loadout } = getActivePlotContext();
    const next = [...s.plottedActions, act];
    s.plottedActions = next;
    s.pendingDelay = 0;
    s.plotDirty = true;
    setPlottedActions(next);
    setPendingDelay(0);
    setPreviewTime(null);

    if (SKILLS[act.skillId]?.isUlt) {
      const fallback = loadout[0] ?? 'dash_slash';
      s.selectedSkillId = fallback;
      s.activeDraftSkillId = fallback;
      setSelectedSkillId(fallback);
    } else {
      s.selectedSkillId = act.skillId;
      s.activeDraftSkillId = act.skillId;
      setSelectedSkillId(act.skillId);
    }
    soundEngine.playPlotPlace();
    triggerHaptic(10);
  };

  const initSwipeDrag = (
    skillId: SkillId,
    startWorld: Vec2,
    currentWorld: Vec2,
    anchorPos: Vec2,
    remainingInk: number,
    startTime: number
  ): boolean => {
    const s = simRef.current;
    const skill = SKILLS[skillId];
    if (remainingInk < skill.minLength * skill.inkPerPx) return false;

    s.activeDraftSkillId = skillId;
    const anchorSkills = isAnchorOriginSwipeSkill(skillId);

    if (anchorSkills) {
      const nearAnchor = distance(startWorld, anchorPos) <= ANCHOR_NEAR_THRESHOLD;
      const offset = nearAnchor
        ? { x: 0, y: 0 }
        : {
            x: anchorPos.x - startWorld.x,
            y: anchorPos.y - startWorld.y,
          };
      s.dragAnchorOffset = offset;
      s.rawDragPoints = [
        anchorPos,
        clampToArena({
          x: currentWorld.x + offset.x,
          y: currentWorld.y + offset.y,
        }),
      ];
    } else {
      // Energy shield draws near anchorPos within SHIELD_DEPLOY_RADIUS
      s.dragAnchorOffset = { x: 0, y: 0 };
      const clampedStart = clampToArena(
        clampToRadius(startWorld, anchorPos, SHIELD_DEPLOY_RADIUS)
      );
      const clampedCurr = clampToArena(
        clampToRadius(currentWorld, anchorPos, SHIELD_DEPLOY_RADIUS)
      );
      s.rawDragPoints =
        distance(clampedStart, clampedCurr) >= 4
          ? [clampedStart, clampedCurr]
          : [clampedStart];
    }

    const previewAct = buildSwipeAction({
      id: 'preview',
      skillId,
      rawPoints: s.rawDragPoints,
      startTime,
      waitBefore: s.pendingDelay,
      remainingInk,
      anchorPos,
    });
    s.draftPreviewPoints = previewAct
      ? previewAct.points.map((p) => ({ x: p.x, y: p.y }))
      : [...s.rawDragPoints];
    s.plotDirty = true;
    return true;
  };

  const clearUltHoldTimer = () => {
    const s = simRef.current;
    if (s.ultHoldTimerId !== null) {
      window.clearTimeout(s.ultHoldTimerId);
      s.ultHoldTimerId = null;
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = simRef.current;
    if (
      s.screenState !== 'playing' ||
      s.phase !== 'plot' ||
      s.localPlotStage === 'handoff'
    ) {
      return;
    }
    if (s.plottedActions.length >= MAX_AP) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    clearUltHoldTimer();
    const worldPt = screenToWorld(e.clientX, e.clientY);
    s.hoverPos = worldPt;
    const { actorUnit, loadout, ultId, ultCharge } = getActivePlotContext();
    const cursor = getPlannedCursorState(actorUnit, s.plottedActions);
    const remainingInk = MAX_INK - cursor.usedInk;
    const effectiveStart =
      Math.round(Math.min(2.75, cursor.nextStartTime + s.pendingDelay) * 1000) /
      1000;

    // Guard against stale ULT selection if not ready or already plotted
    const ultAlreadyPlotted = s.plottedActions.some(
      (a) => SKILLS[a.skillId]?.isUlt
    );
    const ultAvailable = ultCharge >= MAX_ULT_CHARGE && !ultAlreadyPlotted;
    if (SKILLS[s.selectedSkillId]?.isUlt && !ultAvailable) {
      const fallback = loadout[0] ?? 'dash_slash';
      s.selectedSkillId = fallback;
      setSelectedSkillId(fallback);
    }

    const explicitSkill = SKILLS[s.selectedSkillId];

    // Explicitly armed ULT from HUD button: start drag immediately in ULT mode
    if (explicitSkill.isUlt && ultAvailable) {
      s.isDragging = true;
      s.hasMovedSwipe = true;
      s.ultHoldArmed = true;
      s.ultHoldStartAt = null;
      s.dragStartWorld = worldPt;
      s.activeDraftSkillId = ultId;
      if (SKILLS[ultId].inputType === 'tap') {
        s.rawDragPoints = [worldPt];
        s.draftPreviewPoints = [worldPt];
        s.plotDirty = true;
      } else {
        initSwipeDrag(
          ultId,
          worldPt,
          worldPt,
          cursor.anchorPos,
          remainingInk,
          effectiveStart
        );
      }
      return;
    }

    // Explicit manual mode (when smartGesture is OFF)
    if (!s.smartGesture) {
      if (explicitSkill.inputType === 'tap') {
        const target = isAnchorTapSkill(explicitSkill.id)
          ? cursor.anchorPos
          : worldPt;
        const act = buildTapAction({
          id: `p_t${s.turn}_${s.plottedActions.length + 1}`,
          skillId: explicitSkill.id,
          target,
          startTime: effectiveStart,
          waitBefore: s.pendingDelay,
        });
        if (act) commitPlottedAction(act);
        return;
      }

      if (
        initSwipeDrag(
          explicitSkill.id,
          worldPt,
          worldPt,
          cursor.anchorPos,
          remainingInk,
          effectiveStart
        )
      ) {
        s.isDragging = true;
        s.hasMovedSwipe = true;
        s.ultHoldArmed = false;
        s.ultHoldStartAt = null;
        s.dragStartWorld = worldPt;
      }
      return;
    }

    // Smart Gesture Mode (Tap vs Swipe vs Long-Press+Drag ULT)
    s.isDragging = true;
    s.hasMovedSwipe = false;
    s.ultHoldArmed = false;
    s.dragStartWorld = worldPt;
    s.rawDragPoints = [];
    s.draftPreviewPoints = [];
    s.ultHoldStartAt = ultAvailable ? performance.now() : null;
    s.plotDirty = true;

    if (ultAvailable) {
      s.ultHoldTimerId = window.setTimeout(() => {
        const st = simRef.current;
        if (!st.isDragging || st.hasMovedSwipe) return;
        st.ultHoldTimerId = null;
        st.ultHoldArmed = true;
        st.activeDraftSkillId = ultId;
        if (SKILLS[ultId].inputType === 'tap') {
          st.rawDragPoints = [worldPt];
          st.draftPreviewPoints = [worldPt];
        }
        st.plotDirty = true;
        triggerHaptic([14, 24, 16]);
        soundEngine.playPlotPlace();
      }, ULT_HOLD_MS);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = simRef.current;
    const worldPt = screenToWorld(e.clientX, e.clientY);
    s.hoverPos = worldPt;

    if (!s.isDragging) {
      if (
        s.screenState === 'playing' &&
        s.phase === 'plot' &&
        s.localPlotStage !== 'handoff'
      ) {
        s.plotDirty = true;
      }
      return;
    }

    const { actorUnit, oppUnit, loadout, ultId } = getActivePlotContext();
    const cursor = getPlannedCursorState(actorUnit, s.plottedActions);
    const remainingInk = MAX_INK - cursor.usedInk;
    const effectiveStart =
      Math.round(Math.min(2.75, cursor.nextStartTime + s.pendingDelay) * 1000) /
      1000;

    if (!s.hasMovedSwipe) {
      if (
        !s.dragStartWorld ||
        distance(s.dragStartWorld, worldPt) < SWIPE_THRESHOLD_WORLD
      ) {
        return;
      }
      // Pointer crossed swipe threshold: cancel ULT hold timer if not yet armed
      clearUltHoldTimer();
      s.ultHoldStartAt = null;

      if (s.ultHoldArmed) {
        s.hasMovedSwipe = true;
        s.activeDraftSkillId = ultId;
        if (SKILLS[ultId].inputType === 'tap') {
          s.rawDragPoints = [s.dragStartWorld, worldPt];
          s.draftPreviewPoints = [worldPt];
          s.plotDirty = true;
          return;
        }
        if (
          !initSwipeDrag(
            ultId,
            s.dragStartWorld,
            worldPt,
            cursor.anchorPos,
            remainingInk,
            effectiveStart
          )
        ) {
          s.isDragging = false;
          s.ultHoldArmed = false;
          s.dragStartWorld = null;
        }
        return;
      }

      const swipeSkillId = resolveSmartSkillForGesture({
        gesture: 'swipe',
        startPt: s.dragStartWorld,
        dragEndPt: worldPt,
        anchorPos: cursor.anchorPos,
        enemyPos: oppUnit,
        loadout,
        currentSelected: s.selectedSkillId,
        smartEnabled: s.smartGesture,
      });
      if (SKILLS[swipeSkillId].inputType !== 'swipe') {
        s.isDragging = false;
        s.dragStartWorld = null;
        return;
      }
      if (
        !initSwipeDrag(
          swipeSkillId,
          s.dragStartWorld,
          worldPt,
          cursor.anchorPos,
          remainingInk,
          effectiveStart
        )
      ) {
        s.isDragging = false;
        s.dragStartWorld = null;
        return;
      }
      s.hasMovedSwipe = true;
      return;
    }

    // Armed Tap ULT aims target center at pointer position
    if (
      s.ultHoldArmed &&
      SKILLS[s.activeDraftSkillId]?.isUlt &&
      SKILLS[s.activeDraftSkillId].inputType === 'tap'
    ) {
      s.rawDragPoints = [s.dragStartWorld ?? worldPt, worldPt];
      s.draftPreviewPoints = [worldPt];
      s.plotDirty = true;
      return;
    }

    const offset = s.dragAnchorOffset ?? { x: 0, y: 0 };
    const mappedRaw = clampToArena({
      x: worldPt.x + offset.x,
      y: worldPt.y + offset.y,
    });
    const mappedPt =
      s.activeDraftSkillId === 'energy_shield'
        ? clampToArena(
            clampToRadius(mappedRaw, cursor.anchorPos, SHIELD_DEPLOY_RADIUS)
          )
        : mappedRaw;

    const last = s.rawDragPoints[s.rawDragPoints.length - 1];
    if (!last || distance(last, mappedPt) >= 6) {
      s.rawDragPoints.push(mappedPt);
      const previewAct = buildSwipeAction({
        id: 'preview',
        skillId: s.activeDraftSkillId,
        rawPoints: s.rawDragPoints,
        startTime: effectiveStart,
        waitBefore: s.pendingDelay,
        remainingInk,
        anchorPos: cursor.anchorPos,
      });
      if (previewAct) {
        s.draftPreviewPoints = previewAct.points.map((p) => ({
          x: p.x,
          y: p.y,
        }));
      } else {
        s.draftPreviewPoints = [...s.rawDragPoints];
      }
      s.plotDirty = true;
    } else if (s.activeDraftSkillId === 'energy_shield') {
      // Redraw clamp tether toward hoverPos when dragging outside SHIELD_DEPLOY_RADIUS
      s.plotDirty = true;
    }
  };

  const finishDrag = () => {
    const s = simRef.current;
    clearUltHoldTimer();
    if (!s.isDragging) return;
    s.isDragging = false;

    const { isP2, actorUnit, loadout, ultId } = getActivePlotContext();
    const cursor = getPlannedCursorState(actorUnit, s.plottedActions);
    const effectiveStart =
      Math.round(Math.min(2.75, cursor.nextStartTime + s.pendingDelay) * 1000) /
      1000;
    const prefix = isP2 ? 'p2' : 'p1';

    // Handle Long-Press + Drag ULT release
    if (s.ultHoldArmed) {
      const targetPt =
        s.draftPreviewPoints[0] ?? s.dragStartWorld ?? cursor.anchorPos;
      const wasMoved = s.hasMovedSwipe;
      const dragPts = [...s.rawDragPoints];

      s.ultHoldArmed = false;
      s.ultHoldStartAt = null;
      s.hasMovedSwipe = false;
      s.dragStartWorld = null;
      s.rawDragPoints = [];
      s.draftPreviewPoints = [];
      s.plotDirty = true;

      if (SKILLS[ultId].inputType === 'tap') {
        const act = buildTapAction({
          id: `${prefix}_t${s.turn}_${s.plottedActions.length + 1}`,
          skillId: ultId,
          target: clampToArena(targetPt, 32),
          startTime: effectiveStart,
          waitBefore: s.pendingDelay,
        });
        if (act) commitPlottedAction(act);
        return;
      }

      if (wasMoved && dragPts.length >= 2) {
        const act = buildSwipeAction({
          id: `${prefix}_t${s.turn}_${s.plottedActions.length + 1}`,
          skillId: ultId,
          rawPoints: dragPts,
          startTime: effectiveStart,
          waitBefore: s.pendingDelay,
          remainingInk: MAX_INK,
        });
        if (act) commitPlottedAction(act);
      }
      return;
    }

    s.ultHoldStartAt = null;

    if (!s.hasMovedSwipe) {
      // Quick Tap resolved to equipped Tap skill
      const startPt = s.dragStartWorld ?? cursor.anchorPos;
      const tapSkillId = resolveSmartSkillForGesture({
        gesture: 'tap',
        startPt,
        anchorPos: cursor.anchorPos,
        loadout,
        currentSelected: s.selectedSkillId,
        smartEnabled: s.smartGesture,
      });

      s.dragStartWorld = null;
      s.rawDragPoints = [];
      s.draftPreviewPoints = [];
      s.plotDirty = true;

      if (SKILLS[tapSkillId].inputType === 'tap') {
        const target = isAnchorTapSkill(tapSkillId)
          ? cursor.anchorPos
          : startPt;
        const act = buildTapAction({
          id: `${prefix}_t${s.turn}_${s.plottedActions.length + 1}`,
          skillId: tapSkillId,
          target,
          startTime: effectiveStart,
          waitBefore: s.pendingDelay,
        });
        if (act) commitPlottedAction(act);
      }
      return;
    }

    const remainingInk = MAX_INK - cursor.usedInk;
    const act = buildSwipeAction({
      id: `${prefix}_t${s.turn}_${s.plottedActions.length + 1}`,
      skillId: s.activeDraftSkillId,
      rawPoints: s.rawDragPoints,
      startTime: effectiveStart,
      waitBefore: s.pendingDelay,
      remainingInk,
      anchorPos: cursor.anchorPos,
    });

    s.hasMovedSwipe = false;
    s.dragStartWorld = null;
    s.rawDragPoints = [];
    s.draftPreviewPoints = [];
    s.plotDirty = true;

    if (act) {
      commitPlottedAction(act);
    }
  };

  const handlePointerLeave = () => {
    const s = simRef.current;
    if (!s.isDragging && s.hoverPos !== null) {
      s.hoverPos = null;
      s.plotDirty = true;
    }
  };

  const isLocalPvp = activePuzzleIndex === null && opponentMode === 'local_pvp';
  const isP2Active = isLocalPvp && localPlotStage === 'p2_plot';
  const activeSide: 'player' | 'enemy' = isP2Active ? 'enemy' : 'player';
  const activeUnit = isP2Active
    ? simRef.current.enemyUnit
    : simRef.current.playerUnit;
  const cursorState = getPlannedCursorState(activeUnit, plottedActions);
  const canAddDelay = cursorState.nextStartTime + pendingDelay + 0.4 <= 2.65;
  const activePuzzleObj =
    activePuzzleIndex !== null ? getPuzzleMission(activePuzzleIndex) : null;
  const gauntletConfig =
    gauntletStage !== null ? getGauntletStageConfig(gauntletStage) : null;
  const effectiveOpponentMode: OpponentMode = activePuzzleObj
    ? 'tactical'
    : gauntletConfig
      ? gauntletConfig.mode
      : opponentMode;
  const effectiveCpuDifficulty: CpuDifficulty = activePuzzleObj
    ? 'normal'
    : gauntletConfig
      ? gauntletConfig.difficulty
      : cpuDifficulty;
  const effectiveOpponentLoadout: CoreSkillId[] = activePuzzleObj
    ? DEFAULT_ENEMY_LOADOUT
    : gauntletConfig
      ? getCpuPresetForMode(gauntletConfig.mode).loadout
      : activeOpponentLoadout;
  const reserveUltBonus = computeReserveUltBonus(plottedActions);
  const survivalNextCfg =
    gauntletStage !== null && gauntletStage < GAUNTLET_STAGES.length
      ? getGauntletStageConfig(gauntletStage + 1)
      : null;
  const survivalCarry = computeSurvivalCarryover(playerHp, playerUltCharge);

  // 初回だけ盤上に出す操作ガイド。1手目を描くと「実行」の案内に変わる
  const coachStep: 'plot' | 'execute' | null =
    !coachSeen &&
    screenState === 'playing' &&
    phase === 'plot' &&
    turn === 1 &&
    !isReplaying &&
    !showHelp &&
    localPlotStage !== 'handoff'
      ? plottedActions.length === 0
        ? 'plot'
        : 'execute'
      : null;
  const coachLoadout: SkillId[] = activePuzzleObj
    ? activePuzzleObj.playerLoadout
    : isP2Active
      ? p2Loadout
      : playerLoadout;
  const coachSwipe = coachLoadout
    .map((id) => SKILLS[id])
    .find((sk) => sk.inputType === 'swipe');
  const coachTap = coachLoadout
    .map((id) => SKILLS[id])
    .find((sk) => sk.inputType === 'tap');

  return (
    <main
      className="relative h-dvh w-screen overflow-hidden flex flex-col"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Arena Viewport Stage */}
      <div
        ref={containerRef}
        className={`flex-1 min-h-0 flex items-center justify-center ${
          screenState === 'title'
            ? 'opacity-45'
            : 'pt-[calc(var(--hud-top,82px)+4px)] pb-[calc(var(--hud-bottom,108px)+4px)] px-0 sm:px-2 land:!pt-[max(0.5rem,env(safe-area-inset-top))] land:!pb-[max(0.5rem,env(safe-area-inset-bottom))] land:!px-[calc(var(--hud-side)+1.25rem+max(env(safe-area-inset-left),env(safe-area-inset-right)))]'
        }`}
      >
        <canvas
          ref={canvasRef}
          data-testid="arena-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          onPointerLeave={handlePointerLeave}
          className="rounded-2xl touch-none cursor-crosshair block"
        />
      </div>

      {/* First-play coach (non-blocking: touches pass through to the board) */}
      {coachStep && (
        <div
          data-coach={coachStep}
          aria-live="polite"
          className={`fixed inset-x-0 z-[15] pointer-events-none flex flex-col items-center px-4 py-2 ${coachStep === 'plot' ? 'justify-start' : 'justify-end'} top-[var(--hud-top,82px)] bottom-[var(--hud-bottom,108px)] land:!top-0 land:!bottom-0`}
        >
          {coachStep === 'plot' && (
            <div aria-hidden="true" className="ks-coach-finger" />
          )}
          <div className="ks-panel-glass !bg-board-900/80 shadow-2xl px-3.5 py-2.5 w-full max-w-[340px] animate-rise">
            {coachStep === 'plot' ? (
              <div className="flex items-center justify-center gap-3 text-sm font-bold text-slate-100">
                {coachSwipe && (
                  <span className="inline-flex items-center gap-1.5">
                    <Spline aria-hidden="true" className="w-5 h-5 text-p1-soft" />
                    なぞる
                    <span style={{ color: coachSwipe.accentColor }} title={coachSwipe.name}>
                      <SkillIcon skillId={coachSwipe.id} className="w-5 h-5" />
                    </span>
                  </span>
                )}
                {coachTap && (
                  <span className="inline-flex items-center gap-1.5">
                    <Pointer aria-hidden="true" className="w-5 h-5 text-chrono-soft" />
                    タップ
                    <span style={{ color: coachTap.accentColor }} title={coachTap.name}>
                      <SkillIcon skillId={coachTap.id} className="w-5 h-5" />
                    </span>
                  </span>
                )}
              </div>
            ) : (
              <p className="flex items-center justify-center gap-1.5 text-sm font-bold text-slate-100">
                <Play aria-hidden="true" className="w-4 h-4 fill-current text-p1-soft" />
                実行で同時に動く
              </p>
            )}
          </div>
        </div>
      )}

      {/* Title Screen Overlay */}
      {screenState === 'title' && (
        <TitleScreen
          view={menuView}
          onChangeView={setMenuView}
          selectedLoadout={playerLoadout}
          onToggleSkill={handleToggleSkill}
          selectedUlt={playerUltId}
          onSelectUlt={setPlayerUltId}
          p2Loadout={p2Loadout}
          onToggleP2Skill={handleToggleP2Skill}
          p2Ult={p2UltId}
          onSelectP2Ult={setP2UltId}
          opponentMode={opponentMode}
          onChangeOpponentMode={setOpponentMode}
          cpuDifficulty={cpuDifficulty}
          onChangeCpuDifficulty={setCpuDifficulty}
          timerEnabled={timerEnabled}
          onToggleTimer={() => setTimerEnabled((v) => !v)}
          onStartBattle={startBattle}
          onStartSurvival={startSurvival}
          onStartPuzzle={startPuzzle}
          progress={progress}
          onSelectSkin={handleSelectSkin}
        />
      )}

      {/* Active Playing HUD */}
      {(screenState === 'playing' || screenState === 'paused') && (
        <BattleHud
          turn={turn}
          phase={phase}
          activeSide={activeSide}
          localPlotStage={localPlotStage}
          playerHp={playerHp}
          playerGhostHp={playerGhostHp}
          enemyHp={enemyHp}
          enemyGhostHp={enemyGhostHp}
          playerUltCharge={playerUltCharge}
          enemyUltCharge={enemyUltCharge}
          apUsed={plottedActions.length}
          inkUsed={cursorState.usedInk}
          resolveTime={resolveTime}
          plotTimerSeconds={plotTimerSeconds}
          timerEnabled={timerEnabled}
          onToggleTimer={() => {
            setTimerEnabled((prev) => {
              const next = !prev;
              if (next) setPlotTimerSeconds(15);
              return next;
            });
          }}
          pendingDelay={pendingDelay}
          canAddDelay={canAddDelay}
          onCycleDelay={handleCycleDelay}
          activeLoadout={
            activePuzzleObj
              ? activePuzzleObj.playerLoadout
              : isP2Active
                ? p2Loadout
                : playerLoadout
          }
          activeUltId={
            activePuzzleObj
              ? activePuzzleObj.playerUltId
              : isP2Active
                ? p2UltId
                : playerUltId
          }
          activeUltCharge={isP2Active ? enemyUltCharge : playerUltCharge}
          opponentLoadout={
            isP2Active ? playerLoadout : effectiveOpponentLoadout
          }
          opponentUltCharge={isP2Active ? playerUltCharge : enemyUltCharge}
          opponentMode={effectiveOpponentMode}
          cpuDifficulty={effectiveCpuDifficulty}
          plottedActions={plottedActions}
          lastOpponentActions={
            activePuzzleObj
              ? activePuzzleObj.enemyActions
              : isP2Active
                ? lastPlayerActions
                : lastEnemyActions
          }
          previewTime={previewTime}
          onChangePreviewTime={setPreviewTime}
          onRemoveAction={handleRemoveAction}
          onUndo={handleUndo}
          onClear={handleClear}
          onExecute={executeTurn}
          muted={muted}
          onToggleMute={() => {
            setMuted((prev) => {
              const next = !prev;
              soundEngine.setMuted(next);
              return next;
            });
          }}
          onOpenHelp={() => setShowHelp(true)}
          onOpenPause={() => setScreenState('paused')}
          onRestart={handleRestart}
          hasLastReplay={hasLastReplay}
          isReplaying={isReplaying}
          replayTurnNumber={replayTurnNumber}
          replayTotalTurns={replayTotalTurns}
          onStartReplay={() =>
            startReplay(activePuzzleObj ? 'puzzle' : 'plot')
          }
          onStopReplay={stopReplay}
          replaySpeed={replaySpeed}
          onChangeReplaySpeed={changeReplaySpeed}
          replayTurnNumbers={replayTurns}
          onSeekReplayTurn={seekReplayTurn}
          activePuzzle={activePuzzleObj}
          puzzleCount={PUZZLES.length}
          gauntletStage={gauntletStage}
          gauntletTotal={GAUNTLET_STAGES.length}
          reserveUltBonus={reserveUltBonus}
          coachExecute={coachStep === 'execute'}
          replayPlayerSkills={
            isReplaying
              ? simRef.current.matchReplayHistory
                  .find((rec) => rec.turn === replayTurnNumber)
                  ?.playerActions.map((a) => a.skillId) ?? []
              : []
          }
          replayEnemySkills={
            isReplaying
              ? simRef.current.matchReplayHistory
                  .find((rec) => rec.turn === replayTurnNumber)
                  ?.enemyActions.map((a) => a.skillId) ?? []
              : []
          }
        />
      )}

      {/* Local 2P Pass & Play Privacy Curtain */}
      {screenState === 'playing' &&
        phase === 'plot' &&
        isLocalPvp &&
        localPlotStage === 'handoff' && (
          <HandoffCurtain turn={turn} onStartP2Plot={startP2Plot} />
        )}

      {/* Modals */}
      {screenState === 'paused' && (
        <PauseModal
          muted={muted}
          onToggleMute={() => {
            setMuted((prev) => {
              const next = !prev;
              soundEngine.setMuted(next);
              return next;
            });
          }}
          timerEnabled={timerEnabled}
          onToggleTimer={() => {
            setTimerEnabled((prev) => {
              const next = !prev;
              if (next) setPlotTimerSeconds(15);
              return next;
            });
          }}
          onResume={() => setScreenState('playing')}
          onRestart={handleRestart}
          onBackToTitle={handleBackToTitle}
        />
      )}

      {showHelp && <HelpModal onClose={() => setShowHelp(false)} />}

      {screenState === 'playing' &&
        activePuzzleObj &&
        activePuzzleIndex !== null &&
        puzzleOutcome !== null && (
          <PuzzleResultModal
            puzzle={activePuzzleObj}
            cleared={puzzleOutcome === 'cleared'}
            playerHp={playerHp}
            enemyHp={enemyHp}
            hasNext={activePuzzleIndex < PUZZLES.length - 1}
            hasReplay={hasLastReplay}
            onNextPuzzle={() => startPuzzle(activePuzzleIndex + 1)}
            onRetryPuzzle={() => startPuzzle(activePuzzleIndex)}
            onReplay={() => startReplay('puzzle')}
            onBackToTitle={handleBackToTitle}
          />
        )}

      {screenState === 'playing' &&
        survivalStageCleared &&
        gauntletStage !== null &&
        survivalNextCfg && (
          <SurvivalStageModal
            stage={gauntletStage}
            totalStages={GAUNTLET_STAGES.length}
            playerHp={playerHp}
            nextHp={survivalCarry.nextHp}
            carriedUlt={survivalCarry.carriedUlt}
            nextStageLabel={survivalNextCfg.label}
            hasReplay={hasLastReplay}
            onNextStage={advanceSurvivalStage}
            onReplay={() => startReplay('survival')}
            onBackToTitle={handleBackToTitle}
          />
        )}

      {screenState === 'gameover' && matchStats && (
        <GameOverModal
          stats={matchStats}
          playerHp={playerHp}
          enemyHp={enemyHp}
          isLocalPvp={isLocalPvp}
          hasReplay={hasLastReplay}
          onReplay={() => startReplay('gameover')}
          highlights={matchHighlights}
          turnLog={computeTurnLog(simRef.current.matchReplayHistory)}
          onReplayFromTurn={(turnIndex) =>
            startReplay('gameover', turnIndex)
          }
          onPlayAgain={gauntletStage !== null ? startSurvival : startBattle}
          onBackToTitle={handleBackToTitle}
        />
      )}
    </main>
  );
}


