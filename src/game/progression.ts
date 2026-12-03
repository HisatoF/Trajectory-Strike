import { PUZZLES } from './puzzles';
import { OpponentMode, UltSkillId } from './types';

/**
 * 永続進行 (localStorage) — セッションを跨ぐ動機づけのための保存層。
 *
 * 解放ルール（既存コンテンツへの対応）:
 * - ULT: ult_cross_slash のみ初期解放。残りは課題（詰めデュエル）の
 *   クリアで1つずつ解放する。
 * - スキン（自機カラー）: 初期スキン以外は、3連戦（ガントレット）制覇と
 *   課題全制覇で解放する。
 * - 相手モード: counter_shield / rush_trap は課題クリアで解放する。
 *   ガントレット内部の敵編成はこの解放状態に依存しない（従来どおり動く）。
 */

export const PROGRESS_STORAGE_KEY = 'trajectory-strike:progress:v1';

export type SkinId = 'azure' | 'gold_champion' | 'void_phantom';

export interface SkinDef {
  id: SkinId;
  name: string;
  /** 自機のメインカラー (renderer の drawUnit で使用) */
  color: string;
  /** 自機の影・輪郭カラー */
  darkColor: string;
  unlockHint: string;
}

export const SKINS: Record<SkinId, SkinDef> = {
  azure: {
    id: 'azure',
    name: '蒼軌アジュール',
    color: '#38BDF8',
    darkColor: '#0369A1',
    unlockHint: '初期スキン',
  },
  gold_champion: {
    id: 'gold_champion',
    name: '黄金チャンピオン',
    color: '#FBBF24',
    darkColor: '#92400E',
    unlockHint: '3連戦（ガントレット）制覇で解放',
  },
  void_phantom: {
    id: 'void_phantom',
    name: '虚空ファントム',
    color: '#A78BFA',
    darkColor: '#6D28D9',
    unlockHint: `課題を全${PUZZLES.length}問クリアで解放`,
  },
};

export const ALL_SKIN_IDS: SkinId[] = [
  'azure',
  'gold_champion',
  'void_phantom',
];

export interface ProgressState {
  version: 1;
  /** 3連戦を最終ステージまで勝ち抜いたか */
  gauntletCleared: boolean;
  /** 3連戦で到達した最高ステージ (0 = 未到達) */
  gauntletBestStage: number;
  /** クリア済み課題の id (PUZZLES の id と対応) */
  clearedPuzzleIds: string[];
  /** 通常対戦・3連戦での通算勝利数 */
  totalWins: number;
  /** 選択中のスキン (未解放なら azure にフォールバックする) */
  selectedSkinId: SkinId;
}

export const DEFAULT_PROGRESS: ProgressState = {
  version: 1,
  gauntletCleared: false,
  gauntletBestStage: 0,
  clearedPuzzleIds: [],
  totalWins: 0,
  selectedSkinId: 'azure',
};

/** 課題クリアで解放される ULT（課題の並び順に対応） */
export const PUZZLE_ULT_UNLOCKS: Record<string, UltSkillId> = {
  puzzle_wait_feint: 'ult_arc_nova',
  puzzle_dodge_trap: 'ult_gravity_collapse',
  puzzle_ult_break: 'ult_twin_phantom',
};

/** 課題クリアで解放される相手モード */
export const PUZZLE_OPPONENT_UNLOCKS: Record<string, OpponentMode> = {
  puzzle_wait_feint: 'counter_shield',
  puzzle_dodge_trap: 'rush_trap',
};

export interface UnlockDef {
  kind: 'ult' | 'skin' | 'opponent';
  id: string;
  label: string;
  conditionLabel: string;
  unlocked: boolean;
}

function isSkinId(value: unknown): value is SkinId {
  return (
    value === 'azure' || value === 'gold_champion' || value === 'void_phantom'
  );
}

export function isUltUnlocked(
  progress: ProgressState,
  ultId: UltSkillId
): boolean {
  if (ultId === 'ult_cross_slash') return true;
  return Object.entries(PUZZLE_ULT_UNLOCKS).some(
    ([puzzleId, unlockedUlt]) =>
      unlockedUlt === ultId && progress.clearedPuzzleIds.includes(puzzleId)
  );
}

export function isOpponentModeUnlocked(
  progress: ProgressState,
  mode: OpponentMode
): boolean {
  if (mode !== 'counter_shield' && mode !== 'rush_trap') return true;
  return Object.entries(PUZZLE_OPPONENT_UNLOCKS).some(
    ([puzzleId, unlockedMode]) =>
      unlockedMode === mode && progress.clearedPuzzleIds.includes(puzzleId)
  );
}

export function isSkinUnlocked(
  progress: ProgressState,
  skinId: SkinId
): boolean {
  if (skinId === 'azure') return true;
  if (skinId === 'gold_champion') return progress.gauntletCleared;
  // void_phantom: 通常課題（全12問、週替わりは除く）を全てクリア
  return PUZZLES.every((p) => progress.clearedPuzzleIds.includes(p.id));
}

