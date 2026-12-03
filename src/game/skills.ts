import { CoreSkillId, SkillDef, SkillId, UltSkillId, Vec2 } from './types';

export const ARENA_SIZE = 600;
export const ARENA_CENTER = { x: 300, y: 300 };
export const ARENA_BASE_RADIUS = 265;
export const ARENA_MIN_RADIUS = 140;
export const UNIT_RADIUS = 17;
export const MAX_HP = 100;
export const MAX_AP = 3;
export const MAX_INK = 360;
export const MAX_CORE_LOADOUT = 2;
export const MAX_ULT_CHARGE = 100;
export const RESOLUTION_DURATION = 3.0;
export const RING_BURN_DAMAGE = 10;
export const ULT_HOLD_MS = 380;
export const SHIELD_DEPLOY_RADIUS = 115;

export function getSafeArenaRadius(turn: number): number {
  if (turn <= 3) return ARENA_BASE_RADIUS;
  return Math.max(ARENA_MIN_RADIUS, ARENA_BASE_RADIUS - (turn - 3) * 18);
}

export const SKILLS: Record<SkillId, SkillDef> = {
  dash_slash: {
    id: 'dash_slash',
    name: 'ダッシュ斬り',
    shortName: 'ダッシュ斬',
    inputType: 'swipe',
    category: 'attack',
    gestureHint: 'なぞる',
    apCost: 1,
    inkPerPx: 1.0,
    minLength: 24,
    maxLength: 260,
    speed: 280,
    damage: 24,
    windup: 0.06,
    activeDuration: 0,
    timelineAdvance: 0,
    radius: 22,
    description: '軌跡に沿って高速移動し、すれ違った敵を斬る攻防一体の主力技。',
    tacticalRole: '移動＋近接 (24 DMG)',
    accentColor: '#38BDF8',
  },
  slash_wave: {
    id: 'slash_wave',
    name: '斬撃波',
    shortName: '斬撃波',
    inputType: 'swipe',
    category: 'attack',
    gestureHint: 'なぞる',
    apCost: 1,
    inkPerPx: 0.75,
    minLength: 30,
    maxLength: 340,
    speed: 330,
    damage: 18,
    windup: 0.06,
    activeDuration: 0,
    timelineAdvance: 0.3,
    radius: 16,
    description: 'その場から指定軌跡へ斬撃弾を飛ばす。線の長さで到達時間が変わる。',
    tacticalRole: '遠隔弾道 (18 DMG)',
    accentColor: '#60A5FA',
  },
  meteor_trap: {
    id: 'meteor_trap',
    name: 'メテオ・トラップ',
    shortName: 'メテオ罠',
    inputType: 'tap',
    category: 'attack',
    gestureHint: 'タップ',
    apCost: 1,
    inkPerPx: 0,
    minLength: 0,
    maxLength: 0,
    speed: 0,
    damage: 32,
    windup: 0,
    activeDuration: 1.5,
    timelineAdvance: 0.25,
    radius: 52,
    description: 'タップ地点に1.5秒後に爆発する高火力エリアを設置。終点読みの要。',
    tacticalRole: '1.5s後爆破 (32 DMG)',
    accentColor: '#F59E0B',
  },
  step_evade: {
    id: 'step_evade',
    name: 'ステップ回避',
    shortName: 'ステップ',
    inputType: 'swipe',
    category: 'defense',
    gestureHint: 'なぞる',
    apCost: 1,
    inkPerPx: 0.5,
    minLength: 24,
    maxLength: 195,
    speed: 370,
    damage: 0,
    windup: 0,
    activeDuration: 0.45,
    timelineAdvance: 0,
    radius: 18,
    description: '軌跡へ高速移動。開始0.45秒間は無敵で攻撃をすり抜け、回避成功でULT大幅増加＋次撃+8強化。',
    tacticalRole: '0.45s無敵 · 回避強化(+8)',
    accentColor: '#2DD4BF',
  },
  energy_shield: {
    id: 'energy_shield',
    name: 'エネルギー盾',
    shortName: 'エネ盾',
    inputType: 'swipe',
    category: 'defense',
    gestureHint: 'なぞる',
    apCost: 1,
    inkPerPx: 0.85,
    minLength: 28,
    maxLength: 165,
    speed: 0,
    damage: 0,
    windup: 0,
    activeDuration: 1.5,
    timelineAdvance: 0.85,
    radius: 12,
    description: '自機から半径115以内になぞった線上に防御壁を1.5秒間展開。斬撃波を消し突進をスタン。',
    tacticalRole: '半径115以内の盾壁 (1.5s)',
    accentColor: '#34D399',
  },
  parry_stance: {
    id: 'parry_stance',
    name: 'パリィ構え',
    shortName: 'パリィ',
    inputType: 'tap',
    category: 'defense',
    gestureHint: 'タップ',
    apCost: 1,
    inkPerPx: 0,
    minLength: 0,
    maxLength: 0,
    speed: 0,
    damage: 22,
    windup: 0,
    activeDuration: 0.65,
    timelineAdvance: 0.95,
    radius: 26,
    description: '0.65秒間構えて近接突進を22反撃。遠距離弾・爆発は防げず、終了後0.3秒の隙がある。',
    tacticalRole: '近接反撃 0.65s (隙0.3s)',
    accentColor: '#FBBF24',
  },
  dash_cross: {
    id: 'dash_cross',
    name: 'クロスステップ斬',
    shortName: 'クロス斬',
    inputType: 'swipe',
    category: 'attack',
    gestureHint: 'なぞる',
    apCost: 1,
    inkPerPx: 1.0,
    minLength: 32,
    maxLength: 235,
    speed: 310,
    damage: 24,
    windup: 0.05,
    activeDuration: 0,
    timelineAdvance: 0,
    radius: 54,
    description: '軌跡へ素早く踏み込み、移動完了地点で広範囲(r54)のX字クロス斬りを放つ。',
    tacticalRole: '終点広域クロス斬 (24 DMG)',
    accentColor: '#A3E635',
  },
  boomerang_blade: {
    id: 'boomerang_blade',
    name: 'ブーメラン刃',
    shortName: 'ブーメラン',
    inputType: 'swipe',
    category: 'attack',
    gestureHint: 'なぞる',
    apCost: 1,
    inkPerPx: 0.7,
    minLength: 34,
    maxLength: 240,
    speed: 320,
    damage: 12,
    windup: 0.06,
    activeDuration: 0,
    timelineAdvance: 0.35,
    radius: 16,
    description: 'その場から回転刃を飛ばし、終点到達後に自機へ戻ってくる往復軌道攻撃（往12・復14）。',
    tacticalRole: '往復貫通刃 (12＋14 DMG)',
    accentColor: '#FDE047',
  },
  anchor_hook: {
    id: 'anchor_hook',
    name: 'アンカー・フック',
    shortName: 'フック',
    inputType: 'swipe',
    category: 'attack',
    gestureHint: 'なぞる',
    apCost: 1,
    inkPerPx: 0.75,
    minLength: 36,
    maxLength: 280,
    speed: 440,
    damage: 10,
    windup: 0.05,
    activeDuration: 0,
    timelineAdvance: 0.4,
    radius: 15,
    description: '高速の鎖を射出し、命中した敵に10 DMGを与えて自機方向へ大きく引き寄せる。パリィ不可。',
    tacticalRole: '高速引寄鎖 (10 DMG)',
    accentColor: '#FDBA74',
  },
  gravity_well: {
    id: 'gravity_well',
    name: '重力パルス',
    shortName: '重力場',
    inputType: 'tap',
    category: 'attack',
    gestureHint: 'タップ',
    apCost: 1,
    inkPerPx: 0,
    minLength: 0,
    maxLength: 0,
    speed: 0,
    damage: 10,
    windup: 0,
    activeDuration: 1.45,
    timelineAdvance: 0.25,
    radius: 88,
    description: 'タップ地点に1.45秒間、敵を引き寄せる重力場を展開し捕捉時に10 DMG。軌跡を曲げパリィを無視。',
    tacticalRole: '引寄干渉 · 10DMG (1.45s)',
    accentColor: '#818CF8',
  },
  shockwave: {
    id: 'shockwave',
    name: 'ショックウェーブ',
    shortName: '衝撃波',
    inputType: 'tap',
    category: 'attack',
    gestureHint: 'タップ',
    apCost: 1,
    inkPerPx: 0,
    minLength: 0,
    maxLength: 0,
    speed: 0,
    damage: 12,
    windup: 0.06,
    activeDuration: 0.25,
    timelineAdvance: 0.45,
    radius: 75,
    description: '自機周囲(r75)に即座に衝撃波を放ち、12 DMG＋強ノックバックで吹き飛ばす。パリィ不可。',
    tacticalRole: '自機周囲弾飛 (12 DMG)',
    accentColor: '#FB923C',
  },
  smoke_decoy: {
    id: 'smoke_decoy',
    name: 'スモーク・デコイ',
    shortName: 'デコイ罠',
    inputType: 'tap',
    category: 'defense',
    gestureHint: 'タップ',
    apCost: 1,
    inkPerPx: 0,
    minLength: 0,
    maxLength: 0,
    speed: 0,
    damage: 16,
    windup: 0,
    activeDuration: 1.2,
    timelineAdvance: 0.35,
    radius: 36,
    description: '1.2秒間残る煙幕デコイを設置。敵の突進や弾が触れると起爆し、16 DMG＋0.45sスタン＆弾消滅。',
    tacticalRole: '接触迎撃罠 (16D+スタン)',
    accentColor: '#CBD5E1',
  },
  chrono_field: {
    id: 'chrono_field',
    name: 'クロノ・フィールド',
    shortName: '時間減速',
    inputType: 'tap',
    category: 'defense',
    gestureHint: 'タップ',
    apCost: 1,
    inkPerPx: 0,
    minLength: 0,
    maxLength: 0,
    speed: 0,
    damage: 0,
    windup: 0,
    activeDuration: 1.8,
    timelineAdvance: 0.35,
    radius: 85,
    description: 'タップ地点に1.8秒間の減速結界(r85)を展開。結界内の敵移動と敵弾速を0.5倍に遅らせる。',
    tacticalRole: '移動・弾速0.5倍 (1.8s)',
    accentColor: '#22D3EE',
  },
  mirage_step: {
    id: 'mirage_step',
    name: 'ミラージュ・ステップ',
    shortName: '残像移動',
    inputType: 'swipe',
    category: 'defense',
    gestureHint: 'なぞる',
    apCost: 1,
    inkPerPx: 0.65,
    minLength: 28,
    maxLength: 210,
    speed: 350,
    damage: 0,
    windup: 0,
    activeDuration: 0.9,
    timelineAdvance: 0,
    radius: 26,
    description: '軌跡へ素早く移動し、出発地点に0.9秒残る分身残像を設置。敵攻撃を1回身代わり無効化しULT+15%。',
    tacticalRole: '分身身代わり · ULT+15%',
    accentColor: '#5EEAD4',
  },
  ult_cross_slash: {
    id: 'ult_cross_slash',
    name: 'ULT: 空間断絶',
    shortName: '空間断絶',
    inputType: 'swipe',
    category: 'ult',
    gestureHint: '長押し＋なぞる',
    apCost: 1,
    inkPerPx: 0, // ULT costs 0 ink!
    minLength: 36,
    maxLength: 320,
    speed: 440,
    damage: 36,
    windup: 0.04,
    activeDuration: 0.45, // delayed rift explosion along trajectory
    timelineAdvance: 0,
    radius: 26,
    description: '長押し＋なぞった軌跡へ高速突進し、0.45秒後に空間裂傷が追撃爆発。盾破壊。',
    tacticalRole: '盾破壊＋追撃 (最大36 DMG)',
    accentColor: '#C084FC',
    isUlt: true,
  },
  ult_arc_nova: {
    id: 'ult_arc_nova',
    name: 'ULT: アークノヴァ',
    shortName: 'アークノヴァ',
    inputType: 'tap',
    category: 'ult',
    gestureHint: '長押し＋なぞる',
    apCost: 1,
    inkPerPx: 0,
    minLength: 0,
    maxLength: 0,
    speed: 0,
    damage: 40,
    windup: 0,
    activeDuration: 0.85, // fast 0.85s detonation
    timelineAdvance: 0.2,
    radius: 92,
    description: '長押し＋なぞって爆撃位置を指定。0.85秒後に広範囲（半径92）を軌道爆撃。',
    tacticalRole: '広域爆撃 (40 DMG)',
    accentColor: '#F472B6',
    isUlt: true,
  },
  ult_gravity_collapse: {
    id: 'ult_gravity_collapse',
    name: 'ULT: グラビティ・コラプス',
    shortName: '重力崩壊',
    inputType: 'tap',
    category: 'ult',
    gestureHint: '長押し＋なぞる',
    apCost: 1,
    inkPerPx: 0,
    minLength: 0,
    maxLength: 0,
    speed: 0,
    damage: 42,
    windup: 0,
    activeDuration: 0.95,
    timelineAdvance: 0.25,
    radius: 105,
    description: '長押し＋なぞって指定した半径105領域へ敵を強吸引し、0.4sと0.95sの2段階重力圧壊で合計42 DMG。',
    tacticalRole: '超吸引＋2段圧壊 (42 DMG)',
    accentColor: '#A5B4FC',
    isUlt: true,
  },
  ult_twin_phantom: {
    id: 'ult_twin_phantom',
    name: 'ULT: ツイン・ファントム',
    shortName: '双幻斬撃',
    inputType: 'swipe',
    category: 'ult',
    gestureHint: '長押し＋なぞる',
    apCost: 1,
    inkPerPx: 0,
    minLength: 36,
    maxLength: 300,
    speed: 410,
    damage: 42,
    windup: 0.04,
    activeDuration: 0.32, // phantom stagger
    timelineAdvance: 0,
    radius: 24,
    description: '長押し＋なぞった軌道へ本体が突進斬(20)、0.32s後に鏡映軌道の幻影が挟撃(22)。双方が盾破壊。',
    tacticalRole: '鏡映分身挟撃 (最大42 DMG)',
    accentColor: '#E879F9',
    isUlt: true,
  },
};

