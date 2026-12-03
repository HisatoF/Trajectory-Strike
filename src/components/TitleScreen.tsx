import React, { useState } from 'react';
import { CPU_DIFFICULTY_META } from '../game/ai';
import {
  ALL_ULT_SKILL_IDS,
  MAX_CORE_LOADOUT,
  SKILLS,
  SWIPE_CORE_SKILL_IDS,
  TAP_CORE_SKILL_IDS,
  isUnitMoveSkill,
} from '../game/skills';
import {
  CoreSkillId,
  CpuDifficulty,
  OpponentMode,
  SkillId,
  UltSkillId,
} from '../game/types';
import { PUZZLES } from '../game/puzzles';
import {
  ALL_SKIN_IDS,
  SKINS,
  SkinId,
  ProgressState,
  getUnlockCatalog,
  isOpponentModeUnlocked,
  isSkinUnlocked,
  isUltUnlocked,
} from '../game/progression';
import { BookOpen, ChevronLeft, Layers, Lock, Puzzle, Swords, Trophy } from 'lucide-react';
import { PALETTE } from '../design/tokens';
import { SkillIcon } from './SkillIcon';

/** 「🔒」絵文字の代わりに使う、文字の高さに揃えた鍵アイコン */
const LockMark: React.FC<{ className?: string }> = ({ className = '' }) => (
  <Lock
    aria-hidden="true"
    className={`inline-block w-3 h-3 -mt-px shrink-0 ${className}`}
    strokeWidth={2.5}
  />
);

/** メニュー内の画面。対戦から戻ったときも直前の画面に戻すため App 側で保持する */
export type MenuView = 'home' | 'versus' | 'loadout' | 'puzzles' | 'records';

interface TitleScreenProps {
  view: MenuView;
  onChangeView: (view: MenuView) => void;
  selectedLoadout: CoreSkillId[];
  onToggleSkill: (id: CoreSkillId) => void;
  selectedUlt: UltSkillId;
  onSelectUlt: (id: UltSkillId) => void;
  p2Loadout: CoreSkillId[];
  onToggleP2Skill: (id: CoreSkillId) => void;
  p2Ult: UltSkillId;
  onSelectP2Ult: (id: UltSkillId) => void;
  opponentMode: OpponentMode;
  onChangeOpponentMode: (mode: OpponentMode) => void;
  cpuDifficulty: CpuDifficulty;
  onChangeCpuDifficulty: (d: CpuDifficulty) => void;
  timerEnabled: boolean;
  onToggleTimer: () => void;
  onStartBattle: () => void;
  onStartSurvival: () => void;
  onStartPuzzle: (index: number) => void;
  progress: ProgressState;
  onSelectSkin: (id: SkinId) => void;
}

type SkillBrowserTab = 'swipe' | 'tap' | 'ult';

const DIFFICULTY_OPTIONS: CpuDifficulty[] = ['easy', 'normal', 'hard'];

