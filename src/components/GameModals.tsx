import React from 'react';
import { MatchHighlights } from '../game/highlights';
import { MatchStats, PuzzleDef } from '../game/types';

interface PauseModalProps {
  muted: boolean;
  onToggleMute: () => void;
  timerEnabled: boolean;
  onToggleTimer: () => void;
  onResume: () => void;
  onRestart: () => void;
  onBackToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  muted,
  onToggleMute,
  timerEnabled,
  onToggleTimer,
  onResume,
  onRestart,
  onBackToTitle,
}) => {
  return (
    <div
      className="fixed inset-0 z-30 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="一時停止"
    >
      <div className="w-full max-w-sm bg-[#0F172A] border border-slate-700 rounded-2xl p-6 shadow-2xl">
        <h2 className="text-xl font-bold text-slate-100 mb-1">メニュー</h2>
        <p className="text-xs text-slate-400 mb-5">
          設定の変更や対戦のリスタートを行えます。
        </p>

        <div className="grid grid-cols-2 gap-2 mb-4">
          <button
            type="button"
            onClick={onToggleMute}
            className="min-h-[42px] py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
          >
            効果音: {muted ? 'OFF' : 'ON'}
          </button>
          <button
            type="button"
            onClick={onToggleTimer}
            className="min-h-[42px] py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
          >
            制限時間: {timerEnabled ? '15秒' : 'なし'}
          </button>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full min-h-[48px] py-3 px-4 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-sm cursor-pointer active:scale-[0.98] transition-transform duration-100"
          >
            対戦に戻る
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-medium text-sm cursor-pointer active:scale-[0.98] transition-transform duration-100"
          >
            最初からやり直す
          </button>
          <button
            type="button"
            onClick={onBackToTitle}
            className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 font-medium text-sm cursor-pointer active:scale-[0.98] transition-transform duration-100"
          >
            編成画面へ戻る
          </button>
        </div>
      </div>
    </div>
  );
};

interface HelpModalProps {
  onClose: () => void;
}

