import { simulateTurn } from './engine';
import {
  buildSwipeAction,
  buildTapAction,
  clampToArena,
  distance,
  getPlannedCursorState,
} from './math';
import {
  ARENA_CENTER,
  MAX_AP,
  MAX_INK,
  MAX_ULT_CHARGE,
  SKILLS,
  getSafeArenaRadius,
} from './skills';
import {
  CoreSkillId,
  CpuDifficulty,
  OpponentMode,
  PlottedAction,
  SkillId,
  UltSkillId,
  UnitState,
  Vec2,
} from './types';

export const CPU_DIFFICULTY_META: Record<
  CpuDifficulty,
  { label: string; badge: string; summary: string }
> = {
  easy: {
    label: '初級',
    badge: 'EASY',
    summary: '1〜2手・直線中心・フェイントなし',
  },
  normal: {
    label: '中級',
    badge: 'NORMAL',
    summary: '3手活用・盾や回避を織り交ぜる標準AI',
  },
  hard: {
    label: '上級',
    badge: 'HARD',
    summary: '前回行動を分析＋待機フェイント＋予測シミュレーション',
  },
};

export interface GauntletStageConfig {
  stage: number;
  label: string;
  mode: OpponentMode;
  difficulty: CpuDifficulty;
  enemyHp: number;
}

export const GAUNTLET_STAGES: GauntletStageConfig[] = [
  {
    stage: 1,
    label: 'STAGE 1 · 初級 速攻罠型',
    mode: 'rush_trap',
    difficulty: 'easy',
    enemyHp: 85,
  },
  {
    stage: 2,
    label: 'STAGE 2 · 中級 迎撃盾型',
    mode: 'counter_shield',
    difficulty: 'normal',
    enemyHp: 95,
  },
  {
    stage: 3,
    label: 'STAGE 3 · 上級 バランス型',
    mode: 'tactical',
    difficulty: 'hard',
    enemyHp: 100,
  },
  {
    stage: 4,
    label: 'STAGE 4 · 中級 速攻罠型・改',
    mode: 'rush_trap',
    difficulty: 'normal',
    enemyHp: 100,
  },
  {
    stage: 5,
    label: 'STAGE 5 · 上級 迎撃盾型・改',
    mode: 'counter_shield',
    difficulty: 'hard',
    enemyHp: 100,
  },
  {
    stage: 6,
    label: 'STAGE 6 · 上級 速攻罠型・改',
    mode: 'rush_trap',
    difficulty: 'hard',
    enemyHp: 100,
  },
  {
    stage: 7,
    label: 'STAGE 7 · 上級 最終バランス型',
    mode: 'tactical',
    difficulty: 'hard',
    enemyHp: 100,
  },
];

export function getGauntletStageConfig(stage: number): GauntletStageConfig {
  const idx = Math.max(0, Math.min(GAUNTLET_STAGES.length - 1, stage - 1));
  return GAUNTLET_STAGES[idx];
}

export function createSeededRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function makeLinePoints(start: Vec2, end: Vec2, curveOffset = 0): Vec2[] {
  const mx = (start.x + end.x) / 2;
  const my = (start.y + end.y) / 2;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const ctrl = { x: mx + nx * curveOffset, y: my + ny * curveOffset };
  const pts: Vec2[] = [];
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    pts.push({
      x: inv * inv * start.x + 2 * inv * t * ctrl.x + t * t * end.x,
      y: inv * inv * start.y + 2 * inv * t * ctrl.y + t * t * end.y,
    });
  }
  return pts;
}

export function getCpuPresetForMode(mode: OpponentMode): {
  loadout: CoreSkillId[];
  ultId: UltSkillId;
  label: string;
} {
  if (mode === 'counter_shield') {
    return {
      loadout: ['energy_shield', 'parry_stance'],
      ultId: 'ult_arc_nova',
      label: '迎撃・盾CPU',
    };
  }
  if (mode === 'rush_trap') {
    return {
      loadout: ['dash_slash', 'meteor_trap'],
      ultId: 'ult_cross_slash',
      label: '速攻・罠CPU',
    };
  }
  if (mode === 'dummy') {
    return {
      loadout: ['dash_slash', 'parry_stance'],
      ultId: 'ult_cross_slash',
      label: '直進ダミー',
    };
  }
  return {
    loadout: ['dash_slash', 'parry_stance'],
    ultId: 'ult_arc_nova',
    label: 'バランスCPU',
  };
}

function tryPushSwipe(params: {
  actions: PlottedAction[];
  actor: UnitState;
  turn: number;
  prefix: string;
  skillId: SkillId;
  rawPoints: Vec2[];
  waitBefore?: number;
  inkBudget: number;
  maxAp: number;
}): boolean {
  const {
    actions,
    actor,
    turn,
    prefix,
    skillId,
    rawPoints,
    waitBefore = 0,
    inkBudget,
    maxAp,
  } = params;
  if (actions.length >= maxAp) return false;
  const cursor = getPlannedCursorState(actor, actions);
  const remainingInk = inkBudget - cursor.usedInk;
  if (remainingInk < SKILLS[skillId].minLength * SKILLS[skillId].inkPerPx) {
    return false;
  }
  const effectiveStart = Math.round((cursor.nextStartTime + waitBefore) * 1000) / 1000;
  if (effectiveStart > 2.7) return false;
  const act = buildSwipeAction({
    id: `${prefix}_t${turn}_${actions.length + 1}`,
    skillId,
    rawPoints,
    startTime: effectiveStart,
    waitBefore,
    remainingInk,
    anchorPos: cursor.anchorPos,
  });
  if (!act) return false;
  actions.push(act);
  return true;
}

