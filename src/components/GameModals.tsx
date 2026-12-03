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
  // やり直し・離脱は進行が消えるので、もう一度タップで確定する
  const [armed, setArmed] = React.useState<'restart' | 'title' | null>(null);
  React.useEffect(() => {
    if (!armed) return;
    const id = window.setTimeout(() => setArmed(null), 3000);
    return () => window.clearTimeout(id);
  }, [armed]);
  return (
    <div
      className="ks-backdrop items-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="一時停止"
    >
      <div className="ks-panel w-full max-w-sm p-6 animate-rise max-h-[calc(100dvh-2rem)] overflow-y-auto land:!p-4">
        <div className="ks-eyebrow text-slate-500 mb-1">PAUSE</div>
        <h2 className="text-xl font-bold font-display text-slate-100 mb-1">メニュー</h2>
        <p className="text-xs text-slate-400 mb-5">
          設定の変更や対戦のリスタートを行えます。
        </p>

        <div className="grid grid-cols-2 gap-2 mb-4">
          <button
            type="button"
            onClick={onToggleMute}
            className="ks-btn ks-btn-ghost ks-btn-sm !rounded-[var(--radius-control)] min-h-[42px]"
          >
            効果音: {muted ? 'OFF' : 'ON'}
          </button>
          <button
            type="button"
            onClick={onToggleTimer}
            className="ks-btn ks-btn-ghost ks-btn-sm !rounded-[var(--radius-control)] min-h-[42px]"
          >
            制限時間: {timerEnabled ? '15秒' : 'なし'}
          </button>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="ks-btn ks-btn-lg ks-btn-primary w-full"
          >
            対戦に戻る
          </button>
          <button
            type="button"
            data-confirm={armed === 'restart' || undefined}
            onClick={() => (armed === 'restart' ? onRestart() : setArmed('restart'))}
            className={`ks-btn ks-btn-md w-full ${
              armed === 'restart' ? 'bg-danger/20 !border-danger/70 text-danger font-bold' : 'ks-btn-secondary'
            }`}
          >
            {armed === 'restart' ? 'もう一度タップでやり直す' : '最初からやり直す'}
          </button>
          <button
            type="button"
            data-confirm={armed === 'title' || undefined}
            onClick={() => (armed === 'title' ? onBackToTitle() : setArmed('title'))}
            className={`ks-btn ks-btn-md w-full ${
              armed === 'title' ? 'bg-danger/20 !border-danger/70 text-danger font-bold' : 'ks-btn-ghost'
            }`}
          >
            {armed === 'title' ? 'もう一度タップで対戦をやめる' : 'メニューへ戻る'}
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
      className="ks-backdrop items-end sm:items-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="ルールと衝突優先度"
    >
      <div className="ks-sheet sm:max-w-lg p-4 sm:p-6 pb-[max(1rem,env(safe-area-inset-bottom))] max-h-[88dvh] overflow-y-auto">
        <div className="ks-grabber" />
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base sm:text-lg font-bold font-display text-slate-100">
            自由空間バトルのルール
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="ks-btn ks-btn-secondary ks-btn-sm min-h-[40px] px-4"
          >
            閉じる
          </button>
        </div>

        <div className="space-y-2.5 sm:space-y-3.5 text-xs sm:text-sm text-slate-300 leading-snug sm:leading-relaxed">
          <div>
            <h3 className="font-bold text-p1 mb-0.5">1. 誤爆ゼロの3大ジェスチャー（2技＋ULT）</h3>
            <p>
              <strong>タップ＝タップ技（6種）</strong>、<strong>なぞる＝なぞる技（8種）</strong>、<strong>長押し＋なぞる（100%時）＝ULT（4種）</strong>が発動します。
            </p>
          </div>
          <div>
            <h3 className="font-bold text-chrono mb-0.5">2. パリィの隙・状態＆空間干渉</h3>
            <p>
              パリィ（0.65s）は<strong>近接突進のみ反撃</strong>（終了後0.3s隙あり）。衝撃波・重力・時間減速・フックなどの空間技はパリィを無視して位置や弾速を崩します。ステップ回避はすり抜け成功で<strong>ULT大幅増加＋次撃+8 DMG強化</strong>を得ます。
            </p>
          </div>
          <div>
            <h3 className="font-bold text-ult mb-0.5">3. ULT加速（温存ボーナス）＆ 盾制限</h3>
            <p>
              未使用AP（+6%/AP）と残インク（+1%/40）でULT獲得増加。エネ盾は自機から半径115以内のみ展開可能で、ULT突進系は盾を破壊します。
            </p>
          </div>
          <div>
            <h3 className="font-bold text-danger mb-0.5">4. 外周エリア縮小</h3>
            <p>
              4ターン目以降に安全地帯が縮小。ターン終了時に圏外だと <span className="font-mono-num font-bold text-danger">10 DMG</span> を受けます。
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
      className="fixed inset-0 z-30 bg-board-900 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="2Pへの交代画面"
    >
      <div className="ks-panel w-full max-w-md !border-p2/50 p-6 text-center animate-rise max-h-[calc(100dvh-2rem)] overflow-y-auto land:!p-4">
        <div className="ks-eyebrow text-p2 mb-2">
          TURN {turn} · LOCAL 2P PASS &amp; PLAY
        </div>
        <h2 className="text-2xl font-extrabold font-display text-slate-100 mb-2">
          2P（ROSE）のターン
        </h2>
        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed mb-6">
          1Pの軌跡は見えないように隠しています。1Pが見ない状態で端末を2Pへ渡し、プロットを開始してください。
        </p>
        <button
          type="button"
          data-start-p2="true"
          onClick={onStartP2Plot}
          className="ks-btn ks-btn-lg ks-btn-p2 w-full text-base"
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
      ? 'text-clear'
      : stats.winner === 'player'
        ? 'text-p1'
        : stats.winner === 'draw'
          ? 'text-chrono'
          : 'text-p2';

  return (
    <div
      className="ks-backdrop items-end sm:items-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="ks-sheet sm:max-w-md p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] max-h-[90dvh] overflow-y-auto">
        <div className="ks-grabber" />
        <h2 className={`text-2xl font-extrabold font-display ${accentClass}`}>
          {title}
        </h2>
        <p className="text-xs sm:text-sm text-slate-300 mt-1 mb-3">{subtitle}</p>

        {stats.badges && stats.badges.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-4 text-xs text-chrono font-semibold" data-match-badges="true">
            {stats.badges.map((badge, idx) => (
              <React.Fragment key={badge}>
                {idx > 0 && <span aria-hidden="true" className="text-slate-600">·</span>}
                <span>★ {badge}</span>
              </React.Fragment>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5 mb-6">
          <div className="ks-stat">
            <div className="text-[11px] text-slate-400">経過ターン</div>
            <div className="font-mono-num text-xl font-bold text-slate-100">
              {stats.turnsPlayed}
            </div>
          </div>
          <div className="ks-stat">
            <div className="text-[11px] text-slate-400">
              残りHP ({isLocalPvp ? '1P / 2P' : 'YOU / CPU'})
            </div>
            <div className="font-mono-num text-xl font-bold text-slate-100">
              {Math.round(playerHp)} / {Math.round(enemyHp)}
            </div>
          </div>
          <div className="ks-stat">
            <div className="text-[11px] text-slate-400">総与ダメージ / ULT発動</div>
            <div className="font-mono-num text-xl font-bold text-p1">
              {stats.damageDealt} <span className="text-sm text-ult">({stats.ultsUsed}回)</span>
            </div>
          </div>
          <div className="ks-stat">
            <div className="text-[11px] text-slate-400">相殺 / パリィ / 回避</div>
            <div className="font-mono-num text-xl font-bold text-chrono">
              {stats.clashes} / {stats.parries} / {stats.dodges}
            </div>
          </div>
        </div>

        {highlights && (highlights.maxDamage || highlights.parryCount > 0) && (
          <div
            className="ks-stat mb-6"
            data-match-highlights="true"
          >
            <div className="text-[11px] text-slate-400 mb-2">
              ハイライト — 対戦の振り返り
            </div>
            {highlights.maxDamage && (
              <div className="flex items-center justify-between gap-2 py-1">
                <div className="text-xs sm:text-sm text-slate-200 min-w-0">
                  <span className="font-bold text-p2-soft">最大ダメージ</span>{' '}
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
                    className="ks-btn ks-btn-sm ks-btn-chrono shrink-0 px-3"
                  >
                    このターンから再生
                  </button>
                )}
              </div>
            )}
            {highlights.parryCount > 0 && (
              <div className="py-1">
                <div className="text-xs sm:text-sm text-slate-200">
                  <span className="font-bold text-chrono">パリィ成功</span>{' '}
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
                      className="ks-btn ks-btn-sm ks-btn-secondary min-h-[32px] font-mono-num"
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
              className="ks-btn ks-btn-lg ks-btn-primary flex-1"
            >
              もう一度対戦
            </button>
            {hasReplay && onReplay && (
              <button
                type="button"
                data-gameover-replay="true"
                onClick={onReplay}
                className="ks-btn ks-btn-lg ks-btn-chrono px-4"
              >
                全ターンリプレイ
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onBackToTitle}
            className="ks-btn ks-btn-md ks-btn-ghost"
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
      className="ks-backdrop items-end sm:items-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={cleared ? '課題クリア' : 'リトライ'}
    >
      <div className="ks-sheet sm:max-w-md p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="ks-grabber" />
        <div className="text-xs font-bold text-chrono mb-1">{puzzle.title}</div>
        <h2
          className={`text-2xl font-extrabold font-display ${
            cleared ? 'text-clear' : 'text-p2'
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
                className="ks-btn ks-btn-lg ks-btn-clear flex-1"
              >
                次の課題へ
              </button>
            ) : (
              <button
                type="button"
                onClick={onRetryPuzzle}
                className="ks-btn ks-btn-lg ks-btn-primary flex-1"
              >
                {cleared ? 'もう1回解く' : 'やり直す'}
              </button>
            )}
            {hasReplay && (
              <button
                type="button"
                onClick={onReplay}
                className="ks-btn ks-btn-lg ks-btn-chrono px-4"
              >
                リプレイを見る
              </button>
            )}
          </div>
          {cleared && hasNext && (
            <button
              type="button"
              onClick={onRetryPuzzle}
              className="ks-btn ks-btn-md ks-btn-secondary"
            >
              この課題をもう一度
            </button>
          )}
          <button
            type="button"
            onClick={onBackToTitle}
            className="ks-btn ks-btn-md ks-btn-ghost"
          >
            メニューへ戻る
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
      className="ks-backdrop items-end sm:items-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`STAGE ${stage} 突破`}
    >
      <div className="ks-sheet sm:max-w-md p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="ks-grabber" />
        <div className="font-mono-num text-xs font-bold text-clear-soft mb-1">
          3連戦チャレンジ · STAGE {stage}/{totalStages} CLEAR
        </div>
        <h2 className="text-2xl font-extrabold font-display text-clear">
          突破！ — 次の対戦へ
        </h2>
        <p className="text-xs sm:text-sm text-slate-300 mt-1 mb-4">
          次戦: <span className="font-bold text-slate-100">{nextStageLabel}</span>
        </p>

        <div className="grid grid-cols-2 gap-2.5 mb-5">
          <div className="ks-stat">
            <div className="text-[11px] text-slate-400">HP回復 (+35)</div>
            <div className="font-mono-num text-lg font-bold text-clear-soft">
              {Math.round(playerHp)} → {nextHp}
            </div>
          </div>
          <div className="ks-stat">
            <div className="text-[11px] text-slate-400">ULTゲージ引継</div>
            <div className="font-mono-num text-lg font-bold text-ult">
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
              className="ks-btn ks-btn-lg ks-btn-clear flex-1"
            >
              次の相手へ（{stage + 1}/{totalStages}）
            </button>
            {hasReplay && (
              <button
                type="button"
                onClick={onReplay}
                className="ks-btn ks-btn-lg ks-btn-chrono px-4"
              >
                リプレイを見る
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onBackToTitle}
            className="ks-btn ks-btn-md ks-btn-ghost"
          >
            メニューへ戻る
          </button>
        </div>
      </div>
    </div>
  );
};