const OPPONENT_OPTIONS: {
  id: OpponentMode;
  label: string;
  mobileLabel: string;
}[] = [
  { id: 'tactical', label: 'バランスCPU', mobileLabel: 'バランス' },
  { id: 'counter_shield', label: '迎撃・盾CPU', mobileLabel: '盾・迎撃' },
  { id: 'rush_trap', label: '速攻・罠CPU', mobileLabel: '速攻・罠' },
  { id: 'local_pvp', label: '2P対戦', mobileLabel: '2P' },
  { id: 'dummy', label: 'ダミー', mobileLabel: 'ダミー' },
];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  view,
  onChangeView,
  selectedLoadout,
  onToggleSkill,
  selectedUlt,
  onSelectUlt,
  p2Loadout,
  onToggleP2Skill,
  p2Ult,
  onSelectP2Ult,
  opponentMode,
  onChangeOpponentMode,
  cpuDifficulty,
  onChangeCpuDifficulty,
  timerEnabled,
  onToggleTimer,
  onStartBattle,
  onStartSurvival,
  onStartPuzzle,
  progress,
  onSelectSkin,
}) => {
  const [editingSide, setEditingSide] = useState<'p1' | 'p2'>('p1');
  // 編成画面から戻る先（ホーム or 対戦設定）
  const [loadoutReturn, setLoadoutReturn] = useState<MenuView>('home');
  const openLoadout = (side: 'p1' | 'p2', from: MenuView) => {
    setEditingSide(side);
    setLoadoutReturn(from);
    onChangeView('loadout');
  };
  const [activeCategory, setActiveCategory] = useState<SkillBrowserTab>('swipe');
  const [inspectedSkillId, setInspectedSkillId] = useState<SkillId>(
    selectedLoadout[0] ?? 'dash_slash'
  );

  const isLocalPvp = opponentMode === 'local_pvp';
  const activeTab = isLocalPvp ? editingSide : 'p1';

  const activeLoadout = activeTab === 'p1' ? selectedLoadout : p2Loadout;
  const activeUlt = activeTab === 'p1' ? selectedUlt : p2Ult;
  const handleToggle = activeTab === 'p1' ? onToggleSkill : onToggleP2Skill;
  const handleUlt = activeTab === 'p1' ? onSelectUlt : onSelectP2Ult;

  const equippedSwipeId =
    activeLoadout.find((id) => SKILLS[id].inputType === 'swipe') ?? 'dash_slash';
  const equippedTapId =
    activeLoadout.find((id) => SKILLS[id].inputType === 'tap') ?? 'meteor_trap';

  const isReady =
    selectedLoadout.length === MAX_CORE_LOADOUT &&
    (!isLocalPvp || p2Loadout.length === MAX_CORE_LOADOUT);

  const hasMoveSkill = activeLoadout.some((id) => isUnitMoveSkill(id));

  const switchCategory = (cat: SkillBrowserTab) => {
    setActiveCategory(cat);
    if (cat === 'swipe') setInspectedSkillId(equippedSwipeId);
    else if (cat === 'tap') setInspectedSkillId(equippedTapId);
    else setInspectedSkillId(activeUlt);
  };

  const catalogIds: SkillId[] =
    activeCategory === 'tap'
      ? TAP_CORE_SKILL_IDS
      : activeCategory === 'swipe'
        ? SWIPE_CORE_SKILL_IDS
        : ALL_ULT_SKILL_IDS;

  const inspectedSkill = SKILLS[inspectedSkillId];

  const MOBILE_ROLE_TAG: Record<SkillId, string> = {
    dash_slash: '移動斬 · 24D',
    dash_cross: '終点X斬 · 24D',
    slash_wave: '遠隔弾 · 18D',
    boomerang_blade: '往復刃 · 12+14',
    anchor_hook: '引寄鎖 · 10D',
    meteor_trap: '1.5s · 32D',
    step_evade: '0.45s無敵 · +8',
    mirage_step: '残像 · ULT+15%',
    energy_shield: '半径115 · 1.5s盾',
    parry_stance: '0.65s · 反22',
    gravity_well: '引寄 · 10D',
    shockwave: '周囲弾飛 · 12D',
    smoke_decoy: '接触罠 · 16D',
    chrono_field: '弾/敵0.5x · 1.8s',
    ult_cross_slash: '盾破壊 · 36追撃',
    ult_arc_nova: '広域爆 · 40D',
    ult_gravity_collapse: '超吸引2段 · 42D',
    ult_twin_phantom: '双幻挟撃 · 42D',
  };

  const renderSlotCard = (params: {
    slot: SkillBrowserTab;
    slotLabel: string;
    mobileSlotLabel: string;
    gestureText: string;
    skillId: SkillId;
    accentRing: string;
  }) => {
    const { slot, slotLabel, mobileSlotLabel, gestureText, skillId, accentRing } = params;
    const sk = SKILLS[skillId];
    const isFocused = activeCategory === slot;
    return (
      <button
        type="button"
        data-slot-tab={slot}
        onClick={() => switchCategory(slot)}
        aria-pressed={isFocused}
        className={`text-center sm:text-left rounded-[var(--radius-control)] px-2 py-2 sm:px-3.5 sm:py-2.5 border transition-all duration-150 cursor-pointer flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2.5 active:scale-[0.99] min-w-0 ${
          isFocused
            ? `bg-board-800 ${accentRing}`
            : 'bg-board-900/65 border-board-700 hover:border-board-600'
        }`}
      >
        <div
          className="w-10 h-10 rounded-[var(--radius-chip)] flex items-center justify-center shrink-0 border"
          style={{
            borderColor: `${sk.accentColor}70`,
            color: sk.accentColor,
            backgroundColor: PALETTE.board[900],
          }}
        >
          <SkillIcon skillId={skillId} className="w-5 h-5" />
        </div>
        <div className="min-w-0 w-full sm:flex-1">
          <div className="flex items-center justify-center sm:justify-start gap-1.5 text-xs sm:text-[11px] text-slate-400">
            <span style={{ color: sk.accentColor }} className="font-bold whitespace-nowrap">
              <span className="sm:hidden">{mobileSlotLabel}</span>
              <span className="hidden sm:inline">{slotLabel}</span>
            </span>
            <span aria-hidden="true" className="hidden sm:inline">·</span>
            <span className="hidden sm:inline truncate">{gestureText}</span>
          </div>
          <div className="font-bold text-sm max-[359px]:text-xs text-slate-100 truncate mt-0.5">
            <span className="sm:hidden">{sk.shortName}</span>
            <span className="hidden sm:inline">
              {sk.name.replace(/^ULT:\s*/, '')}
            </span>
          </div>
        </div>
      </button>
    );
  };

  // 進行度：次に挑む課題（未クリアの最初の課題。全クリア済みなら課題1）
  const clearedCount = progress.clearedPuzzleIds.length;
  const nextPuzzleIndex = Math.max(
    0,
    PUZZLES.findIndex((pz) => !progress.clearedPuzzleIds.includes(pz.id))
  );
  const allPuzzlesCleared = PUZZLES.every((pz) =>
    progress.clearedPuzzleIds.includes(pz.id)
  );
  const nextPuzzle = PUZZLES[nextPuzzleIndex];
  const stripPuzzlePrefix = (title: string) =>
    title.replace(/^課題 \d+\/\d+：/, '');

  const unlockCatalog = getUnlockCatalog(
    progress,
    (id) => SKILLS[id].name.replace(/^ULT:\s*/, ''),
    (mode) => OPPONENT_OPTIONS.find((o) => o.id === mode)?.label ?? mode,
    (puzzleId) => PUZZLES.find((pz) => pz.id === puzzleId)?.title ?? puzzleId
  );
  const unlockedCount = unlockCatalog.filter((d) => d.unlocked).length;

  const VIEW_TITLE: Record<Exclude<MenuView, 'home'>, string> = {
    versus: '対戦',
    loadout: '編成',
    puzzles: '詰めデュエル',
    records: '記録',
  };
  const goBack = () =>
    onChangeView(view === 'loadout' ? loadoutReturn : 'home');

  // 装備3枠のミニ表示（押すと編成画面へ）
  const renderLoadoutSummary = (side: 'p1' | 'p2', from: MenuView) => {
    const lo = side === 'p1' ? selectedLoadout : p2Loadout;
    const ult = side === 'p1' ? selectedUlt : p2Ult;
    const ids: SkillId[] = [...lo, ult];
    return (
      <button
        type="button"
        data-loadout-summary={side}
        onClick={() => openLoadout(side, from)}
        className={`w-full flex items-center gap-3 rounded-[var(--radius-control)] border px-3 py-2.5 bg-board-800/80 active:scale-[0.99] transition-transform ${
          side === 'p2' ? 'border-p2/50' : 'border-p1/40'
        }`}
      >
        <span
          className={`ks-eyebrow ${side === 'p2' ? 'text-p2' : 'text-p1'}`}
        >
          {isLocalPvp ? (side === 'p1' ? '1P' : '2P') : '装備'}
        </span>
        <span className="flex items-center gap-2 flex-1 min-w-0">
          {ids.map((id) => (
            <span
              key={id}
              title={SKILLS[id].name}
              className="w-10 h-10 rounded-[var(--radius-chip)] border flex items-center justify-center shrink-0"
              style={{
                color: SKILLS[id].accentColor,
                borderColor: `${SKILLS[id].accentColor}70`,
                backgroundColor: PALETTE.board[900],
              }}
            >
              <SkillIcon skillId={id} className="w-5 h-5" />
            </span>
          ))}
        </span>
        <Layers aria-hidden="true" className="w-5 h-5 text-slate-300 shrink-0" />
        <span className="sr-only">編成を変更</span>
      </button>
    );
  };

  const header =
    view === 'home' ? null : (
      <div className="shrink-0 w-full px-3 sm:px-6 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 land:pl-[max(1rem,env(safe-area-inset-left))] land:pr-[max(1rem,env(safe-area-inset-right))]">
        <div className="w-full max-w-3xl mx-auto flex items-center gap-2">
          <button
            type="button"
            data-nav-back="true"
            onClick={goBack}
            aria-label="戻る"
            className="ks-btn ks-btn-ghost ks-btn-icon !w-11 !h-11"
          >
            <ChevronLeft aria-hidden="true" className="w-6 h-6" />
          </button>
          <h1 className="font-display text-xl font-bold text-slate-100">
            {VIEW_TITLE[view]}
          </h1>
        </div>
      </div>
    );

  const puzzleList = (
    <div className="w-full max-w-3xl space-y-3">
      {/* 課題の進捗メーター */}
            <div className="flex items-center gap-2">
              <div
                className="flex-1 h-1.5 bg-board-700 rounded-full overflow-hidden"
                role="progressbar"
                aria-label="課題の進捗"
                aria-valuemin={0}
                aria-valuemax={PUZZLES.length}
                aria-valuenow={clearedCount}
              >
                <div
                  className="h-full bg-clear transition-[width] duration-500"
                  style={{ width: `${(clearedCount / PUZZLES.length) * 100}%` }}
                />
              </div>
              <span className="font-mono-num text-[11px] font-bold text-clear-soft whitespace-nowrap">
                {clearedCount}/{PUZZLES.length}
              </span>
            </div>

      <ol className="grid gap-2 sm:grid-cols-2">
        {PUZZLES.map((pz, i) => {
          const cleared = progress.clearedPuzzleIds.includes(pz.id);
          const isNext = !allPuzzlesCleared && i === nextPuzzleIndex;
          return (
            <li key={pz.id}>
              <button
                type="button"
                data-puzzle-index={i}
                data-puzzle-cleared={cleared || undefined}
                data-puzzle-next={isNext || undefined}
                onClick={() => onStartPuzzle(i)}
                className={`w-full flex items-center gap-3 text-left rounded-[var(--radius-control)] border px-3 py-2.5 min-h-[56px] active:scale-[0.99] transition-transform ${
                  cleared
                    ? 'bg-clear/10 border-clear/50'
                    : isNext
                      ? 'bg-board-800 border-chrono/80 ks-coach-pulse'
                      : 'bg-board-850/80 border-board-700'
                }`}
              >
                <span
                  className={`font-mono-num font-bold text-lg w-8 text-center ${
                    cleared ? 'text-clear-soft' : isNext ? 'text-chrono' : 'text-slate-400'
                  }`}
                >
                  {cleared ? '✓' : String(i + 1).padStart(2, '0')}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold text-sm text-slate-100 truncate">
                    {stripPuzzlePrefix(pz.title)}
                  </span>
                  <span className="block text-xs text-slate-400 truncate">
                    {pz.goalSummary}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );

  const records = (
    <div className="ks-panel w-full max-w-3xl p-4 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs">
              <span className="font-bold text-slate-200">戦績</span>
              <span className="text-slate-400">
                3連戦{' '}
                {progress.gauntletCleared
                  ? '制覇済み'
                  : progress.gauntletBestStage > 0
                    ? `最高 STAGE ${progress.gauntletBestStage} 到達`
                    : '未制覇'}
                {' · '}
                通算 <span className="font-mono-num">{progress.totalWins}</span> 勝
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs sm:text-[11px] font-bold text-slate-300 mr-1">
                スキン（自機カラー）
              </span>
              {ALL_SKIN_IDS.map((skinId) => {
                const skin = SKINS[skinId];
                const skinLocked = !isSkinUnlocked(progress, skinId);
                const skinSelected = progress.selectedSkinId === skinId;
                return (
                  <button
                    key={skinId}
                    type="button"
                    data-skin={skinId}
                    disabled={skinLocked}
                    aria-pressed={skinSelected}
                    title={skinLocked ? skin.unlockHint : skin.name}
                    onClick={() => onSelectSkin(skinId)}
                    className={`ks-chip min-h-[32px] px-2.5 gap-1.5 font-medium transition-colors ${
                      skinSelected
                        ? '!bg-board-800 !border-slate-300 text-slate-100'
                        : 'text-slate-300'
                    } ${skinLocked ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:!border-board-600'}`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-3 h-3 rounded-full shrink-0 border border-white/30"
                      style={{ backgroundColor: skin.color }}
                    />
                    {skinLocked && <LockMark />}
                    {skin.name}
                    {skinSelected ? '（使用中）' : ''}
                  </button>
                );
              })}
            </div>
            <details open className="group text-xs sm:text-[11px] leading-snug" data-unlock-list="true">
              <summary className="cursor-pointer list-none inline-flex items-center gap-1.5 font-bold text-slate-300 hover:text-white rounded">
                <span
                  aria-hidden="true"
                  className="inline-block transition-transform duration-150 group-open:rotate-90"
                >
                  ▸
                </span>
                解放状況
                <span className="font-mono-num font-normal text-slate-400">
                  {unlockedCount}/{unlockCatalog.length}
                </span>
              </summary>
              <ul className="grid sm:grid-cols-2 gap-x-4 gap-y-1 mt-1.5">
                {unlockCatalog.map((def) => (
                  <li
                    key={`${def.kind}:${def.id}`}
                    className={`flex items-start gap-1 ${def.unlocked ? 'text-clear-soft' : 'text-slate-500'}`}
                  >
                    {def.unlocked ? (
                      <span aria-hidden="true">✓</span>
                    ) : (
                      <LockMark className="mt-0.5" />
                    )}
                    <span>
                      <span className="sr-only">{def.unlocked ? '解放済み' : '未解放'}：</span>
                      {def.label}
                      <span className="text-slate-500">（{def.conditionLabel}）</span>
                    </span>
                  </li>
                ))}
              </ul>
            </details>

    </div>
  );

  const homeMenu = (
    <div className="w-full max-w-md mx-auto grid grid-cols-2 gap-2">
      <button
        type="button"
        data-menu="versus"
        onClick={() => onChangeView('versus')}
        className="col-span-2 ks-btn ks-btn-lg ks-btn-primary min-h-[60px] text-lg gap-2"
      >
        <Swords aria-hidden="true" className="w-6 h-6" />
        対戦
      </button>
      <button
        type="button"
        data-menu="puzzles"
        onClick={() => onChangeView('puzzles')}
        className="ks-btn ks-btn-lg ks-btn-secondary min-h-[56px] gap-2 !text-chrono-soft"
      >
        <Puzzle aria-hidden="true" className="w-5 h-5" />
        詰めデュエル
        <span className="font-mono-num text-xs text-slate-400">
          {clearedCount}/{PUZZLES.length}
        </span>
      </button>
      <button
        type="button"
        data-survival-start="true"
        disabled={selectedLoadout.length !== MAX_CORE_LOADOUT}
        onClick={onStartSurvival}
        className="ks-btn ks-btn-lg ks-btn-secondary min-h-[56px] gap-2 !text-clear-soft"
      >
        <Trophy aria-hidden="true" className="w-5 h-5" />
        3連戦
      </button>
      <button
        type="button"
        data-menu="loadout"
        onClick={() => openLoadout('p1', 'home')}
        className="ks-btn ks-btn-md ks-btn-ghost gap-2"
      >
        <Layers aria-hidden="true" className="w-5 h-5" />
        編成
      </button>
      <button
        type="button"
        data-menu="records"
        onClick={() => onChangeView('records')}
        className="ks-btn ks-btn-md ks-btn-ghost gap-2"
      >
        <BookOpen aria-hidden="true" className="w-5 h-5" />
        記録
      </button>
    </div>
  );

  const dockClass =
    'shrink-0 w-full bg-board-900/90 backdrop-blur-md border-t border-board-700/90 px-3 sm:px-6 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] land:!py-1.5 land:!pb-[max(0.375rem,env(safe-area-inset-bottom))] land:pl-[max(1rem,env(safe-area-inset-left))] land:pr-[max(1rem,env(safe-area-inset-right))]';

  return (
    <div className="fixed inset-0 z-20 flex flex-col pointer-events-auto" data-menu-view={view}>
      {header}
      <div
        className={`flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 pb-4 flex flex-col items-center gap-3 land:pl-[max(1rem,env(safe-area-inset-left))] land:pr-[max(1rem,env(safe-area-inset-right))] ${
          view === 'home' ? 'pt-[max(0.5rem,env(safe-area-inset-top))] justify-center' : ''
        }`}
      >
        {view === 'home' && (
          <>
        {/* Brand Header — 蒼と紅の軌跡が中央の金の菱形（決着点）で交わる */}
        <div className="w-full max-w-5xl flex flex-col items-center text-center shrink-0">
          <svg
            viewBox="0 0 360 66"
            className="w-64 sm:w-80 land:!w-44 h-auto"
            role="img"
            aria-label="軌跡デュエル KISEKI DUEL"
          >
            <path
              d="M22 44 C54 16, 86 12, 108 24"
              stroke={PALETTE.p1.base}
              strokeWidth="3"
              fill="none"
              strokeLinecap="round"
            />
            <path
              d="M338 20 C306 48, 274 52, 252 40"
              stroke={PALETTE.p2.base}
              strokeWidth="3"
              fill="none"
              strokeLinecap="round"
            />
            <polygon points="180,4 187,12 180,20 173,12" fill={PALETTE.chrono.base} />
            <text
              x="180"
              y="36"
              textAnchor="middle"
              dominantBaseline="central"
              fill={PALETTE.text.strong}
              fontFamily="Outfit, Noto Sans JP, sans-serif"
              fontWeight="800"
              fontSize="27"
              letterSpacing="0.06em"
              stroke={PALETTE.board[900]}
              strokeWidth="6"
              style={{ paintOrder: 'stroke fill' }}
            >
              軌跡デュエル
            </text>
            <text
              x="180"
              y="58"
              textAnchor="middle"
              fill={PALETTE.text.muted}
              fontFamily="JetBrains Mono, monospace"
              fontWeight="700"
              fontSize="9.5"
              letterSpacing="0.22em"
            >
              KISEKI DUEL
            </text>
          </svg>
          <p
            data-tagline="true"
            className="mt-1 text-xs tracking-[0.2em] text-slate-400 land:hidden"
          >
            読み、描き、同時に放つ。
          </p>
        </div>

            <div className="w-full max-w-md mt-4">
              {renderLoadoutSummary('p1', 'home')}
            </div>
          </>
        )}

        {view === 'versus' && (
          <div className="ks-panel w-full max-w-3xl p-3 sm:p-5 space-y-4">
          {/* 1. Compact Match Settings Bar */}
          <div className="flex flex-col gap-2">
            <div
              className="ks-seg !grid grid-cols-3 gap-1 sm:!flex sm:flex-nowrap p-1"
              role="group"
              aria-label="対戦モード選択"
            >
              {OPPONENT_OPTIONS.map((opt) => {
                const modeLocked = !isOpponentModeUnlocked(progress, opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={modeLocked}
                    aria-pressed={opponentMode === opt.id}
                    data-tone={opt.id === 'local_pvp' ? 'p2' : undefined}
                    title={modeLocked ? '課題クリアで解放' : undefined}
                    onClick={() => onChangeOpponentMode(opt.id)}
                    className="ks-seg-item min-w-0 px-1.5 sm:px-3 text-[13px] sm:text-xs shrink-0 inline-flex items-center justify-center gap-1"
                  >
                    {modeLocked && (
                      <LockMark />
                    )}
                    <span className="sm:hidden">{opt.mobileLabel}</span>
                    <span className="hidden sm:inline">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between lg:justify-end gap-2">
              {isLocalPvp ? (
                <span className="text-xs text-slate-400">1台で交互に操作</span>
              ) : opponentMode === 'dummy' ? (
                <span className="text-xs text-slate-400">
                  直進ダミー（練習用）
                </span>
              ) : (
                <div
                  className="ks-seg !grid grid-cols-3 sm:!flex flex-1 sm:flex-initial sm:gap-1"
                  role="group"
                  aria-label="CPU難易度選択"
                >
                  {DIFFICULTY_OPTIONS.map((diff) => {
                    const meta = CPU_DIFFICULTY_META[diff];
                    return (
                      <button
                        key={diff}
                        type="button"
                        data-difficulty={diff}
                        aria-pressed={cpuDifficulty === diff}
                        onClick={() => onChangeCpuDifficulty(diff)}
                        className="ks-seg-item px-2.5 sm:px-3"
                      >
                        {meta.label}
                      </button>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                aria-pressed={timerEnabled}
                onClick={onToggleTimer}
                className={`ks-btn ks-btn-sm sm:min-h-0 px-3 shrink-0 !rounded-[var(--radius-control)] ${
                  timerEnabled
                    ? 'bg-chrono/15 !border-chrono/60 text-chrono'
                    : 'ks-btn-ghost !text-slate-400'
                }`}
              >
                制限: {timerEnabled ? '15秒' : 'なし'}
              </button>
            </div>
          </div>

            <div className="space-y-2">
              {renderLoadoutSummary('p1', 'versus')}
              {isLocalPvp && renderLoadoutSummary('p2', 'versus')}
            </div>
          </div>
        )}

        {view === 'loadout' && (
          <div className="ks-panel w-full max-w-5xl p-3 sm:p-5 space-y-3.5 sm:space-y-4">
            {isLocalPvp && (
                <div
                  className="ks-seg !grid grid-cols-2 sm:!flex gap-1 flex-1 sm:flex-initial"
                  role="group"
                  aria-label="プレイヤー編成切替"
                >
                  <button
                    type="button"
                    aria-pressed={activeTab === 'p1'}
                    onClick={() => setEditingSide('p1')}
                    className="ks-seg-item px-3 font-bold"
                  >
                    1P 編成
                  </button>
                  <button
                    type="button"
                    aria-pressed={activeTab === 'p2'}
                    data-tone="p2"
                    onClick={() => setEditingSide('p2')}
                    className="ks-seg-item px-3 font-bold"
                  >
                    2P 編成
                  </button>
                </div>
            )}
          {/* 2. Equipped 3-Slot Deck Strip (Focal Anchor — click a slot to edit it) */}
          <div>
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-bold text-slate-200">
                {isLocalPvp
                  ? `${activeTab === 'p1' ? '1P' : '2P'} の装備`
                  : '装備'}
              </span>
              {!hasMoveSkill ? (
                <span className="text-xs sm:text-[11px] font-medium text-chrono">
                  移動技なし
                </span>
              ) : (
                <span />
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5 sm:gap-3">
              {renderSlotCard({
                slot: 'swipe',
                slotLabel: 'なぞる技',
                mobileSlotLabel: 'なぞる',
                gestureText: 'スワイプ',
                skillId: equippedSwipeId,
                accentRing: 'border-p1/90 shadow-md shadow-p1/10',
              })}
              {renderSlotCard({
                slot: 'tap',
                slotLabel: 'タップ技',
                mobileSlotLabel: 'タップ',
                gestureText: 'タップ',
                skillId: equippedTapId,
                accentRing: 'border-chrono/90 shadow-md shadow-chrono/10',
              })}
              {renderSlotCard({
                slot: 'ult',
                slotLabel: '奥義 ULT',
                mobileSlotLabel: 'ULT',
                gestureText: '長押し＋なぞる',
                skillId: activeUlt,
                accentRing: 'border-ult/90 shadow-md shadow-ult/10',
              })}
            </div>
          </div>

          {/* 3. Single-Category Skill Catalog (switched by clicking the 3 Equipped Slot cards above) */}
          <div className="pt-1 border-t border-board-700/90">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="text-xs font-bold text-slate-200">
                {activeCategory === 'swipe'
                  ? 'なぞる技'
                  : activeCategory === 'tap'
                    ? 'タップ技'
                    : '奥義 ULT'}
              </span>


            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-2.5">
              {catalogIds.map((id) => {
                const sk = SKILLS[id];
                const isUlt = Boolean(sk.isUlt);
                const locked =
                  isUlt && !isUltUnlocked(progress, id as UltSkillId);
                const selected = isUlt
                  ? activeUlt === id
                  : activeLoadout.includes(id as CoreSkillId);
                return (
                  <button
                    key={id}
                    type="button"
                    data-skill-tile={id}
                    data-locked={locked || undefined}
                    disabled={locked}
                    aria-pressed={selected}
                    onClick={() => {
                      setInspectedSkillId(id);
                      if (isUlt) {
                        handleUlt(id as UltSkillId);
                      } else {
                        handleToggle(id as CoreSkillId);
                      }
                    }}
                    className={`text-left px-2.5 py-2.5 sm:px-3 sm:py-3 rounded-[var(--radius-control)] border transition-all duration-100 active:scale-[0.98] cursor-pointer flex items-center gap-2.5 min-h-[54px] ${locked ? 'opacity-50 cursor-not-allowed ' : ''}${
                      selected
                        ? isUlt
                          ? 'bg-ult-deep/45 border-ult text-slate-100'
                          : activeTab === 'p2'
                            ? 'bg-board-800 border-p2 text-slate-100'
                            : 'bg-board-800 border-p1 text-slate-100'
                        : 'bg-board-900/60 border-board-700 text-slate-300 hover:border-board-600'
                    }`}
                  >
                    <div
                      className="w-10 h-10 sm:w-8 sm:h-8 rounded-[var(--radius-chip)] flex items-center justify-center shrink-0 border"
                      style={{
                        borderColor: selected
                          ? sk.accentColor
                          : 'rgba(148,163,184,0.2)',
                        color: selected ? sk.accentColor : PALETTE.text.muted,
                        backgroundColor: PALETTE.board[900],
                      }}
                    >
                      <SkillIcon skillId={id} className="w-5 h-5 sm:w-[18px] sm:h-[18px]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-[15px] max-[359px]:text-[13px] sm:text-[13px] text-slate-100 truncate">
                        <span className="sm:hidden">{sk.shortName}</span>
                        <span className="hidden sm:inline">
                          {sk.name.replace(/^ULT:\s*/, '')}
                        </span>
                      </div>
                      <div className="text-xs sm:text-[11px] text-slate-400 truncate mt-0.5">
                        {locked ? (
                          <span className="inline-flex items-center gap-1">
                            <LockMark /> 課題クリアで解放
                          </span>
                        ) : (
                          <>
                            <span className="sm:hidden">{MOBILE_ROLE_TAG[id]}</span>
                            <span className="hidden sm:inline">{sk.tacticalRole}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Fixed-Height Inspector for Selected Skill */}
          <div
            data-skill-inspector="true"
            className="pt-2.5 border-t border-board-700/80 h-[84px] sm:h-[58px] overflow-y-auto flex items-start gap-2.5 text-xs sm:text-[13px] text-slate-300 leading-snug"
          >
            <span
              className="font-bold whitespace-nowrap shrink-0"
              style={{ color: inspectedSkill.accentColor }}
            >
              {inspectedSkill.name.replace(/^ULT:\s*/, '')}
            </span>
            <span aria-hidden="true" className="text-slate-600 shrink-0">
              —
            </span>
            <span className="min-w-0">{inspectedSkill.description}</span>
          </div>

          </div>
        )}

        {view === 'puzzles' && puzzleList}
        {view === 'records' && records}
      </div>

      {view === 'home' && <div className={dockClass}>{homeMenu}</div>}
      {view === 'versus' && (
        <div className={dockClass}>
          <div className="w-full max-w-md mx-auto">
            <button
              type="button"
              data-start="true"
              disabled={!isReady}
              onClick={onStartBattle}
              className={`ks-btn ks-btn-lg w-full min-h-[56px] text-lg gap-2 ${
                isLocalPvp ? 'ks-btn-p2' : 'ks-btn-primary'
              }`}
            >
              <Swords aria-hidden="true" className="w-6 h-6" />
              {isLocalPvp ? '2P対戦開始' : '対戦開始'}
            </button>
          </div>
        </div>
      )}
      {view === 'loadout' && (
        <div className={dockClass}>
          <div className="w-full max-w-md mx-auto">
            <button
              type="button"
              data-loadout-done="true"
              disabled={activeLoadout.length !== MAX_CORE_LOADOUT}
              onClick={goBack}
              className="ks-btn ks-btn-lg ks-btn-primary w-full min-h-[52px]"
            >
              {activeLoadout.length === MAX_CORE_LOADOUT ? '決定' : `あと${MAX_CORE_LOADOUT - activeLoadout.length}つ選ぶ`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