function tryPushTap(params: {
  actions: PlottedAction[];
  actor: UnitState;
  turn: number;
  prefix: string;
  skillId: SkillId;
  target: Vec2;
  waitBefore?: number;
  maxAp: number;
}): boolean {
  const {
    actions,
    actor,
    turn,
    prefix,
    skillId,
    target,
    waitBefore = 0,
    maxAp,
  } = params;
  if (actions.length >= maxAp) return false;
  const cursor = getPlannedCursorState(actor, actions);
  const effectiveStart = Math.round((cursor.nextStartTime + waitBefore) * 1000) / 1000;
  if (effectiveStart > 2.7) return false;
  const act = buildTapAction({
    id: `${prefix}_t${turn}_${actions.length + 1}`,
    skillId,
    target: clampToArena(target, 28),
    startTime: effectiveStart,
    waitBefore,
  });
  if (!act) return false;
  actions.push(act);
  return true;
}

function analyzeLastPlayerActions(lastPlayerActions: PlottedAction[] | undefined) {
  const list = lastPlayerActions ?? [];
  let parries = 0;
  let dashes = 0;
  let shields = 0;
  let traps = 0;
  let waves = 0;
  let steps = 0;
  for (const a of list) {
    if (a.skillId === 'parry_stance' || a.skillId === 'shockwave') parries++;
    else if (
      a.skillId === 'dash_slash' ||
      a.skillId === 'dash_cross' ||
      a.skillId === 'ult_cross_slash' ||
      a.skillId === 'ult_twin_phantom'
    ) {
      dashes++;
    } else if (a.skillId === 'energy_shield') shields++;
    else if (
      a.skillId === 'meteor_trap' ||
      a.skillId === 'gravity_well' ||
      a.skillId === 'smoke_decoy' ||
      a.skillId === 'chrono_field' ||
      a.skillId === 'ult_arc_nova' ||
      a.skillId === 'ult_gravity_collapse'
    ) {
      traps++;
    } else if (
      a.skillId === 'slash_wave' ||
      a.skillId === 'boomerang_blade' ||
      a.skillId === 'anchor_hook'
    ) {
      waves++;
    } else if (a.skillId === 'step_evade' || a.skillId === 'mirage_step') {
      steps++;
    }
  }
  return {
    total: list.length,
    parries,
    dashes,
    shields,
    traps,
    waves,
    steps,
    openedWithParry: list[0]?.skillId === 'parry_stance',
    openedWithDash:
      list[0]?.skillId === 'dash_slash' ||
      list[0]?.skillId === 'dash_cross' ||
      list[0]?.skillId === 'ult_cross_slash' ||
      list[0]?.skillId === 'ult_twin_phantom',
  };
}