export const TAP_CORE_SKILL_IDS: CoreSkillId[] = [
  'meteor_trap',
  'parry_stance',
  'gravity_well',
  'shockwave',
  'smoke_decoy',
  'chrono_field',
];

export const SWIPE_CORE_SKILL_IDS: CoreSkillId[] = [
  'dash_slash',
  'dash_cross',
  'slash_wave',
  'boomerang_blade',
  'anchor_hook',
  'step_evade',
  'mirage_step',
  'energy_shield',
];

export const ALL_CORE_SKILL_IDS: CoreSkillId[] = [
  ...TAP_CORE_SKILL_IDS,
  ...SWIPE_CORE_SKILL_IDS,
];

export const ALL_ULT_SKILL_IDS: UltSkillId[] = [
  'ult_cross_slash',
  'ult_arc_nova',
  'ult_gravity_collapse',
  'ult_twin_phantom',
];

export function isUnitMoveSkill(skillId: SkillId): boolean {
  return (
    skillId === 'dash_slash' ||
    skillId === 'dash_cross' ||
    skillId === 'step_evade' ||
    skillId === 'mirage_step' ||
    skillId === 'ult_cross_slash' ||
    skillId === 'ult_twin_phantom'
  );
}

export function isAnchorOriginSwipeSkill(skillId: SkillId): boolean {
  return (
    isUnitMoveSkill(skillId) ||
    skillId === 'slash_wave' ||
    skillId === 'boomerang_blade' ||
    skillId === 'anchor_hook'
  );
}