export const HelpModal: React.FC<HelpModalProps> = ({ onClose }) => {
  return (
    <div
      className="fixed inset-0 z-30 bg-slate-950/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="ルールと衝突優先度"
    >
      <div className="w-full sm:max-w-lg bg-[#0F172A] border-t sm:border border-slate-700 rounded-t-3xl sm:rounded-2xl p-4 sm:p-6 pb-[max(1rem,env(safe-area-inset-bottom))] max-h-[88dvh] overflow-y-auto shadow-2xl">
        <div className="w-10 h-1 bg-slate-700 rounded-full mx-auto mb-2.5 sm:hidden" />
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base sm:text-lg font-bold text-slate-100">
            自由空間バトルのルール
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer active:scale-[0.98] transition-transform duration-100"
          >
            閉じる
          </button>
        </div>

        <div className="space-y-2.5 sm:space-y-3.5 text-xs sm:text-sm text-slate-300 leading-snug sm:leading-relaxed">
          <div>
            <h3 className="font-bold text-sky-400 mb-0.5">1. 誤爆ゼロの3大ジェスチャー（2技＋ULT）</h3>
            <p>
              <strong>タップ＝タップ技（6種）</strong>、<strong>なぞる＝なぞる技（8種）</strong>、<strong>長押し＋なぞる（100%時）＝ULT（4種）</strong>が発動します。
            </p>
          </div>
          <div>
            <h3 className="font-bold text-amber-300 mb-0.5">2. パリィの隙・状態＆空間干渉</h3>
            <p>
              パリィ（0.65s）は<strong>近接突進のみ反撃</strong>（終了後0.3s隙あり）。衝撃波・重力・時間減速・フックなどの空間技はパリィを無視して位置や弾速を崩します。ステップ回避はすり抜け成功で<strong>ULT大幅増加＋次撃+8 DMG強化</strong>を得ます。
            </p>
          </div>
          <div>
            <h3 className="font-bold text-purple-300 mb-0.5">3. ULT加速（温存ボーナス）＆ 盾制限</h3>
            <p>
              未使用AP（+6%/AP）と残インク（+1%/40）でULT獲得増加。エネ盾は自機から半径115以内のみ展開可能で、ULT突進系は盾を破壊します。
            </p>
          </div>
          <div>
            <h3 className="font-bold text-rose-400 mb-0.5">4. 外周エリア縮小</h3>
            <p>
              4ターン目以降に安全地帯が縮小。ターン終了時に圏外だと <span className="font-mono-num font-bold text-rose-300">10 DMG</span> を受けます。
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

interface HandoffCurtainProps {
  turn: number;
  onStartP2Plot: () => void;
}

export const HandoffCurtain: React.FC<HandoffCurtainProps> = ({
  turn,
  onStartP2Plot,
}) => {
  return (
    <div
      className="fixed inset-0 z-30 bg-[#0B111B] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="2Pへの交代画面"
    >
      <div className="w-full max-w-md bg-[#0F172A] border border-rose-500/50 rounded-2xl p-6 text-center shadow-2xl">
        <div className="font-mono-num text-xs font-bold tracking-widest text-rose-400 mb-2">
          TURN {turn} · LOCAL 2P PASS &amp; PLAY
        </div>
        <h2 className="text-2xl font-extrabold text-slate-100 mb-2">
          2P（ROSE）のターン
        </h2>
        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed mb-6">
          1Pの軌跡は見えないように隠しています。1Pが見ない状態で端末を2Pへ渡し、プロットを開始してください。
        </p>
        <button
          type="button"
          data-start-p2="true"
          onClick={onStartP2Plot}
          className="w-full min-h-[48px] py-3.5 px-6 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-bold text-base transition-transform duration-100 active:scale-[0.98] cursor-pointer"
        >
          2P プロット開始
        </button>
      </div>
    </div>
  );
};

interface GameOverModalProps {
  stats: MatchStats;
  playerHp: number;
  enemyHp: number;
  isLocalPvp?: boolean;
  hasReplay?: boolean;
  onReplay?: () => void;
  /** ターンごとの CombatEvent ログから集計したハイライト */
  highlights?: MatchHighlights | null;
  /** ハイライトのターンからリプレイを頭出し再生する */
  onReplayFromTurn?: (turnIndex: number) => void;
  onPlayAgain: () => void;
  onBackToTitle: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  stats,
  playerHp,
  enemyHp,
  isLocalPvp = false,
  hasReplay = false,
  onReplay,
  highlights = null,
  onReplayFromTurn,
  onPlayAgain,
  onBackToTitle,
}) => {
  const isGauntletWin =
    Boolean(stats.gauntletStage) &&
    stats.gauntletStage === (stats.gauntletTotal ?? 3) &&
    stats.winner === 'player';

  const title = isLocalPvp
    ? stats.winner === 'player'
      ? '1P 勝利 — 1P WINS!'
      : stats.winner === 'draw'
        ? '引き分け — DRAW'
        : '2P 勝利 — 2P WINS!'
    : isGauntletWin
      ? '3連戦制覇 — GRAND VICTORY!'
      : stats.winner === 'player'
        ? '勝利 — VICTORY'
        : stats.winner === 'draw'
          ? '引き分け — DRAW'
          : stats.gauntletStage
            ? `STAGE ${stats.gauntletStage} 敗退 — DEFEAT`
            : '敗北 — DEFEAT';

  const subtitle = isLocalPvp
    ? stats.winner === 'draw'
      ? '双方同時にHPが尽き、相打ちとなりました。'
      : '互いの軌跡が交差する心理戦を制しました。'
    : isGauntletWin
      ? '初級・中級・上級の強敵3連戦をすべて撃破しました！'
      : stats.winner === 'player'
        ? '相手の動きを読み切り、アリーナを制圧しました。'
        : stats.winner === 'draw'
          ? '双方同時にHPが尽き、相打ちとなりました。'
          : '相手の読みに屈しました。軌跡のタイミングを見直しましょう。';

  const accentClass =
    isGauntletWin
      ? 'text-emerald-400'
      : stats.winner === 'player'
        ? 'text-sky-400'
        : stats.winner === 'draw'
          ? 'text-amber-300'
          : 'text-rose-400';

  return (
    <div
      className="fixed inset-0 z-30 bg-slate-950/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full sm:max-w-md bg-[#0F172A] border-t sm:border border-slate-700 rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] max-h-[90dvh] overflow-y-auto shadow-2xl">
        <div className="w-10 h-1 bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
        <h2 className={`text-2xl font-extrabold font-display ${accentClass}`}>
          {title}
        </h2>
        <p className="text-xs sm:text-sm text-slate-300 mt-1 mb-3">{subtitle}</p>

        {stats.badges && stats.badges.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-4 text-xs text-amber-300 font-semibold" data-match-badges="true">
            {stats.badges.map((badge, idx) => (
              <React.Fragment key={badge}>
                {idx > 0 && <span aria-hidden="true" className="text-slate-600">·</span>}
                <span>★ {badge}</span>
              </React.Fragment>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5 mb-6">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
            <div className="text-[11px] text-slate-400">経過ターン</div>
            <div className="font-mono-num text-xl font-bold text-slate-100">
              {stats.turnsPlayed}
            </div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
            <div className="text-[11px] text-slate-400">
              残りHP ({isLocalPvp ? '1P / 2P' : 'YOU / CPU'})
            </div>
            <div className="font-mono-num text-xl font-bold text-slate-100">
              {Math.round(playerHp)} / {Math.round(enemyHp)}
            </div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
            <div className="text-[11px] text-slate-400">総与ダメージ / ULT発動</div>
            <div className="font-mono-num text-xl font-bold text-sky-400">
              {stats.damageDealt} <span className="text-sm text-purple-300">({stats.ultsUsed}回)</span>
            </div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
            <div className="text-[11px] text-slate-400">相殺 / パリィ / 回避</div>
            <div className="font-mono-num text-xl font-bold text-amber-300">
              {stats.clashes} / {stats.parries} / {stats.dodges}
            </div>
          </div>
        </div>

        {highlights && (highlights.maxDamage || highlights.parryCount > 0) && (
          <div
            className="bg-slate-900 border border-slate-800 rounded-xl p-3 mb-6"
            data-match-highlights="true"
          >
            <div className="text-[11px] text-slate-400 mb-2">
              ハイライト — 対戦の振り返り
            </div>
            {highlights.maxDamage && (
              <div className="flex items-center justify-between gap-2 py-1">
                <div className="text-xs sm:text-sm text-slate-200 min-w-0">
                  <span className="font-bold text-rose-300">最大ダメージ</span>{' '}
                  <span className="font-mono-num font-bold">
                    {highlights.maxDamage.damage}
                  </span>{' '}
                  <span className="text-slate-400">
                    TURN {highlights.maxDamage.turn}
                    {highlights.maxDamage.label
                      ? ` · ${highlights.maxDamage.label}`
                      : ''}
                  </span>
                </div>
                {onReplayFromTurn && (
                  <button
                    type="button"
                    data-highlight-replay="max-damage"
                    onClick={() =>
                      onReplayFromTurn(highlights.maxDamage!.turnIndex)
                    }
                    className="shrink-0 min-h-[36px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-amber-400/50 text-amber-300 font-bold text-xs whitespace-nowrap cursor-pointer active:scale-[0.98] transition-transform duration-100"
                  >
                    このターンから再生
                  </button>
                )}
              </div>
            )}
            {highlights.parryCount > 0 && (
              <div className="py-1">
                <div className="text-xs sm:text-sm text-slate-200">
                  <span className="font-bold text-amber-300">パリィ成功</span>{' '}
                  <span className="font-mono-num font-bold">
                    {highlights.parryCount}回
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {highlights.parries.map((parry) => (
                    <button
                      key={parry.eventId}
                      type="button"
                      data-highlight-replay="parry"
                      disabled={!onReplayFromTurn}
                      onClick={() => onReplayFromTurn?.(parry.turnIndex)}
                      className="min-h-[32px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-mono-num text-xs whitespace-nowrap cursor-pointer active:scale-[0.98] transition-transform duration-100 disabled:opacity-50"
                    >
                      TURN {parry.turn}
                      {parry.label ? ` · ${parry.label}` : ''}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2">
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              data-start="true"
              onClick={onPlayAgain}
              className="flex-1 min-h-[48px] py-3 px-5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-sm whitespace-nowrap cursor-pointer active:scale-[0.98] transition-transform duration-100"
            >
              もう一度対戦
            </button>
            {hasReplay && onReplay && (
              <button
                type="button"
                data-gameover-replay="true"
                onClick={onReplay}
                className="min-h-[48px] py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-amber-400/50 text-amber-300 font-bold text-sm whitespace-nowrap cursor-pointer active:scale-[0.98] transition-transform duration-100"
              >
                全ターンリプレイ
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onBackToTitle}
            className="min-h-[44px] py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 font-medium text-sm whitespace-nowrap cursor-pointer active:scale-[0.98] transition-transform duration-100"
          >
            編成へ戻る
          </button>
        </div>
      </div>
    </div>
  );
};

interface PuzzleResultModalProps {
  puzzle: PuzzleDef;
  cleared: boolean;
  playerHp: number;
  enemyHp: number;
  hasNext: boolean;
  hasReplay: boolean;
  onNextPuzzle: () => void;
  onRetryPuzzle: () => void;
  onReplay: () => void;
  onBackToTitle: () => void;
}

export const PuzzleResultModal: React.FC<PuzzleResultModalProps> = ({
  puzzle,
  cleared,
  playerHp,
  enemyHp,
  hasNext,
  hasReplay,
  onNextPuzzle,
  onRetryPuzzle,
  onReplay,
  onBackToTitle,
}) => {
  return (
    <div
      className="fixed inset-0 z-30 bg-slate-950/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={cleared ? '課題クリア' : 'リトライ'}
    >
      <div className="w-full sm:max-w-md bg-[#0F172A] border-t sm:border border-slate-700 rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl">
        <div className="w-10 h-1 bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
        <div className="text-xs font-bold text-amber-300 mb-1">{puzzle.title}</div>
        <h2
          className={`text-2xl font-extrabold font-display ${
            cleared ? 'text-emerald-400' : 'text-rose-400'
          }`}
        >
          {cleared ? 'CLEAR — 課題達成！' : 'FAILED — もう一度挑戦'}
        </h2>
        <p className="text-xs sm:text-sm text-slate-300 mt-1 mb-4">
          {cleared
            ? '完璧なタイミングと軌跡で相手を撃破しました。'
            : `残りHP YOU ${Math.round(playerHp)} / 相手 ${Math.round(enemyHp)}。ヒント: ${puzzle.hint}`}
        </p>

        <div className="flex flex-col gap-2">
          <div className="flex flex-col sm:flex-row gap-2">
            {cleared && hasNext ? (
              <button
                type="button"
                data-next-puzzle="true"
                onClick={onNextPuzzle}
                className="flex-1 min-h-[48px] py-3 px-5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-sm whitespace-nowrap cursor-pointer active:scale-[0.98] transition-transform duration-100"
              >
                次の課題へ
              </button>
            ) : (
              <button
                type="button"
                onClick={onRetryPuzzle}
                className="flex-1 min-h-[48px] py-3 px-5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-sm whitespace-nowrap cursor-pointer active:scale-[0.98] transition-transform duration-100"
              >
                {cleared ? 'もう1回解く' : 'やり直す'}
              </button>
            )}
            {hasReplay && (
              <button
                type="button"
                onClick={onReplay}
                className="min-h-[48px] py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-amber-400/50 text-amber-300 font-bold text-sm whitespace-nowrap cursor-pointer active:scale-[0.98] transition-transform duration-100"
              >
                リプレイを見る
              </button>
            )}
          </div>
          {cleared && hasNext && (
            <button
              type="button"
              onClick={onRetryPuzzle}
              className="min-h-[44px] py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-medium text-sm whitespace-nowrap cursor-pointer active:scale-[0.98] transition-transform duration-100"
            >
              この課題をもう一度
            </button>
          )}
          <button
            type="button"
            onClick={onBackToTitle}
            className="min-h-[44px] py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 font-medium text-sm whitespace-nowrap cursor-pointer active:scale-[0.98] transition-transform duration-100"
          >
            編成画面へ戻る
          </button>
        </div>
      </div>
    </div>
  );
};

interface SurvivalStageModalProps {
  stage: number;
  totalStages: number;
  playerHp: number;
  nextHp: number;
  carriedUlt: number;
  nextStageLabel: string;
  hasReplay: boolean;
  onNextStage: () => void;
  onReplay: () => void;
  onBackToTitle: () => void;
}

export const SurvivalStageModal: React.FC<SurvivalStageModalProps> = ({
  stage,
  totalStages,
  playerHp,
  nextHp,
  carriedUlt,
  nextStageLabel,
  hasReplay,
  onNextStage,
  onReplay,
  onBackToTitle,
}) => {
  return (
    <div
      className="fixed inset-0 z-30 bg-slate-950/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`STAGE ${stage} 突破`}
    >
      <div className="w-full sm:max-w-md bg-[#0F172A] border-t sm:border border-slate-700 rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl">
        <div className="w-10 h-1 bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
        <div className="font-mono-num text-xs font-bold text-emerald-300 mb-1">
          3連戦チャレンジ · STAGE {stage}/{totalStages} CLEAR
        </div>
        <h2 className="text-2xl font-extrabold font-display text-emerald-400">
          突破！ — 次の対戦へ
        </h2>
        <p className="text-xs sm:text-sm text-slate-300 mt-1 mb-4">
          次戦: <span className="font-bold text-slate-100">{nextStageLabel}</span>
        </p>

        <div className="grid grid-cols-2 gap-2.5 mb-5">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
            <div className="text-[11px] text-slate-400">HP回復 (+35)</div>
            <div className="font-mono-num text-lg font-bold text-emerald-300">
              {Math.round(playerHp)} → {nextHp}
            </div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
            <div className="text-[11px] text-slate-400">ULTゲージ引継</div>
            <div className="font-mono-num text-lg font-bold text-purple-300">
              {carriedUlt}%
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              data-next-stage="true"
              onClick={onNextStage}
              className="flex-1 min-h-[48px] py-3 px-5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-sm whitespace-nowrap cursor-pointer active:scale-[0.98] transition-transform duration-100"
            >
              次の相手へ（{stage + 1}/{totalStages}）
            </button>
            {hasReplay && (
              <button
                type="button"
                onClick={onReplay}
                className="min-h-[48px] py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-amber-400/50 text-amber-300 font-bold text-sm whitespace-nowrap cursor-pointer active:scale-[0.98] transition-transform duration-100"
              >
                リプレイを見る
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onBackToTitle}
            className="min-h-[44px] py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 font-medium text-sm whitespace-nowrap cursor-pointer active:scale-[0.98] transition-transform duration-100"
          >
            編成画面へ戻る
          </button>
        </div>
      </div>
    </div>
  );
};