function generateEasyActions(params: {
  turn: number;
  enemy: UnitState;
  player: UnitState;
  enemyLoadout: CoreSkillId[];
  enemyUltCharge: number;
  enemyUltId?: UltSkillId;
  rng: () => number;
}): PlottedAction[] {
  const { turn, enemy, player, enemyLoadout, enemyUltCharge, enemyUltId, rng } =
    params;
  const actions: PlottedAction[] = [];
  const hasSkill = (id: CoreSkillId) => enemyLoadout.includes(id);
  const easyMaxAp = 2;
  const easyInkBudget = 210;

  if (enemyUltCharge >= MAX_ULT_CHARGE && enemyUltId && rng() < 0.65) {
    if (SKILLS[enemyUltId].inputType === 'tap') {
      tryPushTap({
        actions,
        actor: enemy,
        turn,
        prefix: 'cpu',
        skillId: enemyUltId,
        target: {
          x: player.x + (rng() - 0.5) * 80,
          y: player.y + (rng() - 0.5) * 80,
        },
        maxAp: easyMaxAp,
      });
    } else {
      tryPushSwipe({
        actions,
        actor: enemy,
        turn,
        prefix: 'cpu',
        skillId: enemyUltId,
        rawPoints: makeLinePoints(enemy, player, 0),
        inkBudget: easyInkBudget,
        maxAp: easyMaxAp,
      });
    }
  }

  // Easy CPU moves in simple straight lines without curve flanks or delay feints
  for (let i = 0; i < 3 && actions.length < easyMaxAp; i++) {
    const cursor = getPlannedCursorState(enemy, actions);
    const toPlayerAngle = Math.atan2(
      player.y - cursor.anchorPos.y,
      player.x - cursor.anchorPos.x
    );
    const dist = distance(cursor.anchorPos, player);

    if (i === 0 && (hasSkill('dash_slash') || hasSkill('dash_cross'))) {
      const dashSkill: CoreSkillId = hasSkill('dash_cross') ? 'dash_cross' : 'dash_slash';
      const target = clampToArena(
        {
          x: cursor.anchorPos.x + Math.cos(toPlayerAngle) * Math.min(135, dist),
          y: cursor.anchorPos.y + Math.sin(toPlayerAngle) * Math.min(135, dist),
        },
        30
      );
      if (
        tryPushSwipe({
          actions,
          actor: enemy,
          turn,
          prefix: 'cpu',
          skillId: dashSkill,
          rawPoints: makeLinePoints(cursor.anchorPos, target, 0),
          inkBudget: easyInkBudget,
          maxAp: easyMaxAp,
        })
      ) {
        continue;
      }
    }

    if ((hasSkill('slash_wave') || hasSkill('boomerang_blade') || hasSkill('anchor_hook')) && rng() < 0.7) {
      const rangedSkill: CoreSkillId = hasSkill('anchor_hook')
        ? 'anchor_hook'
        : hasSkill('boomerang_blade')
          ? 'boomerang_blade'
          : 'slash_wave';
      const target = clampToArena(
        {
          x: player.x + (rng() - 0.5) * 70,
          y: player.y + (rng() - 0.5) * 70,
        },
        24
      );
      if (
        tryPushSwipe({
          actions,
          actor: enemy,
          turn,
          prefix: 'cpu',
          skillId: rangedSkill,
          rawPoints: makeLinePoints(cursor.anchorPos, target, 0),
          inkBudget: easyInkBudget,
          maxAp: easyMaxAp,
        })
      ) {
        continue;
      }
    }

    if (hasSkill('meteor_trap') && rng() < 0.55) {
      if (
        tryPushTap({
          actions,
          actor: enemy,
          turn,
          prefix: 'cpu',
          skillId: 'meteor_trap',
          target: {
            x: player.x + (rng() - 0.5) * 60,
            y: player.y + (rng() - 0.5) * 60,
          },
          maxAp: easyMaxAp,
        })
      ) {
        continue;
      }
    }

    if ((hasSkill('gravity_well') || hasSkill('chrono_field') || hasSkill('smoke_decoy')) && rng() < 0.55) {
      const tapZone: CoreSkillId = hasSkill('chrono_field')
        ? 'chrono_field'
        : hasSkill('smoke_decoy')
          ? 'smoke_decoy'
          : 'gravity_well';
      if (
        tryPushTap({
          actions,
          actor: enemy,
          turn,
          prefix: 'cpu',
          skillId: tapZone,
          target: {
            x: player.x + (rng() - 0.5) * 55,
            y: player.y + (rng() - 0.5) * 55,
          },
          maxAp: easyMaxAp,
        })
      ) {
        continue;
      }
    }

    if (hasSkill('energy_shield') && i === 0) {
      const shieldCenter = {
        x: enemy.x + Math.cos(toPlayerAngle) * 52,
        y: enemy.y + Math.sin(toPlayerAngle) * 52,
      };
      const perp = toPlayerAngle + Math.PI / 2;
      if (
        tryPushSwipe({
          actions,
          actor: enemy,
          turn,
          prefix: 'cpu',
          skillId: 'energy_shield',
          rawPoints: makeLinePoints(
            { x: shieldCenter.x + Math.cos(perp) * 45, y: shieldCenter.y + Math.sin(perp) * 45 },
            { x: shieldCenter.x - Math.cos(perp) * 45, y: shieldCenter.y - Math.sin(perp) * 45 },
            0
          ),
          inkBudget: easyInkBudget,
          maxAp: easyMaxAp,
        })
      ) {
        continue;
      }
    }

    if ((hasSkill('parry_stance') || hasSkill('shockwave')) && rng() < 0.3) {
      if (
        tryPushTap({
          actions,
          actor: enemy,
          turn,
          prefix: 'cpu',
          skillId: hasSkill('shockwave') ? 'shockwave' : 'parry_stance',
          target: cursor.anchorPos,
          maxAp: easyMaxAp,
        })
      ) {
        continue;
      }
    }

    if (hasSkill('step_evade') || hasSkill('mirage_step')) {
      const evSkill: CoreSkillId = hasSkill('mirage_step') ? 'mirage_step' : 'step_evade';
      const retreatAngle = toPlayerAngle + Math.PI * 0.75;
      const stepDest = clampToArena(
        {
          x: cursor.anchorPos.x + Math.cos(retreatAngle) * 90,
          y: cursor.anchorPos.y + Math.sin(retreatAngle) * 90,
        },
        36
      );
      if (
        tryPushSwipe({
          actions,
          actor: enemy,
          turn,
          prefix: 'cpu',
          skillId: evSkill,
          rawPoints: makeLinePoints(cursor.anchorPos, stepDest, 0),
          inkBudget: easyInkBudget,
          maxAp: easyMaxAp,
        })
      ) {
        continue;
      }
    }

    break;
  }

  return actions;
}

