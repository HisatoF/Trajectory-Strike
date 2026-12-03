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
import { SkillIcon } from './SkillIcon';

interface TitleScreenProps {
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
        className={`text-center sm:text-left rounded-xl px-2 py-2 sm:px-3.5 sm:py-2.5 border transition-all duration-150 cursor-pointer flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2.5 active:scale-[0.99] min-w-0 ${
          isFocused
            ? `bg-slate-800/95 ${accentRing}`
            : 'bg-slate-900/65 border-slate-800 hover:border-slate-600'
        }`}
      >
        <div
          className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg flex items-center justify-center shrink-0 border"
          style={{
            borderColor: `${sk.accentColor}70`,
            color: sk.accentColor,
            backgroundColor: 'rgba(11, 17, 27, 0.9)',
          }}
        >
          <SkillIcon skillId={skillId} className="w-4 h-4 sm:w-5 sm:h-5" />
        </div>
        <div className="min-w-0 w-full sm:flex-1">
          <div className="flex items-center justify-center sm:justify-start gap-1.5 text-[10px] sm:text-[11px] text-slate-400">
            <span style={{ color: sk.accentColor }} className="font-bold whitespace-nowrap">
              <span className="sm:hidden">{mobileSlotLabel}</span>
              <span className="hidden sm:inline">{slotLabel}</span>
            </span>
            <span aria-hidden="true" className="hidden sm:inline">·</span>
            <span className="hidden sm:inline truncate">{gestureText}</span>
          </div>
          <div className="font-bold text-[11.5px] sm:text-sm text-slate-100 truncate mt-0.5">
            <span className="sm:hidden">{sk.shortName}</span>
            <span className="hidden sm:inline">
              {sk.name.replace(/^ULT:\s*/, '')}
            </span>
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-auto">
      {/* Main Setup Area */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 pt-[max(0.5rem,env(safe-area-inset-top))] pb-3 flex flex-col items-center">
        {/* Clean Brand Header */}
        <div className="w-full max-w-5xl mt-auto flex flex-col items-center text-center shrink-0">
          <svg
            viewBox="0 0 360 66"
            className="w-44 sm:w-64 h-auto"
            role="img"
            aria-label="軌跡デュエル KISEKI DUEL"
          >
            <path
              d="M22 44 C54 16, 86 12, 108 24"
              stroke="#38BDF8"
              strokeWidth="3"
              fill="none"
              strokeLinecap="round"
            />
            <path
              d="M338 20 C306 48, 274 52, 252 40"
              stroke="#FB7185"
              strokeWidth="3"
              fill="none"
              strokeLinecap="round"
            />
            <polygon points="180,4 187,12 180,20 173,12" fill="#FBBF24" />
            <text
              x="180"
              y="36"
              textAnchor="middle"
              dominantBaseline="central"
              fill="#F8FAFC"
              fontFamily="Outfit, Noto Sans JP, sans-serif"
              fontWeight="800"
              fontSize="27"
              letterSpacing="0.06em"
              stroke="#0B111B"
              strokeWidth="6"
              style={{ paintOrder: 'stroke fill' }}
            >
              軌跡デュエル
            </text>
            <text
              x="180"
              y="58"
              textAnchor="middle"
              fill="#94A3B8"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="700"
              fontSize="9.5"
              letterSpacing="0.22em"
            >
              KISEKI DUEL
            </text>
          </svg>
        </div>

        {/* Focused Deck Builder Surface */}
        <div className="w-full max-w-5xl mb-auto mt-2 sm:mt-3 bg-[#0F172A]/95 border border-slate-700/70 rounded-2xl p-3 sm:p-5 shadow-2xl space-y-3.5 sm:space-y-4">
          {/* 1. Compact Match Settings Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 pb-3 border-b border-slate-800/90">
            <div
              className="grid grid-cols-5 sm:flex sm:flex-nowrap items-center p-1 bg-slate-900/90 border border-slate-800 rounded-xl gap-0.5 sm:gap-1"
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
                  title={modeLocked ? '課題クリアで解放' : undefined}
                  onClick={() => onChangeOpponentMode(opt.id)}
                  className={`min-h-[36px] sm:min-h-0 px-1.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    opponentMode === opt.id
                      ? opt.id === 'local_pvp'
                        ? 'bg-rose-500 text-white font-bold'
                        : 'bg-sky-400 text-slate-950 font-bold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <span className="sm:hidden">{opt.mobileLabel}</span>
                  <span className="hidden sm:inline">
                    {modeLocked ? `🔒${opt.label}` : opt.label}
                  </span>
                </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between lg:justify-end gap-2">
              {isLocalPvp ? (
                <div
                  className="grid grid-cols-2 sm:flex items-center p-0.5 bg-slate-900 border border-slate-800 rounded-xl gap-1 flex-1 sm:flex-initial"
                  role="group"
                  aria-label="プレイヤー編成切替"
                >
                  <button
                    type="button"
                    onClick={() => setEditingSide('p1')}
                    className={`min-h-[36px] sm:min-h-0 px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer whitespace-nowrap ${
                      activeTab === 'p1'
                        ? 'bg-sky-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    1P 編成
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingSide('p2')}
                    className={`min-h-[36px] sm:min-h-0 px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer whitespace-nowrap ${
                      activeTab === 'p2'
                        ? 'bg-rose-500 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    2P 編成
                  </button>
                </div>
              ) : opponentMode === 'dummy' ? (
                <span className="text-xs text-slate-400">
                  直進ダミー（練習用）
                </span>
              ) : (
                <div
                  className="grid grid-cols-3 sm:flex items-center p-0.5 bg-slate-900 border border-slate-800 rounded-xl gap-0.5 sm:gap-1 flex-1 sm:flex-initial"
                  role="group"
                  aria-label="CPU難易度選択"
                >
                  {DIFFICULTY_OPTIONS.map((diff) => {
                    const meta = CPU_DIFFICULTY_META[diff];
                    const active = cpuDifficulty === diff;
                    return (
                      <button
                        key={diff}
                        type="button"
                        data-difficulty={diff}
                        onClick={() => onChangeCpuDifficulty(diff)}
                        className={`min-h-[36px] sm:min-h-0 px-2.5 sm:px-3 py-1.5 text-xs rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? diff === 'hard'
                              ? 'bg-amber-400 text-slate-950 font-bold'
                              : diff === 'easy'
                                ? 'bg-emerald-400 text-slate-950 font-bold'
                                : 'bg-sky-400 text-slate-950 font-bold'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {meta.label}
                      </button>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={onToggleTimer}
                className={`min-h-[36px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  timerEnabled
                    ? 'bg-amber-500/15 border-amber-400/60 text-amber-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                制限: {timerEnabled ? '15秒' : 'なし'}
              </button>
            </div>
          </div>

          {/* 2. Equipped 3-Slot Deck Strip (Focal Anchor — click a slot to edit it) */}
          <div>
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-bold text-slate-200">
                {isLocalPvp
                  ? `${activeTab === 'p1' ? '1P' : '2P'} 装備中の3枠`
                  : '装備中のスキル（枠を押して入替）'}
              </span>
              {!hasMoveSkill ? (
                <span className="text-[11px] font-medium text-amber-300">
                  ※移動技なし（位置取りに注意）
                </span>
              ) : (
                <span className="hidden sm:inline text-[11px] text-slate-400">
                  タップ1 ＋ なぞる1 ＋ 長押しULT1
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5 sm:gap-3">
              {renderSlotCard({
                slot: 'swipe',
                slotLabel: 'なぞる技',
                mobileSlotLabel: 'なぞる',
                gestureText: 'スワイプ',
                skillId: equippedSwipeId,
                accentRing: 'border-sky-400/90 shadow-md shadow-sky-500/10',
              })}
              {renderSlotCard({
                slot: 'tap',
                slotLabel: 'タップ技',
                mobileSlotLabel: 'タップ',
                gestureText: 'タップ',
                skillId: equippedTapId,
                accentRing: 'border-amber-400/90 shadow-md shadow-amber-500/10',
              })}
              {renderSlotCard({
                slot: 'ult',
                slotLabel: '奥義 ULT',
                mobileSlotLabel: 'ULT',
                gestureText: '長押し＋なぞる',
                skillId: activeUlt,
                accentRing: 'border-purple-400/90 shadow-md shadow-purple-500/10',
              })}
            </div>
          </div>

          {/* 3. Single-Category Skill Catalog (switched by clicking the 3 Equipped Slot cards above) */}
          <div className="pt-1 border-t border-slate-800/90">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="text-xs font-bold text-slate-200">
                {activeCategory === 'swipe'
                  ? `なぞる技を選択（${SWIPE_CORE_SKILL_IDS.length}種）`
                  : activeCategory === 'tap'
                    ? `タップ技を選択（${TAP_CORE_SKILL_IDS.length}種）`
                    : `奥義 ULTを選択（${ALL_ULT_SKILL_IDS.length}種）`}
              </span>

              <span className="hidden sm:inline text-xs text-slate-400">
                {activeCategory === 'swipe'
                  ? '盤面をなぞって発動する移動・投擲技'
                  : activeCategory === 'tap'
                    ? '盤面タップで発動する設置・防衛技'
                    : 'ゲージ100%時にインク0で放つ奥義'}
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
                    className={`text-left px-2.5 py-2.5 sm:px-3 sm:py-3 rounded-xl border transition-all duration-100 active:scale-[0.98] cursor-pointer flex items-center gap-2.5 min-h-[54px] ${locked ? 'opacity-50 cursor-not-allowed ' : ''}${
                      selected
                        ? isUlt
                          ? 'bg-purple-950/45 border-purple-400 text-slate-100'
                          : activeTab === 'p2'
                            ? 'bg-slate-800/95 border-rose-400 text-slate-100'
                            : 'bg-slate-800/95 border-sky-400 text-slate-100'
                        : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border"
                      style={{
                        borderColor: selected
                          ? sk.accentColor
                          : 'rgba(148,163,184,0.2)',
                        color: selected ? sk.accentColor : '#94A3B8',
                        backgroundColor: 'rgba(11, 17, 27, 0.85)',
                      }}
                    >
                      <SkillIcon skillId={id} className="w-[18px] h-[18px]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-xs sm:text-[13px] text-slate-100 truncate">
                        <span className="sm:hidden">{sk.shortName}</span>
                        <span className="hidden sm:inline">
                          {sk.name.replace(/^ULT:\s*/, '')}
                        </span>
                      </div>
                      <div className="text-[10.5px] sm:text-[11px] text-slate-400 truncate mt-0.5">
                        {locked ? (
                          <span>🔒 課題クリアで解放</span>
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
            className="pt-2.5 border-t border-slate-800/80 h-[84px] sm:h-[58px] overflow-y-auto flex items-start gap-2.5 text-xs sm:text-[13px] text-slate-300 leading-snug"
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

          {/* 5. Persistent Progress / Unlocks (localStorage) */}
          <div
            data-progress-panel="true"
            className="pt-2.5 border-t border-slate-800/80 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-200">進行度・解放状況</span>
              <span className="text-slate-400">
                課題 {progress.clearedPuzzleIds.length}/{PUZZLES.length} クリア
                {' · '}
                3連戦{' '}
                {progress.gauntletCleared
                  ? '制覇済み'
                  : progress.gauntletBestStage > 0
                    ? `最高 STAGE ${progress.gauntletBestStage} 到達`
                    : '未制覇'}
                {' · '}
                通算 {progress.totalWins} 勝
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {PUZZLES.map((pz, i) => {
                const cleared = progress.clearedPuzzleIds.includes(pz.id);
                return (
                  <button
                    key={pz.id}
                    type="button"
                    data-puzzle-index={i}
                    data-puzzle-cleared={cleared || undefined}
                    onClick={() => onStartPuzzle(i)}
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                      cleared
                        ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-300'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {cleared ? '✓ ' : ''}
                    {pz.title}
                  </button>
                );
              })}
            </div>

            <ul className="grid sm:grid-cols-2 gap-x-4 gap-y-1 text-[11px] leading-snug">
              {getUnlockCatalog(
                progress,
                (id) => SKILLS[id].name.replace(/^ULT:\s*/, ''),
                (mode) =>
                  OPPONENT_OPTIONS.find((o) => o.id === mode)?.label ?? mode,
                (puzzleId) =>
                  PUZZLES.find((pz) => pz.id === puzzleId)?.title ?? puzzleId
              ).map((def) => (
                <li
                  key={`${def.kind}:${def.id}`}
                  className={def.unlocked ? 'text-emerald-300' : 'text-slate-500'}
                >
                  {def.unlocked ? '✓ 解放済み' : '🔒 未解放'}：{def.label}
                  <span className="text-slate-500">（{def.conditionLabel}）</span>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-300 mr-1">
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
                    title={skinLocked ? skin.unlockHint : skin.name}
                    onClick={() => onSelectSkin(skinId)}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors ${
                      skinSelected
                        ? 'bg-slate-800 border-slate-300 text-slate-100'
                        : 'bg-slate-900 border-slate-800 text-slate-300'
                    } ${skinLocked ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:border-slate-600'}`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-3 h-3 rounded-full shrink-0 border border-white/30"
                      style={{ backgroundColor: skin.color }}
                    />
                    {skinLocked ? `🔒${skin.name}` : skin.name}
                    {skinSelected ? '（使用中）' : ''}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Clean Bottom CTA Dock */}
      <div className="shrink-0 w-full bg-[#0B111B]/95 backdrop-blur-md border-t border-slate-800/90 px-3 sm:px-6 py-2.5 pb-[max(0.6rem,env(safe-area-inset-bottom))]">
        <div className="w-full max-w-5xl mx-auto flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 sm:gap-4">
          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400 truncate">
            <span>キー操作: W 待機 · Z 戻す · Space 実行</span>
          </div>

          <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
            <button
              type="button"
              data-puzzle-start="true"
              onClick={() => onStartPuzzle(0)}
              className="min-h-[46px] px-3 sm:px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 hover:text-amber-300 font-medium text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              詰めデュエル
            </button>
            <button
              type="button"
              data-survival-start="true"
              disabled={selectedLoadout.length !== MAX_CORE_LOADOUT}
              onClick={onStartSurvival}
              className="min-h-[46px] px-3 sm:px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 hover:text-emerald-300 font-medium text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
            >
              3連戦
            </button>
            <button
              type="button"
              data-start="true"
              disabled={!isReady}
              onClick={onStartBattle}
              className={`flex-1 sm:flex-initial min-h-[46px] px-6 sm:px-10 py-2.5 rounded-xl font-bold text-sm sm:text-base transition-all duration-100 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer ${
                isReady
                  ? 'bg-sky-400 hover:bg-sky-300 text-slate-950 shadow-lg shadow-sky-500/20'
                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
              }`}
            >
              {isLocalPvp ? '2P対戦開始' : '対戦開始'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
