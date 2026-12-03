import React from 'react';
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
  TurnPhase,
  UltSkillId,
} from '../game/types';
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
}) => {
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
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between px-2.5 sm:px-4 md:px-6 pt-[max(0.45rem,env(safe-area-inset-top))] pb-[max(0.45rem,env(safe-area-inset-bottom))]">
      {/* TOP BAR: Match State Only (Left HP · Center Turn/Read · Right HP + 3 compact controls) */}
      <div className="w-full max-w-5xl mx-auto pointer-events-auto">
        <div className="bg-[#0F172A]/90 backdrop-blur-md border border-slate-700/65 rounded-2xl sm:rounded-xl px-3 py-2 sm:px-4 sm:py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-4 shadow-lg">
          {/* Row 1 (Mobile) / Spread (Desktop): HP Bars + Utility Buttons */}
          <div className="flex items-center justify-between gap-2.5 sm:gap-4 sm:contents">
            {/* Left HP */}
            <div className="flex-1 sm:flex-initial sm:w-[170px] min-w-0 order-1">
              <div className="flex items-baseline justify-between gap-1 mb-1">
                <span className="text-[11px] font-bold tracking-wider text-sky-400">
                  {leftTag}
                </span>
                <span className="font-mono-num text-xs sm:text-sm font-bold text-slate-100">
                  {Math.round(playerHp)}
                  <span className="text-[10px] text-slate-500 font-normal">/{MAX_HP}</span>
                </span>
              </div>
              <div className="relative h-2 bg-slate-800 rounded-sm overflow-hidden">
                <div
                  className="absolute inset-y-0 left-0 bg-amber-300/60 transition-all duration-500"
                  style={{ width: `${Math.max(0, (playerGhostHp / MAX_HP) * 100)}%` }}
                />
                <div
                  className="absolute inset-y-0 left-0 bg-sky-400 transition-all duration-150"
                  style={{ width: `${Math.max(0, (playerHp / MAX_HP) * 100)}%` }}
                />
              </div>
            </div>

            {/* Right HP */}
            <div className="flex-1 sm:flex-initial sm:w-[170px] min-w-0 order-2 sm:order-3">
              <div className="flex items-baseline justify-between gap-1 mb-1">
                <span className="font-mono-num text-xs sm:text-sm font-bold text-slate-100">
                  {Math.round(enemyHp)}
                  <span className="text-[10px] text-slate-500 font-normal">/{MAX_HP}</span>
                </span>
                <span className="text-[11px] font-bold tracking-wider text-rose-400">
                  {rightTag}
                </span>
              </div>
              <div className="relative h-2 bg-slate-800 rounded-sm overflow-hidden">
                <div
                  className="absolute inset-y-0 right-0 bg-amber-300/60 transition-all duration-500"
                  style={{ width: `${Math.max(0, (enemyGhostHp / MAX_HP) * 100)}%` }}
                />
                <div
                  className="absolute inset-y-0 right-0 bg-rose-500 transition-all duration-150"
                  style={{ width: `${Math.max(0, (enemyHp / MAX_HP) * 100)}%` }}
                />
              </div>
            </div>

            {/* Utility Controls (Max 3 crisp buttons: Replay, Help, Menu) */}
            <div className="flex items-center gap-1 shrink-0 order-3 sm:order-4">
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
                  className={`h-8 px-2 rounded-lg border flex items-center justify-center gap-1 text-[11px] font-bold cursor-pointer active:scale-95 transition-transform duration-100 disabled:opacity-40 ${
                    isReplaying
                      ? 'bg-amber-400 text-slate-950 border-amber-300'
                      : 'bg-slate-900 border-slate-700 hover:border-amber-400/70 text-amber-300'
                  }`}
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
                className="w-8 h-8 rounded-lg bg-slate-900 border border-slate-700 hover:border-slate-500 flex items-center justify-center text-slate-300 hover:text-white font-mono-num text-xs font-bold cursor-pointer active:scale-95 transition-transform duration-100"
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
                className="w-8 h-8 rounded-lg bg-slate-900 border border-slate-700 hover:border-slate-500 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer active:scale-95 transition-transform duration-100"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
                  <rect x="6" y="5" width="4" height="14" rx="1" />
                  <rect x="14" y="5" width="4" height="14" rx="1" />
                </svg>
              </button>
            </div>
          </div>

          {/* Center Turn / Status & Quiet Opponent Read */}
          <div className="flex sm:flex-col items-center justify-between sm:justify-center gap-2 sm:gap-0.5 border-t border-slate-800/70 pt-1 sm:border-t-0 sm:pt-0 min-w-0 flex-1 sm:order-2">
            <div className="flex items-center gap-1.5 whitespace-nowrap">
              {gauntletStage !== null && !activePuzzle && (
                <span
                  data-gauntlet-badge="true"
                  className="font-mono-num text-[11px] font-bold text-emerald-300"
                >
                  {gauntletStage}/{gauntletTotal}戦 ·
                </span>
              )}
              <span className="font-mono-num text-xs font-bold text-slate-200">
                {activePuzzle
                  ? activePuzzle.title
                  : `TURN ${isReplaying && replayTurnNumber !== null ? replayTurnNumber : turn}`}
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span
                className={`text-xs font-bold ${
                  isReplaying || phase === 'resolving'
                    ? 'text-amber-300'
                    : isP2Turn
                      ? 'text-rose-300'
                      : 'text-sky-300'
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
                        : 'プロット'}
              </span>
              {phase === 'plot' && timerEnabled && !activePuzzle && plotTimerSeconds !== null && (
                <span
                  className={`font-mono-num text-xs font-bold ${
                    plotTimerSeconds <= 5 ? 'text-rose-400' : 'text-amber-300'
                  }`}
                >
                  · {plotTimerSeconds}s
                </span>
              )}
              {!activePuzzle && turn >= 4 && (
                <span className="text-[11px] font-bold text-rose-400">
                  · 外周縮小
                </span>
              )}
            </div>

            <div className="text-[10.5px] sm:text-[11px] text-slate-400 truncate max-w-full">
              {activePuzzle ? (
                <span className="text-amber-200/90">{activePuzzle.hint}</span>
              ) : opponentMode === 'dummy' ? (
                <span>相手: 直進ダミー</span>
              ) : (
                <span>
                  {lastOpponentActions.length > 0
                    ? `前回 ${lastOpponentActions.map((a) => SKILLS[a.skillId].shortName).join('→')}`
                    : `相手 ${opponentLoadout.map((id) => SKILLS[id].shortName).join('/')}`}{' '}
                  ·{' '}
                  <span
                    className={`font-mono-num ${
                      opponentUltCharge >= MAX_ULT_CHARGE
                        ? 'text-rose-300 font-bold'
                        : 'text-slate-400'
                    }`}
                  >
                    敵ULT {opponentUltCharge >= MAX_ULT_CHARGE ? 'READY' : `${opponentUltCharge}%`}
                  </span>
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Replay controls: speed change + turn seek (頭出し) */}
      {isReplaying && (
        <div
          className="w-full max-w-5xl mx-auto pointer-events-auto"
          data-replay-controls="true"
        >
          <div className="bg-[#0F172A]/95 backdrop-blur-md border border-amber-400/40 rounded-xl px-2.5 py-1.5 flex items-center gap-2 shadow-2xl">
            <button
              type="button"
              data-replay-prev-turn="true"
              disabled={!onSeekReplayTurn || replayTurnNumbers.indexOf(replayTurnNumber ?? -1) <= 0}
              onClick={() =>
                onSeekReplayTurn?.(
                  Math.max(0, replayTurnNumbers.indexOf(replayTurnNumber ?? -1) - 1)
                )
              }
              className="min-h-[36px] px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 text-xs font-bold whitespace-nowrap cursor-pointer active:scale-95 transition-transform duration-100 disabled:opacity-40"
            >
              ◀ 前のターン
            </button>
            <label className="flex items-center gap-1.5 text-[11px] text-slate-400 whitespace-nowrap">
              ターン
              <select
                data-replay-turn-select="true"
                aria-label="リプレイのターン頭出し"
                value={Math.max(0, replayTurnNumbers.indexOf(replayTurnNumber ?? -1))}
                disabled={!onSeekReplayTurn || replayTurnNumbers.length === 0}
                onChange={(e) => onSeekReplayTurn?.(Number(e.target.value))}
                className="min-h-[36px] rounded-lg bg-slate-900 border border-slate-700 text-slate-100 font-mono-num text-xs px-1.5 cursor-pointer disabled:opacity-40"
              >
                {replayTurnNumbers.map((t, idx) => (
                  <option key={t} value={idx}>
                    TURN {t}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              data-replay-next-turn="true"
              disabled={
                !onSeekReplayTurn ||
                replayTurnNumbers.indexOf(replayTurnNumber ?? -1) >=
                  replayTurnNumbers.length - 1
              }
              onClick={() =>
                onSeekReplayTurn?.(
                  Math.min(
                    replayTurnNumbers.length - 1,
                    replayTurnNumbers.indexOf(replayTurnNumber ?? -1) + 1
                  )
                )
              }
              className="min-h-[36px] px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 text-xs font-bold whitespace-nowrap cursor-pointer active:scale-95 transition-transform duration-100 disabled:opacity-40"
            >
              次のターン ▶
            </button>
            <div
              className="flex items-center gap-1 ml-auto"
              role="group"
              aria-label="リプレイ再生速度"
            >
              {[0.5, 1, 2].map((speed) => (
                <button
                  key={speed}
                  type="button"
                  data-replay-speed={speed}
                  aria-pressed={replaySpeed === speed}
                  disabled={!onChangeReplaySpeed}
                  onClick={() => onChangeReplaySpeed?.(speed)}
                  className={`min-h-[36px] px-2.5 rounded-lg border font-mono-num text-xs font-bold whitespace-nowrap cursor-pointer active:scale-95 transition-transform duration-100 disabled:opacity-40 ${
                    replaySpeed === speed
                      ? 'bg-amber-400 text-slate-950 border-amber-300'
                      : 'bg-slate-900 border-slate-700 text-slate-300'
                  }`}
                >
                  ×{speed}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM TACTICAL DOCK: Resources (AP/INK) + Plotted Sequence + Equipped Icons + Controls */}
      <div className="w-full max-w-5xl mx-auto pointer-events-auto">
        <div
          className={`bg-[#0F172A]/95 backdrop-blur-md border rounded-2xl sm:rounded-xl px-2.5 py-2 sm:px-3.5 sm:py-2.5 flex flex-col gap-2 shadow-2xl ${
            isP2Turn ? 'border-rose-500/50' : 'border-slate-700/65'
          }`}
        >
          {/* Row A: AP/INK + Planned Action Sequence + Contextual Preview/Reserve */}
          <div className="flex items-center justify-between gap-2 min-h-[28px]">
            {/* Left: AP + INK */}
            <div className="flex items-center gap-2.5 shrink-0">
              <div className="flex items-center gap-1" aria-label={`残りAP ${apRemain}`}>
                <span className="text-[10px] font-bold text-slate-400 mr-0.5">AP</span>
                {[0, 1, 2].map((idx) => {
                  const full = idx < apRemain;
                  return (
                    <span
                      key={idx}
                      className={`w-2.5 h-2.5 rounded-sm transition-colors ${
                        full
                          ? isP2Turn
                            ? 'bg-rose-400'
                            : 'bg-sky-400'
                          : 'bg-slate-800 border border-slate-700'
                      }`}
                    />
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5">
                <div className="w-14 sm:w-20 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-100 ${
                      inkRemain < 50 ? 'bg-amber-400' : 'bg-cyan-400'
                    }`}
                    style={{ width: `${inkPct}%` }}
                  />
                </div>
                <span
                  className={`font-mono-num text-[11px] font-bold ${
                    inkRemain < 50 ? 'text-amber-300' : 'text-slate-300'
                  }`}
                >
                  {inkRemain}
                </span>
              </div>
            </div>

            {/* Middle: Plotted Chips OR Clean Gesture Cue */}
            <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-x-auto">
              {plottedActions.length > 0 ? (
                plottedActions.map((act, idx) => {
                  const sk = SKILLS[act.skillId];
                  return (
                    <div
                      key={act.id}
                      className="inline-flex items-center gap-1 min-h-[28px] pl-2 pr-1 rounded-lg bg-slate-900 border border-slate-700/80 text-[11px] whitespace-nowrap shrink-0"
                    >
                      <span
                        className="font-mono-num font-bold"
                        style={{ color: sk.accentColor }}
                      >
                        {idx + 1}
                      </span>
                      {act.waitBefore > 0 && (
                        <span className="font-mono-num text-[10px] text-amber-300">
                          +{act.waitBefore.toFixed(1)}s
                        </span>
                      )}
                      <span className="text-slate-100 font-medium">
                        {sk.shortName}
                      </span>
                      {phase === 'plot' && (
                        <button
                          type="button"
                          onClick={() => onRemoveAction(idx)}
                          aria-label={`${idx + 1}手目 ${sk.shortName} を削除`}
                          className="ml-0.5 w-5 h-5 rounded text-slate-400 hover:text-rose-300 hover:bg-rose-500/20 font-bold cursor-pointer flex items-center justify-center"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  );
                })
              ) : (
                <span className="text-[11px] text-slate-400 truncate">
                  {swipeSkill && (
                    <>
                      なぞる <strong style={{ color: swipeSkill.accentColor }}>{swipeSkill.shortName}</strong>
                    </>
                  )}
                  {tapSkill && (
                    <>
                      {' · '}タップ <strong style={{ color: tapSkill.accentColor }}>{tapSkill.shortName}</strong>
                    </>
                  )}
                  {ultReady && (
                    <span className="text-purple-300 font-bold">
                      {' · '}長押 {ultDef.shortName}
                    </span>
                  )}
                </span>
              )}
            </div>

            {/* Right: Contextual Preview Slider (only when >=1 action) or Reserve Bonus */}
            <div className="flex items-center gap-2 shrink-0">
              {phase === 'plot' &&
                !isReplaying &&
                !activePuzzle &&
                !ultPlottedThisTurn &&
                activeUltCharge < MAX_ULT_CHARGE &&
                reserveUltBonus > 0 && (
                  <span
                    data-reserve-bonus="true"
                    title="未使用AP×6% + 未使用INK÷40 がターン終了時にULTへ加算"
                    className="hidden sm:inline font-mono-num text-[11px] font-medium text-purple-300 whitespace-nowrap"
                  >
                    温存+{reserveUltBonus}%
                  </span>
                )}

              {(plottedActions.length > 0 || phase === 'resolving') && (
                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="timeline-preview"
                    className="hidden sm:inline text-[11px] text-slate-400 whitespace-nowrap"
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
                    onMouseUp={() => {
                      if (previewTime === 0) onChangePreviewTime(null);
                    }}
                    className="w-16 sm:w-24 h-5 accent-sky-400 cursor-pointer disabled:opacity-40"
                  />
                  <span className="font-mono-num text-[11px] w-7 text-right text-slate-200">
                    {(phase === 'resolving' ? resolveTime : previewTime ?? 0).toFixed(1)}s
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Row B: Equipped Skill Indicators + Essential Controls + Execute */}
          <div className="flex items-center justify-between gap-1.5 sm:gap-2 pt-1.5 border-t border-slate-800/80">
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
                    className="h-9 px-1.5 sm:px-2 rounded-lg bg-slate-900/90 border border-slate-800 flex items-center gap-1.5 shrink-0"
                    style={{ borderColor: `${sk.accentColor}45` }}
                  >
                    <span style={{ color: sk.accentColor }}>
                      <SkillIcon skillId={id} className="w-4 h-4 shrink-0" />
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
                className={`relative overflow-hidden h-9 px-1.5 sm:px-2 rounded-lg border flex items-center gap-1 sm:gap-1.5 shrink-0 ${
                  ultReady
                    ? 'bg-purple-950/75 border-purple-300 text-purple-100'
                    : ultPlottedThisTurn
                      ? 'bg-purple-950/50 border-purple-400/70 text-purple-200'
                      : 'bg-slate-900/80 border-slate-800 text-slate-400'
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
                  <SkillIcon skillId={activeUltId} className="w-4 h-4 shrink-0" />
                </span>
                <span
                  className={`font-mono-num text-[10.5px] sm:text-[11px] font-bold ${
                    ultReady ? 'text-purple-200' : 'text-slate-400'
                  }`}
                >
                  {ultPlottedThisTurn ? 'SET' : ultReady ? 'READY' : `${activeUltCharge}%`}
                </span>
              </div>
            </div>

            {/* Action Buttons + Primary Execute */}
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <button
                type="button"
                data-delay-btn="true"
                disabled={phase === 'resolving' || apRemain <= 0 || (!canAddDelay && pendingDelay === 0)}
                onClick={onCycleDelay}
                className={`min-h-[38px] px-2 sm:px-2.5 py-1.5 rounded-lg border text-[11px] sm:text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 ${
                  pendingDelay > 0
                    ? 'bg-amber-500/20 border-amber-400/70 text-amber-200 font-bold'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                }`}
                title="次の技を0.4秒ずつ遅らせる (W)"
              >
                {pendingDelay > 0 ? (
                  `+${pendingDelay.toFixed(1)}s`
                ) : (
                  <>
                    <span className="sm:hidden">+0.4s</span>
                    <span className="hidden sm:inline">+0.4s待機</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={phase === 'resolving' || plottedActions.length === 0}
                onClick={onUndo}
                className="min-h-[38px] px-2 sm:px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 hover:border-slate-500 text-[11px] sm:text-xs font-medium text-slate-200 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
              >
                戻す
              </button>

              {plottedActions.length >= 2 && (
                <button
                  type="button"
                  disabled={phase === 'resolving'}
                  onClick={onClear}
                  className="hidden sm:inline-flex min-h-[38px] px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 hover:border-slate-500 text-xs font-medium text-slate-300 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  消去
                </button>
              )}

              <button
                type="button"
                data-execute="true"
                disabled={phase === 'resolving' && !isReplaying}
                onClick={isReplaying ? onStopReplay : onExecute}
                className={`min-h-[38px] px-3 sm:px-6 py-1.5 rounded-lg font-bold text-xs sm:text-sm transition-all duration-100 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer ${
                  isReplaying
                    ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                    : isLocalPvp && localPlotStage === 'p1_plot'
                      ? 'bg-sky-400 hover:bg-sky-300 text-slate-950'
                      : isP2Turn
                        ? 'bg-rose-500 hover:bg-rose-400 text-white disabled:bg-slate-700 disabled:text-slate-400'
                        : 'bg-sky-400 hover:bg-sky-300 text-slate-950 disabled:bg-slate-700 disabled:text-slate-400'
                }`}
              >
                {isReplaying
                  ? 'スキップ'
                  : phase === 'resolving'
                    ? '解決中...'
                    : isLocalPvp && localPlotStage === 'p1_plot'
                      ? `1P確定 (${plottedActions.length}/${MAX_AP})`
                      : `実行 (${plottedActions.length}/${MAX_AP})`}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