function generateNormalActions(params: {
  turn: number;
  mode: OpponentMode;
  enemy: UnitState;
  player: UnitState;
  enemyLoadout: CoreSkillId[];
  enemyUltCharge: number;
  enemyUltId?: UltSkillId;
  lastPlayerActions?: PlottedAction[];
  rng: () => number;
}): PlottedAction[] {
  const {
    turn,
    mode,
    enemy,
    player,
    enemyLoadout,
    enemyUltCharge,
    enemyUltId,
    lastPlayerActions,
    rng,
  } = params;
  const safeRadius = getSafeArenaRadius(turn);
  const actions: PlottedAction[] = [];
  const hasSkill = (id: CoreSkillId) => enemyLoadout.includes(id);
  const habit = analyzeLastPlayerActions(lastPlayerActions);

  if (enemyUltCharge >= MAX_ULT_CHARGE && enemyUltId) {
    if (SKILLS[enemyUltId].inputType === 'tap') {
      const target = clampToArena(
        {
          x: player.x + (rng() - 0.5) * 45,
          y: player.y + (rng() - 0.5) * 45,
        },
        45
      );
      tryPushTap({
        actions,
        actor: enemy,
        turn,
        prefix: 'cpu',
        skillId: enemyUltId,
        target,
        maxAp: MAX_AP,
      });
    } else {
      tryPushSwipe({
        actions,
        actor: enemy,
        turn,
        prefix: 'cpu',
        skillId: enemyUltId,
        rawPoints: makeLinePoints(enemy, player, (rng() - 0.5) * 55),
        inkBudget: MAX_INK,
        maxAp: MAX_AP,
      });
    }
  }

  const distToPlayer = distance(enemy, player);
  const distFromCenter = distance(enemy, ARENA_CENTER);

  if (distFromCenter > safeRadius - 32 && (hasSkill('step_evade') || hasSkill('mirage_step'))) {
    const evSkill: CoreSkillId = hasSkill('mirage_step') ? 'mirage_step' : 'step_evade';
    const dirX = (ARENA_CENTER.x - enemy.x) / (distFromCenter || 1);
    const dirY = (ARENA_CENTER.y - enemy.y) / (distFromCenter || 1);
    tryPushSwipe({
      actions,
      actor: enemy,
      turn,
      prefix: 'cpu',
      skillId: evSkill,
      rawPoints: makeLinePoints(
        enemy,
        { x: enemy.x + dirX * 115, y: enemy.y + dirY * 115 },
        (rng() - 0.5) * 30
      ),
      inkBudget: MAX_INK,
      maxAp: MAX_AP,
    });
  }

  const roll = rng();
  const isShieldStyle = mode === 'counter_shield';
  const isRushStyle = mode === 'rush_trap';

  if (
    distToPlayer < (isShieldStyle ? 210 : 165) &&
    hasSkill('parry_stance') &&
    !habit.openedWithParry &&
    roll < (isShieldStyle ? 0.45 : habit.dashes > 0 ? 0.48 : 0.34)
  ) {
    tryPushTap({
      actions,
      actor: enemy,
      turn,
      prefix: 'cpu',
      skillId: 'parry_stance',
      target: { x: enemy.x, y: enemy.y },
      maxAp: MAX_AP,
    });
    const cursor = getPlannedCursorState(enemy, actions);
    if ((hasSkill('dash_slash') || hasSkill('dash_cross')) && !isShieldStyle) {
      tryPushSwipe({
        actions,
        actor: enemy,
        turn,
        prefix: 'cpu',
        skillId: hasSkill('dash_cross') ? 'dash_cross' : 'dash_slash',
        rawPoints: makeLinePoints(cursor.anchorPos, player, (rng() - 0.5) * 60),
        inkBudget: MAX_INK,
        maxAp: MAX_AP,
      });
    }
  } else if (
    hasSkill('energy_shield') &&
    roll < (isShieldStyle ? 0.85 : habit.dashes > 0 ? 0.72 : 0.58)
  ) {
    const angleToPlayer = Math.atan2(player.y - enemy.y, player.x - enemy.x);
    const shieldCenter = {
      x: enemy.x + Math.cos(angleToPlayer) * 48,
      y: enemy.y + Math.sin(angleToPlayer) * 48,
    };
    const perpAngle = angleToPlayer + Math.PI / 2;
    tryPushSwipe({
      actions,
      actor: enemy,
      turn,
      prefix: 'cpu',
      skillId: 'energy_shield',
      rawPoints: makeLinePoints(
        {
          x: shieldCenter.x + Math.cos(perpAngle) * 52,
          y: shieldCenter.y + Math.sin(perpAngle) * 52,
        },
        {
          x: shieldCenter.x - Math.cos(perpAngle) * 52,
          y: shieldCenter.y - Math.sin(perpAngle) * 52,
        },
        0
      ),
      inkBudget: MAX_INK,
      maxAp: MAX_AP,
    });
  } else if (
    hasSkill('meteor_trap') &&
    roll < (isRushStyle ? 0.82 : 0.72)
  ) {
    const leadTarget = clampToArena(
      {
        x: player.x + (rng() - 0.5) * 75,
        y: player.y + (player.y > ARENA_CENTER.y ? -45 : 45),
      },
      45
    );
    tryPushTap({
      actions,
      actor: enemy,
      turn,
      prefix: 'cpu',
      skillId: 'meteor_trap',
      target: leadTarget,
      maxAp: MAX_AP,
    });
  } else if (hasSkill('chrono_field') && roll < 0.78) {
    tryPushTap({
      actions,
      actor: enemy,
      turn,
      prefix: 'cpu',
      skillId: 'chrono_field',
      target: {
        x: player.x + (rng() - 0.5) * 40,
        y: player.y + (rng() - 0.5) * 40,
      },
      maxAp: MAX_AP,
    });
  } else if (hasSkill('smoke_decoy') && roll < 0.78) {
    tryPushTap({
      actions,
      actor: enemy,
      turn,
      prefix: 'cpu',
      skillId: 'smoke_decoy',
      target: {
        x: enemy.x * 0.65 + player.x * 0.35,
        y: enemy.y * 0.65 + player.y * 0.35,
      },
      maxAp: MAX_AP,
    });
  } else if (hasSkill('gravity_well') && roll < 0.78) {
    const midLead = clampToArena(
      {
        x: (enemy.x + player.x) * 0.45 + player.x * 0.55 + (rng() - 0.5) * 45,
        y: (enemy.y + player.y) * 0.45 + player.y * 0.55 + (rng() - 0.5) * 45,
      },
      45
    );
    tryPushTap({
      actions,
      actor: enemy,
      turn,
      prefix: 'cpu',
      skillId: 'gravity_well',
      target: midLead,
      maxAp: MAX_AP,
    });
  } else if (hasSkill('shockwave') && distToPlayer < 130) {
    tryPushTap({
      actions,
      actor: enemy,
      turn,
      prefix: 'cpu',
      skillId: 'shockwave',
      target: { x: enemy.x, y: enemy.y },
      maxAp: MAX_AP,
    });
  }

  let safety = 0;
  while (actions.length < MAX_AP && safety < 5) {
    safety++;
    const cursor = getPlannedCursorState(enemy, actions);
    const remainingInk = MAX_INK - cursor.usedInk;
    if (cursor.nextStartTime >= 2.55) break;

    const toPlayerAngle = Math.atan2(
      player.y - cursor.anchorPos.y,
      player.x - cursor.anchorPos.x
    );

    if (actions.length === 0 && (hasSkill('dash_slash') || hasSkill('dash_cross')) && remainingInk >= 90) {
      const dashSkill: CoreSkillId = hasSkill('dash_cross') ? 'dash_cross' : 'dash_slash';
      const flankOffset = (rng() - 0.5) * 90;
      const target = clampToArena(
        {
          x:
            cursor.anchorPos.x +
            Math.cos(toPlayerAngle) * Math.min(200, distToPlayer + 15),
          y:
            cursor.anchorPos.y +
            Math.sin(toPlayerAngle) * Math.min(200, distToPlayer + 15),
        },
        30
      );
      if (
        tryPushSwipe({
          actions,
          actor: enemy,
          turn,
          prefix: 'cpu',
          skillId: dashSkill,
          rawPoints: makeLinePoints(cursor.anchorPos, target, flankOffset),
          waitBefore: habit.openedWithParry ? 0.8 : 0,
          inkBudget: MAX_INK,
          maxAp: MAX_AP,
        })
      ) {
        continue;
      }
    }

    if ((hasSkill('slash_wave') || hasSkill('boomerang_blade') || hasSkill('anchor_hook')) && remainingInk >= 70 && rng() < 0.65) {
      const rangedSkill: CoreSkillId = hasSkill('anchor_hook')
        ? 'anchor_hook'
        : hasSkill('boomerang_blade')
          ? 'boomerang_blade'
          : 'slash_wave';
      const waveTarget = clampToArena(
        {
          x: player.x + (rng() - 0.5) * 70,
          y: player.y + (rng() - 0.5) * 55,
        },
        24
      );
      if (
        tryPushSwipe({
          actions,
          actor: enemy,
          turn,
          prefix: 'cpu',
          skillId: rangedSkill,
          rawPoints: makeLinePoints(
            cursor.anchorPos,
            waveTarget,
            rangedSkill === 'anchor_hook' ? 0 : (rng() - 0.5) * 50
          ),
          inkBudget: MAX_INK,
          maxAp: MAX_AP,
        })
      ) {
        continue;
      }
    }

    if ((hasSkill('step_evade') || hasSkill('mirage_step')) && remainingInk >= 60) {
      const evSkill: CoreSkillId = hasSkill('mirage_step') ? 'mirage_step' : 'step_evade';
      const sideAngle = toPlayerAngle + (rng() > 0.5 ? 1.15 : -1.15);
      const stepDest = clampToArena(
        {
          x: cursor.anchorPos.x + Math.cos(sideAngle) * 105,
          y: cursor.anchorPos.y + Math.sin(sideAngle) * 105,
        },
        36
      );
      if (
        tryPushSwipe({
          actions,
          actor: enemy,
          turn,
          prefix: 'cpu',
          skillId: evSkill,
          rawPoints: makeLinePoints(cursor.anchorPos, stepDest, 0),
          inkBudget: MAX_INK,
          maxAp: MAX_AP,
        })
      ) {
        continue;
      }
    }

    if ((hasSkill('dash_slash') || hasSkill('dash_cross')) && remainingInk >= 70) {
      const dashSkill: CoreSkillId = hasSkill('dash_cross') ? 'dash_cross' : 'dash_slash';
      const dashDest = clampToArena(
        {
          x: cursor.anchorPos.x + Math.cos(toPlayerAngle) * 120,
          y: cursor.anchorPos.y + Math.sin(toPlayerAngle) * 120,
        },
        30
      );
      if (
        tryPushSwipe({
          actions,
          actor: enemy,
          turn,
          prefix: 'cpu',
          skillId: dashSkill,
          rawPoints: makeLinePoints(cursor.anchorPos, dashDest, 20),
          inkBudget: MAX_INK,
          maxAp: MAX_AP,
        })
      ) {
        continue;
      }
    }

    if ((hasSkill('parry_stance') || hasSkill('shockwave')) && actions.length < 2) {
      if (
        tryPushTap({
          actions,
          actor: enemy,
          turn,
          prefix: 'cpu',
          skillId: hasSkill('shockwave') ? 'shockwave' : 'parry_stance',
          target: cursor.anchorPos,
          maxAp: MAX_AP,
        })
      ) {
        continue;
      }
    }

    if ((hasSkill('gravity_well') || hasSkill('smoke_decoy') || hasSkill('chrono_field')) && actions.length < 2) {
      const zoneSkill: CoreSkillId = hasSkill('chrono_field')
        ? 'chrono_field'
        : hasSkill('smoke_decoy')
          ? 'smoke_decoy'
          : 'gravity_well';
      if (
        tryPushTap({
          actions,
          actor: enemy,
          turn,
          prefix: 'cpu',
          skillId: zoneSkill,
          target: {
            x: (cursor.anchorPos.x + player.x) / 2,
            y: (cursor.anchorPos.y + player.y) / 2,
          },
          maxAp: MAX_AP,
        })
      ) {
        continue;
      }
    }

    break;
  }

  return actions;
}