export function getSelectedSkin(progress: ProgressState): SkinDef {
  return isSkinUnlocked(progress, progress.selectedSkinId)
    ? SKINS[progress.selectedSkinId]
    : SKINS.azure;
}

/** TitleScreen の解放状況パネル用カタログ */
export function getUnlockCatalog(
  progress: ProgressState,
  ultLabel: (id: UltSkillId) => string,
  opponentLabel: (mode: OpponentMode) => string,
  puzzleTitle: (puzzleId: string) => string
): UnlockDef[] {
  const defs: UnlockDef[] = [];
  for (const [puzzleId, ultId] of Object.entries(PUZZLE_ULT_UNLOCKS)) {
    defs.push({
      kind: 'ult',
      id: ultId,
      label: `ULT「${ultLabel(ultId)}」`,
      conditionLabel: `課題「${puzzleTitle(puzzleId)}」クリア`,
      unlocked: isUltUnlocked(progress, ultId),
    });
  }
  for (const [puzzleId, mode] of Object.entries(PUZZLE_OPPONENT_UNLOCKS)) {
    defs.push({
      kind: 'opponent',
      id: mode,
      label: `相手モード「${opponentLabel(mode)}」`,
      conditionLabel: `課題「${puzzleTitle(puzzleId)}」クリア`,
      unlocked: isOpponentModeUnlocked(progress, mode),
    });
  }
  for (const skinId of ALL_SKIN_IDS) {
    if (skinId === 'azure') continue;
    defs.push({
      kind: 'skin',
      id: skinId,
      label: `スキン「${SKINS[skinId].name}」`,
      conditionLabel: SKINS[skinId].unlockHint.replace(/で解放$/, ''),
      unlocked: isSkinUnlocked(progress, skinId),
    });
  }
  return defs;
}

function normalizeProgress(raw: unknown): ProgressState {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PROGRESS };
  const r = raw as Partial<ProgressState>;
  const clearedPuzzleIds = Array.isArray(r.clearedPuzzleIds)
    ? Array.from(
        new Set(r.clearedPuzzleIds.filter((id) => typeof id === 'string'))
      )
    : [];
  const normalized: ProgressState = {
    version: 1,
    gauntletCleared: r.gauntletCleared === true,
    gauntletBestStage:
      typeof r.gauntletBestStage === 'number' && r.gauntletBestStage > 0
        ? Math.floor(r.gauntletBestStage)
        : 0,
    clearedPuzzleIds,
    totalWins:
      typeof r.totalWins === 'number' && r.totalWins > 0
        ? Math.floor(r.totalWins)
        : 0,
    selectedSkinId: isSkinId(r.selectedSkinId) ? r.selectedSkinId : 'azure',
  };
  if (!isSkinUnlocked(normalized, normalized.selectedSkinId)) {
    normalized.selectedSkinId = 'azure';
  }
  return normalized;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // localStorage が使えない環境では永続化しない
  }
  return null;
}

export function loadProgress(
  storage: StorageLike | null = defaultStorage()
): ProgressState {
  if (!storage) return { ...DEFAULT_PROGRESS };
  try {
    const raw = storage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    return normalizeProgress(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function saveProgress(
  progress: ProgressState,
  storage: StorageLike | null = defaultStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // 保存失敗（容量超過・プライベートモード等）はゲーム進行を止めない
  }
}

/** 課題クリアを記録する。変化がなければ同じ参照を返す（冪等）。 */
export function recordPuzzleClear(
  progress: ProgressState,
  puzzleId: string
): ProgressState {
  if (progress.clearedPuzzleIds.includes(puzzleId)) return progress;
  return {
    ...progress,
    clearedPuzzleIds: [...progress.clearedPuzzleIds, puzzleId],
  };
}

/** 3連戦のステージ到達／制覇を記録する。変化がなければ同じ参照を返す。 */
export function recordGauntletStageClear(
  progress: ProgressState,
  stage: number,
  totalStages: number
): ProgressState {
  const cleared = progress.gauntletCleared || stage >= totalStages;
  const best = Math.max(progress.gauntletBestStage, stage);
  if (cleared === progress.gauntletCleared && best === progress.gauntletBestStage) {
    return progress;
  }
  return { ...progress, gauntletCleared: cleared, gauntletBestStage: best };
}

/** 通常対戦・3連戦での勝利を1勝加算する。 */
export function recordMatchWin(progress: ProgressState): ProgressState {
  return { ...progress, totalWins: progress.totalWins + 1 };
}

/** 未解放スキンの選択は無視する。 */
export function selectSkin(
  progress: ProgressState,
  skinId: SkinId
): ProgressState {
  if (!isSkinUnlocked(progress, skinId)) return progress;
  if (progress.selectedSkinId === skinId) return progress;
  return { ...progress, selectedSkinId: skinId };
}
