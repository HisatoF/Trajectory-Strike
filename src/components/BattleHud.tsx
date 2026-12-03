import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  MAX_AP,
  MAX_HP,
  MAX_INK,
  MAX_ULT_CHARGE,
  RESOLUTION_DURATION,
  SKILLS,
} from '../game/skills';
import {
  CoreSkillId,
  CpuDifficulty,
  LocalPlotStage,
  OpponentMode,
  PlottedAction,
  PuzzleDef,
  SkillId,
  TurnPhase,
  UltSkillId,
} from '../game/types';
import { ChevronLeft, ChevronRight, Hand, Hourglass, Play, Pointer, Spline, Square, Trash2, Undo2 } from 'lucide-react';
import { SkillIcon } from './SkillIcon';

interface BattleHudProps {
  turn: number;
  phase: TurnPhase;
  activeSide: 'player' | 'enemy';
  localPlotStage: LocalPlotStage;
  playerHp: number;
  playerGhostHp: number;
  enemyHp: number;
  enemyGhostHp: number;
  playerUltCharge: number;
  enemyUltCharge: number;
  apUsed: number;
  inkUsed: number;
  resolveTime: number;
  plotTimerSeconds: number | null;
  timerEnabled: boolean;
  onToggleTimer: () => void;
  pendingDelay: number;
  canAddDelay: boolean;
  onCycleDelay: () => void;
  activeLoadout: CoreSkillId[];
  activeUltId: UltSkillId;
  activeUltCharge: number;
  opponentLoadout: CoreSkillId[];
  opponentUltCharge: number;
  opponentMode: OpponentMode;
  cpuDifficulty: CpuDifficulty;
  plottedActions: PlottedAction[];
  lastOpponentActions: PlottedAction[];
  previewTime: number | null;
  onChangePreviewTime: (t: number | null) => void;
  onRemoveAction: (index: number) => void;
  onUndo: () => void;
  onClear: () => void;
  onExecute: () => void;
  muted: boolean;
  onToggleMute: () => void;
  onOpenHelp: () => void;
  onOpenPause: () => void;
  onRestart: () => void;
  hasLastReplay: boolean;
  isReplaying: boolean;
  replayTurnNumber?: number | null;
  replayTotalTurns?: number;
  onStartReplay: () => void;
  onStopReplay: () => void;
  /** リプレイ再生速度（0.5 / 1 / 2） */
  replaySpeed?: number;
  onChangeReplaySpeed?: (speed: number) => void;
  /** リプレイ履歴に記録されたターン番号一覧（頭出し用） */
  replayTurnNumbers?: number[];
  /** 指定インデックスのターン先頭へ頭出しする */
  onSeekReplayTurn?: (turnIndex: number) => void;
  activePuzzle: PuzzleDef | null;
  puzzleCount: number;
  gauntletStage?: number | null;
  gauntletTotal?: number;
  reserveUltBonus?: number;
  /** 初回ガイドで「実行」を指し示す */
  coachExecute?: boolean;
  /** リプレイ中のターンで両者が使った技 */
  replayPlayerSkills?: SkillId[];
  replayEnemySkills?: SkillId[];
}

