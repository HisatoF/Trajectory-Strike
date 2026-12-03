import { createInitialUnits } from './engine';
import { buildSwipeAction, buildTapAction } from './math';
import { MAX_INK } from './skills';
import { PuzzleDef } from './types';

export const PUZZLES: PuzzleDef[] = (() => {
  // Mission 1: Wait Feint vs Parry
  const m1Units = createInitialUnits();
  m1Units.player.x = 300;
  m1Units.player.y = 405;
  m1Units.enemy.x = 300;
  m1Units.enemy.y = 260;
  m1Units.enemy.hp = 24;
  m1Units.enemy.maxHp = 24;
  const m1EnemyParry = buildTapAction({
    id: 'pz1_e1',
    skillId: 'parry_stance',
    target: { x: 300, y: 260 },
    startTime: 0,
  });

  // Mission 2: Step Evade + Meteor Trap on endpoint
  const m2Units = createInitialUnits();
  m2Units.player.x = 300;
  m2Units.player.y = 425;
  m2Units.player.hp = 20;
  m2Units.enemy.x = 300;
  m2Units.enemy.y = 260;
  m2Units.enemy.hp = 32;
  m2Units.enemy.maxHp = 32;
  const m2EnemyDash = buildSwipeAction({
    id: 'pz2_e1',
    skillId: 'dash_slash',
    rawPoints: [
      { x: 300, y: 260 },
      { x: 300, y: 425 },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  });

  // Mission 3: Long-Press + Drag ULT Cross Slash vs Energy Shield
  const m3Units = createInitialUnits();
  m3Units.player.x = 300;
  m3Units.player.y = 435;
  m3Units.enemy.x = 300;
  m3Units.enemy.y = 200;
  m3Units.enemy.hp = 36;
  m3Units.enemy.maxHp = 36;
  const m3EnemyShield = buildSwipeAction({
    id: 'pz3_e1',
    skillId: 'energy_shield',
    rawPoints: [
      { x: 222, y: 278 },
      { x: 378, y: 278 },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
    anchorPos: { x: 300, y: 200 },
  });

  return [
    {
      id: 'puzzle_wait_feint',
      title: '課題 1/3：パリィの隙を突け',
      badge: '基本・タイミングずらし',
      goalSummary: '1ターンで相手 (HP24) を撃破',
      hint: 'そのまま突っ込むとパリィで反撃される。「+0.4s待機」を2回押して0.8s待ってから斬り抜けよう！',
      playerLoadout: ['dash_slash', 'parry_stance'],
      playerUltId: 'ult_cross_slash',
      playerUltCharge: 0,
      playerStart: m1Units.player,
      enemyStart: m1Units.enemy,
      enemyActions: m1EnemyParry ? [m1EnemyParry] : [],
    },
    {
      id: 'puzzle_dodge_trap',
      title: '課題 2/3：回避＆終点メテオ罠',
      badge: '応用・先読みトラップ',
      goalSummary: '生存しつつ相手 (HP32) を撃破',
      hint: '敵の突進 (24 DMG) を横へ「ステップ」でかわし、敵が止まる地点へ「メテオ罠」をタップ！',
      playerLoadout: ['step_evade', 'meteor_trap'],
      playerUltId: 'ult_arc_nova',
      playerUltCharge: 0,
      playerStart: m2Units.player,
      enemyStart: m2Units.enemy,
      enemyActions: m2EnemyDash ? [m2EnemyDash] : [],
    },
    {
      id: 'puzzle_ult_break',
      title: '課題 3/3：ULT長押しで盾破壊',
      badge: '奥義・長押し＋なぞる',
      goalSummary: '盾を砕いて相手 (HP36) を撃破',
      hint: '通常突進は盾に弾かれる。盤面を「長押し→そのまま敵までなぞる」でULT空間断絶を発動しよう！',
      playerLoadout: ['dash_slash', 'meteor_trap'],
      playerUltId: 'ult_cross_slash',
      playerUltCharge: 100,
      playerStart: m3Units.player,
      enemyStart: m3Units.enemy,
      enemyActions: m3EnemyShield ? [m3EnemyShield] : [],
    },
  ];
})();

export function getPuzzleMission(index: number): PuzzleDef {
  const safeIdx = ((index % PUZZLES.length) + PUZZLES.length) % PUZZLES.length;
  const p = PUZZLES[safeIdx];
  return {
    ...p,
    playerLoadout: [...p.playerLoadout],
    playerStart: { ...p.playerStart },
    enemyStart: { ...p.enemyStart },
    enemyActions: p.enemyActions.map((a) => ({
      ...a,
      points: a.points.map((pt) => ({ ...pt })),
    })),
  };
}