function buildPlayerProbePlans(params: {
  turn: number;
  player: UnitState;
  enemy: UnitState;
  lastPlayerActions?: PlottedAction[];
}): { weight: number; actions: PlottedAction[] }[] {
  const { turn, player, enemy, lastPlayerActions } = params;
  const probes: { weight: number; actions: PlottedAction[] }[] = [];
  const toEnemy = Math.atan2(enemy.y - player.y, enemy.x - player.x);

  // Probe 1: Direct dash_slash rush toward CPU
  const rushActs: PlottedAction[] = [];
  tryPushSwipe({
    actions: rushActs,
    actor: player,
    turn,
    prefix: 'probe1',
    skillId: 'dash_slash',
    rawPoints: makeLinePoints(
      player,
      clampToArena(
        {
          x: player.x + Math.cos(toEnemy) * 175,
          y: player.y + Math.sin(toEnemy) * 175,
        },
        28
      ),
      0
    ),
    inkBudget: MAX_INK,
    maxAp: MAX_AP,
  });
  probes.push({ weight: 1.0, actions: rushActs });

  // Probe 2: Flank dash or step + trap/wave
  const flankActs: PlottedAction[] = [];
  const flankTarget = clampToArena(
    {
      x: player.x + Math.cos(toEnemy + 0.45) * 145,
      y: player.y + Math.sin(toEnemy + 0.45) * 145,
    },
    30
  );
  tryPushSwipe({
    actions: flankActs,
    actor: player,
    turn,
    prefix: 'probe2',
    skillId: 'dash_slash',
    rawPoints: makeLinePoints(player, flankTarget, 38),
    inkBudget: MAX_INK,
    maxAp: MAX_AP,
  });
  probes.push({ weight: 0.9, actions: flankActs });

  // Probe 3: Defensive parry -> counter dash (weighted higher if player opened with parry last turn)
  const guardActs: PlottedAction[] = [];
  tryPushTap({
    actions: guardActs,
    actor: player,
    turn,
    prefix: 'probe3',
    skillId: 'parry_stance',
    target: player,
    maxAp: MAX_AP,
  });
  tryPushSwipe({
    actions: guardActs,
    actor: player,
    turn,
    prefix: 'probe3',
    skillId: 'dash_slash',
    rawPoints: makeLinePoints(player, enemy, -24),
    inkBudget: MAX_INK,
    maxAp: MAX_AP,
  });
  const habit = analyzeLastPlayerActions(lastPlayerActions);
  probes.push({
    weight: habit.parries > 0 ? 1.45 : 0.75,
    actions: guardActs,
  });

  return probes;
}