export const BattleHud: React.FC<BattleHudProps> = ({
  turn,
  phase,
  activeSide,
  localPlotStage,
  playerHp,
  playerGhostHp,
  enemyHp,
  enemyGhostHp,
  apUsed,
  inkUsed,
  resolveTime,
  plotTimerSeconds,
  timerEnabled,
  pendingDelay,
  canAddDelay,
  onCycleDelay,
  activeLoadout,
  activeUltId,
  activeUltCharge,
  opponentLoadout,
  opponentUltCharge,
  opponentMode,
  plottedActions,
  lastOpponentActions,
  previewTime,
  onChangePreviewTime,
  onRemoveAction,
  onUndo,
  onClear,
  onExecute,
  onOpenHelp,
  onOpenPause,
  hasLastReplay,
  isReplaying,
  replayTurnNumber = null,
  replayTotalTurns = 0,
  onStartReplay,
  onStopReplay,
  replaySpeed = 1,
  onChangeReplaySpeed,
  replayTurnNumbers = [],
  onSeekReplayTurn,
  activePuzzle,
  gauntletStage = null,
  gauntletTotal = 3,
  reserveUltBonus = 0,
  coachExecute = false,
  replayPlayerSkills = [],
  replayEnemySkills = [],
}) => {
  // 何も描かずに「実行」を押すとターンを丸ごと失うため、0手のときだけ二度押しで確定する
  const [confirmEmptyExecute, setConfirmEmptyExecute] = useState(false);
  useEffect(() => {
    if (!confirmEmptyExecute) return;
    const id = window.setTimeout(() => setConfirmEmptyExecute(false), 2500);
    return () => window.clearTimeout(id);
  }, [confirmEmptyExecute]);
  useEffect(() => {
    setConfirmEmptyExecute(false);
  }, [plottedActions.length, phase, turn]);
  const handleExecuteTap = () => {
    if (isReplaying) {
      onStopReplay();
      return;
    }
    if (plottedActions.length === 0 && !confirmEmptyExecute) {
      setConfirmEmptyExecute(true);
      return;
    }
    setConfirmEmptyExecute(false);
    onExecute();
  };

  // 上下HUDの実際の高さを CSS 変数に書き出し、盤（canvas）がHUDと重ならない余白を取る
  const topHudRef = useRef<HTMLDivElement>(null);
  const bottomHudRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = document.documentElement;
    const measure = () => {
      const top = topHudRef.current?.getBoundingClientRect();
      const bottom = bottomHudRef.current?.getBoundingClientRect();
      if (top) root.style.setProperty('--hud-top', `${Math.ceil(top.bottom)}px`);
      if (bottom) {
        root.style.setProperty(
          '--hud-bottom',
          `${Math.ceil(window.innerHeight - bottom.top)}px`
        );
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (topHudRef.current) ro.observe(topHudRef.current);
    if (bottomHudRef.current) ro.observe(bottomHudRef.current);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
      root.style.removeProperty('--hud-top');
      root.style.removeProperty('--hud-bottom');
    };
  }, []);
  const isLocalPvp = opponentMode === 'local_pvp';
  const isP2Turn = isLocalPvp && activeSide === 'enemy';
  const apRemain = MAX_AP - apUsed;
  const inkRemain = Math.max(0, MAX_INK - inkUsed);
  const inkPct = Math.round((inkRemain / MAX_INK) * 100);

  const swipeSkillId = activeLoadout.find((id) => SKILLS[id].inputType === 'swipe');
  const tapSkillId = activeLoadout.find((id) => SKILLS[id].inputType === 'tap');
  const swipeSkill = swipeSkillId ? SKILLS[swipeSkillId] : null;
  const tapSkill = tapSkillId ? SKILLS[tapSkillId] : null;

  const ultDef = SKILLS[activeUltId];
  const ultPlottedThisTurn = plottedActions.some(
    (a) => SKILLS[a.skillId]?.isUlt
  );
  const ultReady = activeUltCharge >= MAX_ULT_CHARGE && !ultPlottedThisTurn;

  const leftTag = isLocalPvp ? '1P' : 'YOU';
  const rightTag = isLocalPvp ? '2P' : 'CPU';

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between px-2.5 sm:px-4 md:px-6 pt-[max(0.45rem,env(safe-area-inset-top))] pb-[max(0.45rem,env(safe-area-inset-bottom))] land:flex-row land:items-stretch land:gap-3 land:!pl-[max(0.5rem,env(safe-area-inset-left))] land:!pr-[max(0.5rem,env(safe-area-inset-right))]">
      {/* TOP BAR (+ replay controls). 横持ちでは盤の左に縦一列で置く */}
      <div ref={topHudRef} className="w-full flex flex-col gap-2 land:w-[var(--hud-side)] land:shrink-0 land:min-h-0 land:overflow-y-auto land:pointer-events-auto">
      {/* Match State Only (Left HP · Center Turn/Read · Right HP + 3 compact controls) */}
      <div className="w-full max-w-5xl mx-auto pointer-events-auto">
        <div className="ks-panel-glass shadow-lg px-3 py-2.5 sm:px-4 sm:py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-4 land:!flex-col land:!items-stretch land:!gap-2">
          {/* Row 1 (Mobile) / Spread (Desktop): HP Bars + Utility Buttons */}
          <div className="flex items-center justify-between gap-2.5 sm:gap-4 sm:contents land:!flex land:flex-wrap land:!gap-2">
            {/* Left HP */}
            <div className="flex-1 sm:flex-initial sm:w-[170px] min-w-0 order-1 land:!w-full land:basis-full land:!order-2">
              <div className="flex items-baseline justify-between gap-1 mb-1">
                <span className="ks-eyebrow tracking-wider text-p1 max-sm:text-xs">
                  {leftTag}
                </span>
                <span className="font-mono-num text-lg leading-none sm:text-sm sm:leading-normal font-bold text-slate-100">
                  {Math.round(playerHp)}
                  <span className="text-[11px] sm:text-[10px] text-slate-500 font-normal">/{MAX_HP}</span>
                </span>
              </div>
              <div className="relative h-3 sm:h-2 bg-board-700 rounded-sm overflow-hidden">
                <div
                  className="absolute inset-y-0 left-0 bg-chrono-soft/60 transition-all duration-500"
                  style={{ width: `${Math.max(0, (playerGhostHp / MAX_HP) * 100)}%` }}
                />
                <div
                  className="absolute inset-y-0 left-0 bg-p1 transition-all duration-150"
                  style={{ width: `${Math.max(0, (playerHp / MAX_HP) * 100)}%` }}
                />
              </div>
            </div>

            {/* Right HP */}
            <div className="flex-1 sm:flex-initial sm:w-[170px] min-w-0 order-2 sm:order-3 land:!w-full land:basis-full land:!order-3">
              <div className="flex items-baseline justify-between gap-1 mb-1">
                <span className="font-mono-num text-lg leading-none sm:text-sm sm:leading-normal font-bold text-slate-100">
                  {Math.round(enemyHp)}
                  <span className="text-[11px] sm:text-[10px] text-slate-500 font-normal">/{MAX_HP}</span>
                </span>
                <span className="ks-eyebrow tracking-wider text-p2 max-sm:text-xs">
                  {rightTag}
                </span>
              </div>
              <div className="relative h-3 sm:h-2 bg-board-700 rounded-sm overflow-hidden">
                <div
                  className="absolute inset-y-0 right-0 bg-chrono-soft/60 transition-all duration-500"
                  style={{ width: `${Math.max(0, (enemyGhostHp / MAX_HP) * 100)}%` }}
                />
                <div
                  className="absolute inset-y-0 right-0 bg-p2 transition-all duration-150"
                  style={{ width: `${Math.max(0, (enemyHp / MAX_HP) * 100)}%` }}
                />
              </div>
            </div>

            {/* Utility Controls (Max 3 crisp buttons: Replay, Help, Menu) */}
            <div className="flex items-center gap-1 shrink-0 order-3 sm:order-4 land:!order-1 land:ml-auto">
              {hasLastReplay && !activePuzzle && (
                <button
                  type="button"
                  tabIndex={-1}
                  data-replay-btn="true"
                  disabled={phase === 'resolving' && !isReplaying}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    if (isReplaying) onStopReplay();
                    else onStartReplay();
                  }}
                  aria-label={isReplaying ? 'リプレイ停止' : '最初から最後までリプレイ'}
                  title={isReplaying ? 'リプレイ停止' : '最初から最後までリプレイ'}
                  aria-pressed={isReplaying}
                  className="ks-btn ks-btn-chrono h-11 sm:h-8 px-2.5 sm:px-2 gap-1 text-[11px] !rounded-[var(--radius-chip)]"
                >
                  <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0" fill="currentColor">
                    {isReplaying ? (
                      <rect x="6" y="6" width="12" height="12" rx="1.5" />
                    ) : (
                      <polygon points="6,4 20,12 6,20" />
                    )}
                  </svg>
                  <span className="hidden md:inline whitespace-nowrap">
                    {isReplaying ? '停止' : 'リプレイ'}
                  </span>
                </button>
              )}

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenHelp();
                }}
                aria-label="ルールと技の仕様"
                title="ルール"
                className="ks-btn ks-btn-ghost ks-btn-icon max-sm:!w-11 max-sm:!h-11 font-mono-num text-sm sm:text-xs font-bold"
              >
                ?
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenPause();
                }}
                aria-label="メニュー / 一時停止 (P)"
                title="メニュー (P)"
                className="ks-btn ks-btn-ghost ks-btn-icon max-sm:!w-11 max-sm:!h-11"
              >
                <svg viewBox="0 0 24 24" className="w-5 h-5 sm:w-4 sm:h-4" fill="currentColor">
                  <rect x="6" y="5" width="4" height="14" rx="1" />
                  <rect x="14" y="5" width="4" height="14" rx="1" />
                </svg>
              </button>
            </div>
          </div>

          {/* Center Turn / Status & Quiet Opponent Read */}
          <div className="flex sm:flex-col items-center justify-between sm:justify-center gap-2 sm:gap-0.5 border-t border-board-700/70 pt-1 sm:border-t-0 sm:pt-0 min-w-0 flex-1 sm:order-2 land:!flex-col land:!items-start land:!gap-1 land:!border-t land:!pt-1.5">
            <div className="flex items-center gap-1.5 whitespace-nowrap land:flex-wrap land:gap-y-0.5">
              {gauntletStage !== null && !activePuzzle && (
                <span
                  data-gauntlet-badge="true"
                  className="font-mono-num text-[11px] font-bold text-clear-soft"
                >
                  {gauntletStage}/{gauntletTotal}戦 ·
                </span>
              )}
              <span className="font-mono-num text-sm sm:text-xs font-bold text-slate-200">
                {activePuzzle
                  ? activePuzzle.title
                  : `TURN ${isReplaying && replayTurnNumber !== null ? replayTurnNumber : turn}`}
              </span>
              {(isReplaying || phase === 'resolving' || isLocalPvp || activePuzzle) && (
              <>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span
                className={`text-sm sm:text-xs font-bold ${
                  isReplaying || phase === 'resolving'
                    ? 'text-chrono'
                    : isP2Turn
                      ? 'text-p2-soft'
                      : 'text-p1-soft'
                }`}
              >
                {isReplaying
                  ? `リプレイ${replayTotalTurns > 1 && replayTurnNumber !== null ? ` (${replayTurnNumber}/${replayTotalTurns})` : ''} ${resolveTime.toFixed(1)}s`
                  : phase === 'resolving'
                    ? `再生 ${resolveTime.toFixed(1)}s`
                    : isLocalPvp
                      ? `${isP2Turn ? '2P' : '1P'}操作`
                      : activePuzzle
                        ? activePuzzle.goalSummary
                        : ''}
              </span>
              </>
              )}
              {phase === 'plot' && timerEnabled && !activePuzzle && plotTimerSeconds !== null && (
                <span
                  data-timer-urgent={plotTimerSeconds <= 5 || undefined}
                  className={`font-mono-num text-sm sm:text-xs font-bold ${
                    plotTimerSeconds <= 5 ? 'text-danger ks-urgent' : 'text-chrono'
                  }`}
                >
                  · {plotTimerSeconds}s
                </span>
              )}
              {!activePuzzle && (isReplaying && replayTurnNumber !== null ? replayTurnNumber : turn) >= 4 && (
                <span className="text-xs sm:text-[11px] font-bold text-danger" title="外周縮小">
                  · 縮小
                </span>
              )}
            </div>

            <div className="text-xs sm:text-[11px] text-slate-400 truncate max-w-full land:whitespace-normal">
              {activePuzzle ? (
                <span className="text-chrono-soft/90">{activePuzzle.hint}</span>
              ) : isReplaying ? null : opponentMode === 'dummy' ? (
                <span>相手: 直進ダミー</span>
              ) : (
                // 相手の読み: 文字ではなく技アイコンで（前回の手順 or 装備）＋敵ULTゲージ
                <span
                  data-opponent-read="true"
                  className="inline-flex items-center gap-1.5 text-p2-soft"
                  aria-label={
                    lastOpponentActions.length > 0
                      ? `相手の前回: ${lastOpponentActions.map((a) => SKILLS[a.skillId].shortName).join('→')}`
                      : `相手の装備: ${opponentLoadout.map((id) => SKILLS[id].shortName).join('/')}`
                  }
                >
                  {(lastOpponentActions.length > 0
                    ? lastOpponentActions.map((a) => a.skillId)
                    : opponentLoadout
                  ).map((id, i, arr) => (
                    <React.Fragment key={`${id}-${i}`}>
                      <span title={SKILLS[id].name} className="inline-flex">
                        <SkillIcon skillId={id} className="w-4 h-4" />
                      </span>
                      {lastOpponentActions.length > 0 && i < arr.length - 1 && (
                        <span aria-hidden="true" className="text-slate-500">›</span>
                      )}
                    </React.Fragment>
                  ))}
                  <span
                    title="相手のULTゲージ"
                    className={`ml-1 inline-flex items-center gap-1 font-mono-num ${
                      opponentUltCharge >= MAX_ULT_CHARGE
                        ? 'text-ult-bright font-bold ks-ult-ready rounded px-1'
                        : 'text-slate-400'
                    }`}
                  >
                    <span className="relative w-8 h-1.5 rounded-full bg-board-700 overflow-hidden">
                      <span
                        className="absolute inset-y-0 left-0 bg-ult"
                        style={{ width: `${Math.min(100, opponentUltCharge)}%` }}
                      />
                    </span>
                    {opponentUltCharge >= MAX_ULT_CHARGE ? 'ULT!' : ''}
                  </span>
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      </div>

      {/* BOTTOM TACTICAL DOCK: Resources (AP/INK) + Plotted Sequence + Equipped Icons + Controls
          横持ちでは盤の右に置き、親指が届く下端に寄せる */}
      <div ref={bottomHudRef} className="w-full max-w-5xl mx-auto pointer-events-auto land:w-[var(--hud-side)] land:shrink-0 land:mx-0 land:flex land:flex-col land:justify-end land:min-h-0 land:overflow-y-auto">
        {isReplaying ? (
          // リプレイ専用ドック: 全ターンのタイムライン（押すと頭出し）＋このターンの両者の手＋操作
          <div
            data-replay-controls="true"
            className="ks-panel-glass !border-chrono/50 shadow-2xl px-3 py-3 flex flex-col gap-3"
          >
            <div className="flex items-end gap-1" role="group" aria-label="リプレイのターン頭出し">
              {replayTurnNumbers.map((t, idx) => {
                const cur = replayTurnNumbers.indexOf(replayTurnNumber ?? -1);
                const fill =
                  idx < cur ? 100 : idx === cur ? Math.min(100, (resolveTime / RESOLUTION_DURATION) * 100) : 0;
                return (
                  <button
                    key={t}
                    type="button"
                    data-replay-seek={idx}
                    aria-label={`TURN ${t}`}
                    aria-current={idx === cur || undefined}
                    disabled={!onSeekReplayTurn}
                    onClick={() => onSeekReplayTurn?.(idx)}
                    className="flex-1 min-w-0 flex flex-col items-center gap-1"
                  >
                    <span className={`font-mono-num text-[11px] font-bold ${idx === cur ? 'text-chrono' : 'text-slate-400'}`}>
                      {t}
                    </span>
                    <span className={`relative w-full h-2.5 rounded-full overflow-hidden ${idx === cur ? 'bg-board-600' : 'bg-board-700'}`}>
                      <span className="absolute inset-y-0 left-0 bg-chrono" style={{ width: `${fill}%` }} />
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-3">
              {[
                { ids: replayPlayerSkills, tone: 'p1' as const },
                { ids: replayEnemySkills, tone: 'p2' as const },
              ].map((side) => (
                <div key={side.tone} className={`flex items-center gap-1 min-w-0 ${side.tone === 'p2' ? 'justify-end' : ''}`}>
                  <span className={`w-1 h-7 rounded-full ${side.tone === 'p1' ? 'bg-p1' : 'bg-p2'}`} />
                  {side.ids.length === 0 ? (
                    <span className="text-xs text-slate-500 px-1">待機</span>
                  ) : (
                    side.ids.map((id, i) => (
                      <span
                        key={`${id}-${i}`}
                        title={SKILLS[id].name}
                        className="inline-flex w-8 h-8 items-center justify-center rounded-md bg-board-900/70 border border-board-600"
                        style={{ color: SKILLS[id].accentColor }}
                      >
                        <SkillIcon skillId={id} className="w-5 h-5" />
                      </span>
                    ))
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-replay-prev-turn="true"
                aria-label="前のターン"
                disabled={!onSeekReplayTurn || replayTurnNumbers.indexOf(replayTurnNumber ?? -1) <= 0}
                onClick={() =>
                  onSeekReplayTurn?.(Math.max(0, replayTurnNumbers.indexOf(replayTurnNumber ?? -1) - 1))
                }
                className="ks-btn ks-btn-sm ks-btn-ghost min-h-[46px] min-w-[46px]"
              >
                <ChevronLeft aria-hidden="true" className="w-5 h-5" />
              </button>
              <div className="ks-seg flex-1" role="group" aria-label="リプレイ再生速度">
                {[0.5, 1, 2].map((speed) => (
                  <button
                    key={speed}
                    type="button"
                    data-replay-speed={speed}
                    aria-pressed={replaySpeed === speed}
                    disabled={!onChangeReplaySpeed}
                    onClick={() => onChangeReplaySpeed?.(speed)}
                    className="ks-seg-item flex-1 font-mono-num font-bold min-h-[40px]"
                    data-tone="chrono"
                  >
                    ×{speed}
                  </button>
                ))}
              </div>
              <button
                type="button"
                data-replay-next-turn="true"
                aria-label="次のターン"
                disabled={
                  !onSeekReplayTurn ||
                  replayTurnNumbers.indexOf(replayTurnNumber ?? -1) >= replayTurnNumbers.length - 1
                }
                onClick={() =>
                  onSeekReplayTurn?.(
                    Math.min(replayTurnNumbers.length - 1, replayTurnNumbers.indexOf(replayTurnNumber ?? -1) + 1)
                  )
                }
                className="ks-btn ks-btn-sm ks-btn-ghost min-h-[46px] min-w-[46px]"
              >
                <ChevronRight aria-hidden="true" className="w-5 h-5" />
              </button>
              <button
                type="button"
                data-execute="true"
                onClick={onStopReplay}
                aria-label="リプレイを終える"
                className="ks-btn ks-btn-sm ks-btn-chrono-solid min-h-[46px] px-4 gap-1.5 font-bold"
              >
                <Square aria-hidden="true" className="w-4 h-4 fill-current" />
                終了
              </button>
            </div>
          </div>
        ) : (
        <div
          className={`ks-panel-glass shadow-2xl px-2.5 py-2.5 sm:px-3.5 sm:py-2.5 flex flex-col gap-2.5 sm:gap-2 ${
            isP2Turn ? '!border-p2/50' : ''
          }`}
        >
          {/* Row A: AP/INK + Planned Action Sequence + Contextual Preview/Reserve */}
          <div className="flex items-center justify-between gap-x-2 gap-y-2 min-h-[32px] sm:min-h-[28px] max-sm:flex-wrap land:flex-wrap">
            {/* Left: AP + INK */}
            <div className="flex items-center gap-2.5 shrink-0 land:basis-full land:shrink land:min-w-0">
              <div className="flex items-center gap-1" aria-label={`残りAP ${apRemain}`}>
                <span className="text-xs sm:text-[10px] font-bold text-slate-400 mr-0.5">AP</span>
                {[0, 1, 2].map((idx) => {
                  const full = idx < apRemain;
                  return (
                    <span
                      key={idx}
                      className={`w-3.5 h-3.5 sm:w-2.5 sm:h-2.5 rounded-sm transition-colors ${
                        full
                          ? isP2Turn
                            ? 'bg-p2'
                            : 'bg-p1'
                          : 'bg-board-800 border border-board-600'
                      }`}
                    />
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5 land:flex-1 land:min-w-0">
                <div className="w-14 sm:w-20 land:w-auto land:flex-1 h-2 sm:h-1.5 bg-board-700 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-100 ${
                      inkRemain < 50 ? 'bg-chrono' : 'bg-ink'
                    }`}
                    style={{ width: `${inkPct}%` }}
                  />
                </div>
                <span
                  className={`font-mono-num text-sm sm:text-[11px] font-bold ${
                    inkRemain < 50 ? 'text-chrono' : 'text-slate-300'
                  }`}
                >
                  {inkRemain}
                </span>
              </div>
            </div>

            {/* Middle: Plotted Chips OR Clean Gesture Cue */}
            <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-x-auto max-sm:order-last max-sm:basis-full max-sm:min-h-[34px] land:basis-full land:flex-wrap">
              {plottedActions.length > 0 ? (
                plottedActions.map((act, idx) => {
                  const sk = SKILLS[act.skillId];
                  return (
                    <div
                      key={act.id}
                      className="ks-chip pr-1 shrink-0 animate-rise max-sm:min-h-[34px] max-sm:text-sm"
                    >
                      <span
                        className="font-mono-num font-bold"
                        style={{ color: sk.accentColor }}
                      >
                        {idx + 1}
                      </span>
                      {act.waitBefore > 0 && (
                        <span className="font-mono-num text-[10px] text-chrono">
                          +{act.waitBefore.toFixed(1)}s
                        </span>
                      )}
                      <span
                        className="inline-flex"
                        style={{ color: sk.accentColor }}
                        title={sk.name}
                      >
                        <SkillIcon skillId={act.skillId} className="w-5 h-5 sm:w-4 sm:h-4" />
                      </span>
                      {phase === 'plot' && (
                        <button
                          type="button"
                          onClick={() => onRemoveAction(idx)}
                          aria-label={`${idx + 1}手目 ${sk.shortName} を削除`}
                          className="ml-0.5 w-5 h-5 touch:w-7 touch:h-7 touch:-my-1 rounded text-slate-400 hover:text-danger hover:bg-danger/20 font-bold cursor-pointer flex items-center justify-center"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  );
                })
              ) : (
                <span data-gesture-cue="true" className="inline-flex items-center gap-2 text-sm sm:text-[11px] text-slate-300">
                  {swipeSkill && (
                    <span
                      className="ks-chip gap-1.5 max-sm:min-h-[34px]"
                      title={`なぞる: ${swipeSkill.name}`}
                      aria-label={`なぞる: ${swipeSkill.shortName}`}
                    >
                      <Spline aria-hidden="true" className="w-4 h-4 text-slate-300" />
                      <span style={{ color: swipeSkill.accentColor }}>
                        <SkillIcon skillId={swipeSkill.id} className="w-5 h-5 sm:w-4 sm:h-4" />
                      </span>
                    </span>
                  )}
                  {tapSkill && (
                    <span
                      className="ks-chip gap-1.5 max-sm:min-h-[34px]"
                      title={`タップ: ${tapSkill.name}`}
                      aria-label={`タップ: ${tapSkill.shortName}`}
                    >
                      <Pointer aria-hidden="true" className="w-4 h-4 text-slate-300" />
                      <span style={{ color: tapSkill.accentColor }}>
                        <SkillIcon skillId={tapSkill.id} className="w-5 h-5 sm:w-4 sm:h-4" />
                      </span>
                    </span>
                  )}
                  {ultReady && (
                    <span
                      className="ks-chip gap-1.5 max-sm:min-h-[34px] !border-ult/70 ks-ult-ready"
                      title={`長押し＋なぞる: ${ultDef.name}`}
                      aria-label={`長押し: ${ultDef.shortName}`}
                    >
                      <Hand aria-hidden="true" className="w-4 h-4 text-ult-soft" />
                      <span style={{ color: ultDef.accentColor }}>
                        <SkillIcon skillId={ultDef.id} className="w-5 h-5 sm:w-4 sm:h-4" />
                      </span>
                    </span>
                  )}
                </span>
              )}
            </div>

            {/* Right: Contextual Preview Slider (only when >=1 action) or Reserve Bonus */}
            <div className="flex items-center gap-2 shrink-0 land:basis-full land:shrink land:min-w-0">
              {phase === 'plot' &&
                !isReplaying &&
                !activePuzzle &&
                !ultPlottedThisTurn &&
                activeUltCharge < MAX_ULT_CHARGE &&
                reserveUltBonus > 0 && (
                  <span
                    data-reserve-bonus="true"
                    title="未使用AP×6% + 未使用INK÷40 がターン終了時にULTへ加算"
                    className="hidden sm:inline font-mono-num text-[11px] font-medium text-ult whitespace-nowrap"
                  >
                    温存+{reserveUltBonus}%
                  </span>
                )}

              {(plottedActions.length > 0 || phase === 'resolving') && (
                <div className="flex items-center gap-1.5 land:flex-1 land:min-w-0">
                  <label
                    htmlFor="timeline-preview"
                    className="hidden sm:inline land:!hidden text-[11px] text-slate-400 whitespace-nowrap"
                  >
                    予測
                  </label>
                  <input
                    id="timeline-preview"
                    type="range"
                    aria-label="予測時刻"
                    min={0}
                    max={RESOLUTION_DURATION}
                    step={0.1}
                    disabled={phase === 'resolving'}
                    value={phase === 'resolving' ? resolveTime : previewTime ?? 0}
                    onChange={(e) => onChangePreviewTime(parseFloat(e.target.value))}
                    onPointerUp={() => {
                      if (previewTime === 0) onChangePreviewTime(null);
                    }}
                    className="w-24 sm:w-24 land:w-auto land:flex-1 land:min-w-0 h-7 sm:h-5 accent-p1 cursor-pointer disabled:opacity-40"
                  />
                  <span className="font-mono-num text-xs sm:text-[11px] w-8 sm:w-7 text-right text-slate-200">
                    {(phase === 'resolving' ? resolveTime : previewTime ?? 0).toFixed(1)}s
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Row B: Equipped Skill Indicators + Essential Controls + Execute */}
          <div className="flex items-center justify-between gap-1.5 sm:gap-2 pt-1.5 border-t border-board-700/80 land:flex-col land:!items-stretch">
            {/* Equipped Skill Icons (clean visual reference) */}
            <div
              data-loadout-icons="true"
              aria-label="装備中のスキルアイコン"
              className="flex items-center gap-1 sm:gap-1.5 shrink-0"
            >
              {activeLoadout.map((id) => {
                const sk = SKILLS[id];
                return (
                  <div
                    key={id}
                    data-equipped-skill={id}
                    title={`${sk.gestureHint}: ${sk.name} — ${sk.tacticalRole}`}
                    aria-label={`${sk.gestureHint}: ${sk.name}`}
                    className="max-sm:hidden h-11 sm:h-9 px-2.5 sm:px-2 rounded-[var(--radius-chip)] bg-board-900/90 border border-board-700 flex items-center gap-1.5 shrink-0"
                    style={{ borderColor: `${sk.accentColor}45` }}
                  >
                    <span style={{ color: sk.accentColor }}>
                      <SkillIcon skillId={id} className="w-5 h-5 sm:w-4 sm:h-4 shrink-0" />
                    </span>
                    <span className="hidden md:inline text-[11px] font-medium text-slate-200 whitespace-nowrap">
                      {sk.shortName}
                    </span>
                  </div>
                );
              })}

              {/* ULT Indicator */}
              <div
                data-equipped-ult={activeUltId}
                title={`長押し＋なぞる: ${ultDef.name} — ${ultDef.tacticalRole}`}
                aria-label={`ULT ${ultDef.name} ${ultPlottedThisTurn ? '予約済' : ultReady ? 'READY' : `${activeUltCharge}%`}`}
                data-ult-ready={ultReady || undefined}
                className={`relative overflow-hidden h-11 sm:h-9 px-2 sm:px-2 rounded-[var(--radius-chip)] border flex items-center gap-1 sm:gap-1.5 shrink-0 ${
                  ultReady
                    ? 'bg-ult-deep/75 border-ult-soft text-ult-soft ks-ult-ready'
                    : ultPlottedThisTurn
                      ? 'bg-ult-deep/50 border-ult/70 text-ult-soft'
                      : 'bg-board-900/80 border-board-700 text-slate-400'
                }`}
              >
                <div
                  className="absolute bottom-0 left-0 h-0.5 transition-all duration-300"
                  style={{
                    width: `${ultPlottedThisTurn ? 100 : Math.min(100, activeUltCharge)}%`,
                    backgroundColor: ultReady ? '#E879F9' : '#7E22CE',
                  }}
                />
                <span
                  style={{
                    color: ultReady || ultPlottedThisTurn ? ultDef.accentColor : '#64748B',
                  }}
                >
                  <SkillIcon skillId={activeUltId} className="w-5 h-5 sm:w-4 sm:h-4 shrink-0" />
                </span>
                <span
                  className={`font-mono-num text-xs sm:text-[11px] font-bold ${
                    ultReady ? 'text-ult-soft' : 'text-slate-400'
                  }`}
                >
                  {ultPlottedThisTurn ? 'SET' : ultReady ? 'READY' : `${activeUltCharge}%`}
                </span>
              </div>
            </div>

            {/* Action Buttons + Primary Execute */}
            <div className="flex items-center gap-1.5 shrink-0 max-sm:flex-1 max-sm:min-w-0 land:flex-wrap">
              <button
                type="button"
                data-delay-btn="true"
                disabled={phase === 'resolving' || apRemain <= 0 || (!canAddDelay && pendingDelay === 0)}
                onClick={onCycleDelay}
                className={`ks-btn ks-btn-sm min-h-[46px] sm:min-h-[38px] px-2.5 text-sm sm:text-xs shrink-0 land:flex-1 ${
                  pendingDelay > 0
                    ? 'bg-chrono/20 !border-chrono/70 text-chrono-soft font-bold'
                    : 'ks-btn-ghost'
                }`}
                title="次の技を0.4秒ずつ遅らせる (W)"
              >
                <Hourglass aria-hidden="true" className="w-4 h-4 shrink-0" />
                <span className="font-mono-num">
                  {pendingDelay > 0 ? `+${pendingDelay.toFixed(1)}` : '+0.4'}
                </span>
              </button>

              <button
                type="button"
                disabled={phase === 'resolving' || plottedActions.length === 0}
                onClick={onUndo}
                aria-label="1手戻す"
                title="1手戻す (Z)"
                className="ks-btn ks-btn-sm ks-btn-ghost min-h-[46px] sm:min-h-[38px] min-w-[46px] sm:min-w-[38px] px-2.5 text-sm sm:text-xs shrink-0 land:flex-1"
              >
                <Undo2 aria-hidden="true" className="w-5 h-5 sm:w-4 sm:h-4" />
              </button>

              {plottedActions.length >= 2 && (
                <button
                  type="button"
                  disabled={phase === 'resolving'}
                  onClick={onClear}
                  aria-label="全部消す"
                  title="全部消す (C)"
                  className="ks-btn ks-btn-sm ks-btn-ghost hidden sm:inline-flex min-h-[38px] shrink-0 hover:!border-danger/60 hover:!text-danger"
                >
                  <Trash2 aria-hidden="true" className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                data-execute="true"
                disabled={phase === 'resolving' && !isReplaying}
                onClick={handleExecuteTap}
                data-confirm-empty={confirmEmptyExecute || undefined}
                className={`${coachExecute ? 'ks-coach-pulse ' : ''}${confirmEmptyExecute ? '!bg-chrono !text-board-950 ' : ''}ks-btn ks-btn-sm min-h-[46px] sm:min-h-[38px] px-3 sm:px-6 text-base sm:text-sm font-bold max-sm:flex-1 shrink-0 land:basis-full land:min-h-[44px] disabled:!bg-board-700 disabled:!text-slate-400 disabled:!shadow-none disabled:!opacity-100 ${
                  isReplaying
                    ? 'ks-btn-chrono-solid'
                    : isP2Turn
                      ? 'ks-btn-p2'
                      : 'ks-btn-primary'
                }`}
              >
                {isReplaying ? (
                  'スキップ'
                ) : confirmEmptyExecute ? (
                  'もう一度で実行'
                ) : phase === 'resolving' ? (
                  '…'
                ) : (
                  <>
                    <Play aria-hidden="true" className="w-4 h-4 shrink-0 fill-current" />
                    {isLocalPvp && localPlotStage === 'p1_plot' ? '1P確定' : '実行'}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
        )}
      </div>
    </div>
  );
};