export function isAnchorTapSkill(skillId: SkillId): boolean {
  return skillId === 'parry_stance' || skillId === 'shockwave';
}

export const DEFAULT_PLAYER_LOADOUT: CoreSkillId[] = [
  'dash_slash',
  'meteor_trap',
];

export const DEFAULT_PLAYER_ULT: UltSkillId = 'ult_cross_slash';

export const DEFAULT_ENEMY_LOADOUT: CoreSkillId[] = [
  'dash_slash',
  'parry_stance',
];

export const DEFAULT_ENEMY_ULT: UltSkillId = 'ult_arc_nova';

export const ANCHOR_NEAR_THRESHOLD = 58;

/**
 * Pure 1-to-1 gesture resolver for 2-skill loadouts (1 Tap skill + 1 Swipe skill):
 * - Tap gesture -> player's equipped Tap skill
 * - Swipe gesture -> player's equipped Swipe skill
 * - Explicit ULT remains active until cast or deselected
 */
export function resolveSmartSkillForGesture(params: {
  gesture: 'tap' | 'swipe';
  startPt: Vec2;
  dragEndPt?: Vec2;
  anchorPos: Vec2;
  enemyPos?: Vec2;
  loadout: CoreSkillId[];
  currentSelected: SkillId;
  smartEnabled: boolean;
}): SkillId {
  const {
    gesture,
    startPt,
    dragEndPt,
    anchorPos,
    enemyPos,
    loadout,
    currentSelected,
    smartEnabled,
  } = params;

  if (SKILLS[currentSelected]?.isUlt) {
    return currentSelected;
  }

  if (!smartEnabled) {
    return currentSelected;
  }

  const tapSkills = loadout.filter((id) => SKILLS[id].inputType === 'tap');
  const swipeSkills = loadout.filter((id) => SKILLS[id].inputType === 'swipe');

  if (gesture === 'tap') {
    if (tapSkills.length === 1) return tapSkills[0];
    const distFromAnchor = Math.hypot(
      startPt.x - anchorPos.x,
      startPt.y - anchorPos.y
    );
    const nearAnchor = distFromAnchor <= ANCHOR_NEAR_THRESHOLD;
    if (nearAnchor && tapSkills.includes('parry_stance')) return 'parry_stance';
    if (!nearAnchor && tapSkills.includes('meteor_trap')) return 'meteor_trap';
    return tapSkills[0] ?? currentSelected;
  }

  // gesture === 'swipe'
  if (swipeSkills.length === 1) return swipeSkills[0];

  // Fallback disambiguation if multiple swipe skills are ever supplied in tests
  const distFromAnchor = Math.hypot(
    startPt.x - anchorPos.x,
    startPt.y - anchorPos.y
  );
  const nearAnchor = distFromAnchor <= ANCHOR_NEAR_THRESHOLD;
  const dragDx = dragEndPt ? dragEndPt.x - startPt.x : 0;
  const dragDy = dragEndPt ? dragEndPt.y - startPt.y : 0;
  const dragLen = Math.hypot(dragDx, dragDy);

  if (nearAnchor) {
    if (
      swipeSkills.includes('dash_slash') &&
      swipeSkills.includes('step_evade') &&
      dragLen >= 10 &&
      enemyPos
    ) {
      const toEnemyX = enemyPos.x - anchorPos.x;
      const toEnemyY = enemyPos.y - anchorPos.y;
      const toEnemyLen = Math.hypot(toEnemyX, toEnemyY) || 1;
      const dot =
        (dragDx / dragLen) * (toEnemyX / toEnemyLen) +
        (dragDy / dragLen) * (toEnemyY / toEnemyLen);
      return dot >= -0.05 ? 'dash_slash' : 'step_evade';
    }
    if (swipeSkills.includes('dash_slash')) return 'dash_slash';
    if (swipeSkills.includes('step_evade')) return 'step_evade';
  } else {
    if (
      swipeSkills.includes('energy_shield') &&
      swipeSkills.includes('slash_wave') &&
      dragLen >= 10
    ) {
      const ax = startPt.x - anchorPos.x;
      const ay = startPt.y - anchorPos.y;
      const aLen = Math.hypot(ax, ay) || 1;
      const alignment = Math.abs(
        (dragDx / dragLen) * (ax / aLen) + (dragDy / dragLen) * (ay / aLen)
      );
      return alignment < 0.62 ? 'energy_shield' : 'slash_wave';
    }
    if (swipeSkills.includes('energy_shield')) return 'energy_shield';
    if (swipeSkills.includes('slash_wave')) return 'slash_wave';
  }

  return swipeSkills[0] ?? currentSelected;
}

export function computeReserveUltBonus(actions: {
  skillId: SkillId;
  inkCost: number;
}[]): number {
  const usedUlt = actions.some((a) => SKILLS[a.skillId]?.isUlt);
  if (usedUlt) return 0;
  const unusedAp = Math.max(0, MAX_AP - actions.length);
  const usedInk = actions.reduce((sum, a) => sum + a.inkCost, 0);
  const unusedInk = Math.max(0, MAX_INK - usedInk);
  return unusedAp * 6 + Math.floor(unusedInk / 40);
}