function generateHardActions(params: {
  turn: number;
  mode: OpponentMode;
  enemy: UnitState;
  player: UnitState;
  enemyLoadout: CoreSkillId[];
  enemyUltCharge: number;
  enemyUltId?: UltSkillId;
  lastPlayerActions?: PlottedAction[];
  rng: () => number;
}): PlottedAction[] {
  const {
    turn,
    mode,
    enemy,
    player,
    enemyLoadout,
    enemyUltCharge,
    enemyUltId,
    lastPlayerActions,
    rng,
  } = params;
  const safeRadius = getSafeArenaRadius(turn);
  const hasSkill = (id: CoreSkillId) => enemyLoadout.includes(id);
  const habit = analyzeLastPlayerActions(lastPlayerActions);
  const toPlayer = Math.atan2(player.y - enemy.y, player.x - enemy.x);
  const distToPlayer = distance(enemy, player);
  const distFromCenter = distance(enemy, ARENA_CENTER);

  const candidates: PlottedAction[][] = [];

  const prependUltAndSafe = (actions: PlottedAction[]) => {
    if (distFromCenter > safeRadius - 36 && (hasSkill('step_evade') || hasSkill('mirage_step'))) {
      const evSkill: CoreSkillId = hasSkill('mirage_step') ? 'mirage_step' : 'step_evade';
      const dirX = (ARENA_CENTER.x - enemy.x) / (distFromCenter || 1);
      const dirY = (ARENA_CENTER.y - enemy.y) / (distFromCenter || 1);
      tryPushSwipe({
        actions,
        actor: enemy,
        turn,
        prefix: 'cpu_h',
        skillId: evSkill,
        rawPoints: makeLinePoints(
          enemy,
          { x: enemy.x + dirX * 125, y: enemy.y + dirY * 125 },
          0
        ),
        inkBudget: MAX_INK,
        maxAp: MAX_AP,
      });
    }
    if (enemyUltCharge >= MAX_ULT_CHARGE && enemyUltId) {
      const cursor = getPlannedCursorState(enemy, actions);
      if (SKILLS[enemyUltId].inputType === 'tap') {
        const leadX = player.x + Math.cos(toPlayer + Math.PI) * 35;
        const leadY = player.y + Math.sin(toPlayer + Math.PI) * 35;
        tryPushTap({
          actions,
          actor: enemy,
          turn,
          prefix: 'cpu_h',
          skillId: enemyUltId,
          target: { x: leadX, y: leadY },
          waitBefore: habit.openedWithParry ? 0.4 : 0,
          maxAp: MAX_AP,
        });
      } else {
        tryPushSwipe({
          actions,
          actor: enemy,
          turn,
          prefix: 'cpu_h',
          skillId: enemyUltId,
          rawPoints: makeLinePoints(cursor.anchorPos, player, (rng() > 0.5 ? 1 : -1) * 35),
          waitBefore: habit.openedWithParry ? 0.8 : 0,
          inkBudget: MAX_INK,
          maxAp: MAX_AP,
        });
      }
    }
  };

  // Candidate A: Anti-Parry Delay Feint (+0.8s waitBefore dash or trap + wave)
  {
    const plan: PlottedAction[] = [];
    prependUltAndSafe(plan);
    const cursor = getPlannedCursorState(enemy, plan);
    if (hasSkill('meteor_trap')) {
      tryPushTap({
        actions: plan,
        actor: enemy,
        turn,
        prefix: 'cpu_a',
        skillId: 'meteor_trap',
        target: {
          x: player.x + Math.cos(toPlayer + Math.PI) * 24,
          y: player.y + Math.sin(toPlayer + Math.PI) * 24,
        },
        maxAp: MAX_AP,
      });
    } else if (hasSkill('gravity_well')) {
      tryPushTap({
        actions: plan,
        actor: enemy,
        turn,
        prefix: 'cpu_a',
        skillId: 'gravity_well',
        target: {
          x: player.x + Math.cos(toPlayer + Math.PI) * 32,
          y: player.y + Math.sin(toPlayer + Math.PI) * 32,
        },
        maxAp: MAX_AP,
      });
    }
    if (hasSkill('dash_slash')) {
      const c2 = getPlannedCursorState(enemy, plan);
      const wait = habit.parries > 0 ? 0.8 : 0.4;
      tryPushSwipe({
        actions: plan,
        actor: enemy,
        turn,
        prefix: 'cpu_a',
        skillId: 'dash_slash',
        rawPoints: makeLinePoints(
          c2.anchorPos,
          clampToArena(
            {
              x: player.x + Math.cos(toPlayer) * 18,
              y: player.y + Math.sin(toPlayer) * 18,
            },
            28
          ),
          32
        ),
        waitBefore: plan.length === 0 ? wait : 0.4,
        inkBudget: MAX_INK,
        maxAp: MAX_AP,
      });
    } else if (hasSkill('slash_wave')) {
      tryPushSwipe({
        actions: plan,
        actor: enemy,
        turn,
        prefix: 'cpu_a',
        skillId: 'slash_wave',
        rawPoints: makeLinePoints(cursor.anchorPos, player, 0),
        waitBefore: habit.parries > 0 ? 0.8 : 0.4,
        inkBudget: MAX_INK,
        maxAp: MAX_AP,
      });
    }
    if (plan.length > 0) candidates.push(plan);
  }

  // Candidate B: Anti-Dash Shield Wall + Counter Follow-up
  if (hasSkill('energy_shield')) {
    const plan: PlottedAction[] = [];
    prependUltAndSafe(plan);
    const shieldCenter = {
      x: enemy.x + Math.cos(toPlayer) * 52,
      y: enemy.y + Math.sin(toPlayer) * 52,
    };
    const perp = toPlayer + Math.PI / 2;
    tryPushSwipe({
      actions: plan,
      actor: enemy,
      turn,
      prefix: 'cpu_b',
      skillId: 'energy_shield',
      rawPoints: makeLinePoints(
        { x: shieldCenter.x + Math.cos(perp) * 58, y: shieldCenter.y + Math.sin(perp) * 58 },
        { x: shieldCenter.x - Math.cos(perp) * 58, y: shieldCenter.y - Math.sin(perp) * 58 },
        0
      ),
      inkBudget: MAX_INK,
      maxAp: MAX_AP,
    });
    const c2 = getPlannedCursorState(enemy, plan);
    if (hasSkill('slash_wave')) {
      tryPushSwipe({
        actions: plan,
        actor: enemy,
        turn,
        prefix: 'cpu_b',
        skillId: 'slash_wave',
        rawPoints: makeLinePoints(c2.anchorPos, player, -24),
        inkBudget: MAX_INK,
        maxAp: MAX_AP,
      });
    } else if (hasSkill('parry_stance')) {
      tryPushTap({
        actions: plan,
        actor: enemy,
        turn,
        prefix: 'cpu_b',
        skillId: 'parry_stance',
        target: c2.anchorPos,
        waitBefore: 0.4,
        maxAp: MAX_AP,
      });
    } else if (hasSkill('dash_slash')) {
      tryPushSwipe({
        actions: plan,
        actor: enemy,
        turn,
        prefix: 'cpu_b',
        skillId: 'dash_slash',
        rawPoints: makeLinePoints(c2.anchorPos, player, -38),
        waitBefore: 0.4,
        inkBudget: MAX_INK,
        maxAp: MAX_AP,
      });
    }
    if (plan.length > 0) candidates.push(plan);
  }

  // Candidate C: Aggressive Flank & Escape Step
  {
    const plan: PlottedAction[] = [];
    prependUltAndSafe(plan);
    const sign = rng() > 0.5 ? 1 : -1;
    if (hasSkill('dash_slash')) {
      const c1 = getPlannedCursorState(enemy, plan);
      const flankDest = clampToArena(
        {
          x: player.x + Math.cos(toPlayer + sign * 0.65) * 42,
          y: player.y + Math.sin(toPlayer + sign * 0.65) * 42,
        },
        30
      );
      tryPushSwipe({
        actions: plan,
        actor: enemy,
        turn,
        prefix: 'cpu_c',
        skillId: 'dash_slash',
        rawPoints: makeLinePoints(c1.anchorPos, flankDest, sign * 48),
        inkBudget: MAX_INK,
        maxAp: MAX_AP,
      });
    }
    if (hasSkill('step_evade')) {
      const c2 = getPlannedCursorState(enemy, plan);
      const escapeAngle = toPlayer + sign * 1.4;
      const dest = clampToArena(
        {
          x: c2.anchorPos.x + Math.cos(escapeAngle) * 110,
          y: c2.anchorPos.y + Math.sin(escapeAngle) * 110,
        },
        36
      );
      tryPushSwipe({
        actions: plan,
        actor: enemy,
        turn,
        prefix: 'cpu_c',
        skillId: 'step_evade',
        rawPoints: makeLinePoints(c2.anchorPos, dest, 0),
        inkBudget: MAX_INK,
        maxAp: MAX_AP,
      });
    }
    if (hasSkill('meteor_trap')) {
      const c3 = getPlannedCursorState(enemy, plan);
      tryPushTap({
        actions: plan,
        actor: enemy,
        turn,
        prefix: 'cpu_c',
        skillId: 'meteor_trap',
        target: {
          x: (c3.anchorPos.x + player.x) / 2,
          y: (c3.anchorPos.y + player.y) / 2,
        },
        maxAp: MAX_AP,
      });
    }
    if (plan.length > 0) candidates.push(plan);
  }

  // Candidate D: Parry Bait -> Counter Strike (or Evasive Step -> Wave)
  {
    const plan: PlottedAction[] = [];
    prependUltAndSafe(plan);
    if (hasSkill('parry_stance') && distToPlayer < 250) {
      const c1 = getPlannedCursorState(enemy, plan);
      tryPushTap({
        actions: plan,
        actor: enemy,
        turn,
        prefix: 'cpu_d',
        skillId: 'parry_stance',
        target: c1.anchorPos,
        maxAp: MAX_AP,
      });
    } else if (hasSkill('step_evade')) {
      const c1 = getPlannedCursorState(enemy, plan);
      const sidestep = toPlayer + 1.35;
      tryPushSwipe({
        actions: plan,
        actor: enemy,
        turn,
        prefix: 'cpu_d',
        skillId: 'step_evade',
        rawPoints: makeLinePoints(
          c1.anchorPos,
          clampToArena(
            {
              x: c1.anchorPos.x + Math.cos(sidestep) * 100,
              y: c1.anchorPos.y + Math.sin(sidestep) * 100,
            },
            34
          ),
          0
        ),
        inkBudget: MAX_INK,
        maxAp: MAX_AP,
      });
    }
    const c2 = getPlannedCursorState(enemy, plan);
    if (hasSkill('slash_wave')) {
      tryPushSwipe({
        actions: plan,
        actor: enemy,
        turn,
        prefix: 'cpu_d',
        skillId: 'slash_wave',
        rawPoints: makeLinePoints(c2.anchorPos, player, 28),
        inkBudget: MAX_INK,
        maxAp: MAX_AP,
      });
    } else if (hasSkill('dash_slash')) {
      tryPushSwipe({
        actions: plan,
        actor: enemy,
        turn,
        prefix: 'cpu_d',
        skillId: 'dash_slash',
        rawPoints: makeLinePoints(c2.anchorPos, player, -28),
        inkBudget: MAX_INK,
        maxAp: MAX_AP,
      });
    }
    if (plan.length > 0) candidates.push(plan);
  }

  // Also include the normal plan as a baseline candidate
  candidates.push(generateNormalActions(params));

  const probes = buildPlayerProbePlans({ turn, player, enemy, lastPlayerActions });
  let bestPlan = candidates[0];
  let bestScore = -Infinity;

  for (const plan of candidates) {
    if (plan.length === 0) continue;
    let totalScore = 0;
    for (const probe of probes) {
      const sim = simulateTurn({
        turn,
        playerStart: player,
        enemyStart: enemy,
        playerActions: probe.actions,
        enemyActions: plan,
      });
      const dmgToPlayer = player.hp - sim.finalPlayer.hp;
      const dmgToEnemy = enemy.hp - sim.finalEnemy.hp;
      const parryBonus = sim.events.filter(
        (e) => e.kind === 'parry' && e.source === 'enemy'
      ).length * 14;
      const shieldBonus = sim.events.filter(
        (e) => e.kind === 'shield_block' && e.source === 'enemy'
      ).length * 12;
      const dodgeBonus = sim.events.filter(
        (e) => e.kind === 'dodge' && e.target === 'enemy'
      ).length * 10;
      const endCenterDist = distance(sim.finalEnemy, ARENA_CENTER);
      const centerBonus = endCenterDist < safeRadius - 24 ? 6 : -14;

      const score =
        dmgToPlayer * 1.45 -
        dmgToEnemy * 1.35 +
        parryBonus +
        shieldBonus +
        dodgeBonus +
        centerBonus;
      totalScore += score * probe.weight;
    }

    // Candidate A & C & D also leverage any new swipe/tap skills cleanly
    const usesShield = plan.some((a) => a.skillId === 'energy_shield' || a.skillId === 'smoke_decoy');
    const usesTrapOrDash = plan.some(
      (a) =>
        a.skillId === 'meteor_trap' ||
        a.skillId === 'dash_slash' ||
        a.skillId === 'dash_cross' ||
        a.skillId === 'shockwave'
    );
    if (mode === 'counter_shield' && usesShield) totalScore += 6;
    if (mode === 'rush_trap' && usesTrapOrDash) totalScore += 6;
    totalScore += (rng() - 0.5) * 1.5;

    if (totalScore > bestScore) {
      bestScore = totalScore;
      bestPlan = plan;
    }
  }

  return bestPlan;
}

export function generateCpuActions(params: {
  turn: number;
  mode: OpponentMode;
  difficulty?: CpuDifficulty;
  enemy: UnitState;
  player: UnitState;
  enemyLoadout: CoreSkillId[];
  enemyUltCharge?: number;
  enemyUltId?: UltSkillId;
  lastPlayerActions?: PlottedAction[];
  seed?: number;
}): PlottedAction[] {
  const { turn, mode, difficulty = 'normal', enemy, player, enemyLoadout } = params;

  // MVP Test Dummy mode: straight dash downward (or toward center if near edge)
  if (mode === 'dummy') {
    const start = { x: enemy.x, y: enemy.y };
    const targetY =
      enemy.y > ARENA_CENTER.y + 110
        ? enemy.y - 160
        : Math.min(ARENA_CENTER.y + 150, enemy.y + 160);
    const end = clampToArena({ x: enemy.x, y: targetY }, 28);
    const act = buildSwipeAction({
      id: `cpu_t${turn}_1`,
      skillId: 'dash_slash',
      rawPoints: makeLinePoints(start, end, 0),
      startTime: 0,
      remainingInk: MAX_INK,
    });
    return act ? [act] : [];
  }

  const rng = createSeededRng(
    params.seed ?? turn * 977 + Math.round(player.x * 13 + enemy.y * 7)
  );
  const enemyUltCharge = params.enemyUltCharge ?? 0;

  if (difficulty === 'easy') {
    return generateEasyActions({
      turn,
      enemy,
      player,
      enemyLoadout,
      enemyUltCharge,
      enemyUltId: params.enemyUltId,
      rng,
    });
  }

  if (difficulty === 'hard') {
    return generateHardActions({
      turn,
      mode,
      enemy,
      player,
      enemyLoadout,
      enemyUltCharge,
      enemyUltId: params.enemyUltId,
      lastPlayerActions: params.lastPlayerActions,
      rng,
    });
  }

  return generateNormalActions({
    turn,
    mode,
    enemy,
    player,
    enemyLoadout,
    enemyUltCharge,
    enemyUltId: params.enemyUltId,
    lastPlayerActions: params.lastPlayerActions,
    rng,
  });
}
