import { createSeededRng } from './ai';
import { createInitialUnits } from './engine';
import { buildSwipeAction, buildTapAction } from './math';
import { MAX_INK } from './skills';
import { PlottedAction, PuzzleDef } from './types';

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

  // Shared enemy-action builders for missions 4-12 (same shapes as missions 1-3)
  const enemyParry = (id: string, x: number, y: number): PlottedAction[] => {
    const act = buildTapAction({
      id,
      skillId: 'parry_stance',
      target: { x, y },
      startTime: 0,
    });
    return act ? [act] : [];
  };
  const enemyDashTo = (
    id: string,
    from: { x: number; y: number },
    to: { x: number; y: number }
  ): PlottedAction[] => {
    const act = buildSwipeAction({
      id,
      skillId: 'dash_slash',
      rawPoints: [from, to],
      startTime: 0,
      remainingInk: MAX_INK,
    });
    return act ? [act] : [];
  };
  const enemyShield = (id: string, x: number, y: number): PlottedAction[] => {
    const act = buildSwipeAction({
      id,
      skillId: 'energy_shield',
      rawPoints: [
        { x: x - 78, y: y + 78 },
        { x: x + 78, y: y + 78 },
      ],
      startTime: 0,
      remainingInk: MAX_INK,
      anchorPos: { x, y },
    });
    return act ? [act] : [];
  };
  const missionUnits = (
    px: number,
    py: number,
    ex: number,
    ey: number,
    enemyHp: number,
    playerHp?: number
  ) => {
    const units = createInitialUnits();
    units.player.x = px;
    units.player.y = py;
    if (playerHp !== undefined) units.player.hp = playerHp;
    units.enemy.x = ex;
    units.enemy.y = ey;
    units.enemy.hp = enemyHp;
    units.enemy.maxHp = enemyHp;
    return units;
  };

  // Mission 4: Ranged slash_wave pierces parry (parry only counters melee)
  const m4Units = missionUnits(300, 405, 300, 260, 18);
  const m4EnemyActions = enemyParry('pz4_e1', 300, 260);

  // Mission 5: Boomerang blade hits on the way out (12) and back (14)
  const m5Units = missionUnits(300, 420, 300, 255, 26);
  const m5EnemyActions = enemyParry('pz5_e1', 300, 255);

  // Mission 6: Gravity well (10, ignores parry) + delayed dash_slash (24)
  const m6Units = missionUnits(300, 405, 300, 260, 34);
  const m6EnemyActions = enemyParry('pz6_e1', 300, 260);

  // Mission 7: Smoke decoy intercepts the enemy dash (16 + stun) while player steps aside
  const m7Units = missionUnits(300, 425, 300, 260, 16, 20);
  const m7EnemyActions = enemyDashTo(
    'pz7_e1',
    { x: 300, y: 260 },
    { x: 300, y: 425 }
  );

  // Mission 8: Anchor hook (10, unparryable) pulls the enemy in, then dash_slash (24)
  const m8Units = missionUnits(300, 405, 300, 260, 34);
  const m8EnemyActions = enemyParry('pz8_e1', 300, 260);

  // Mission 9: Mirage step leaves a decoy that eats the dash, then dash_slash (24)
  const m9Units = missionUnits(300, 425, 300, 260, 24, 20);
  const m9EnemyActions = enemyDashTo(
    'pz9_e1',
    { x: 300, y: 260 },
    { x: 300, y: 425 }
  );

  // Mission 10: ULT Arc Nova (40) — explosions cannot be parried
  const m10Units = missionUnits(300, 435, 300, 220, 40);
  const m10EnemyActions = enemyParry('pz10_e1', 300, 220);

  // Mission 11: ULT Twin Phantom (20 + 22) shatters the energy shield
  const m11Units = missionUnits(300, 435, 300, 200, 42);
  const m11EnemyActions = enemyShield('pz11_e1', 300, 200);

  // Mission 12: ULT Gravity Collapse (14 + 28) drags back the dashing enemy
  const m12Units = missionUnits(300, 435, 300, 210, 42);
  const m12EnemyActions = enemyDashTo(
    'pz12_e1',
    { x: 300, y: 210 },
    { x: 300, y: 435 }
  );

  return [
    {
      id: 'puzzle_wait_feint',
      title: '課題 1/12：パリィの隙を突け',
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
      title: '課題 2/12：回避＆終点メテオ罠',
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
      title: '課題 3/12：ULT長押しで盾破壊',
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
    {
      id: 'puzzle_ranged_pierce',
      title: '課題 4/12：遠撃はパリィを貫く',
      badge: '応用・遠距離弾',
      goalSummary: '1ターンで相手 (HP18) を撃破',
      hint: 'パリィが返せるのは近接だけ。「斬撃波」を敵へなぞれば、遠距離弾がそのまま18 DMGで貫く！',
      playerLoadout: ['slash_wave', 'step_evade'],
      playerUltId: 'ult_arc_nova',
      playerUltCharge: 0,
      playerStart: m4Units.player,
      enemyStart: m4Units.enemy,
      enemyActions: m4EnemyActions,
    },
    {
      id: 'puzzle_boomerang_roundtrip',
      title: '課題 5/12：往復刃の両面当て',
      badge: '応用・往復軌道',
      goalSummary: '1ターンで相手 (HP26) を撃破',
      hint: '「ブーメラン刃」は行き12 DMG＋帰り14 DMG。構えて動かない敵へまっすぐ投げ、往復とも当てよう！',
      playerLoadout: ['boomerang_blade', 'slash_wave'],
      playerUltId: 'ult_cross_slash',
      playerUltCharge: 0,
      playerStart: m5Units.player,
      enemyStart: m5Units.enemy,
      enemyActions: m5EnemyActions,
    },
    {
      id: 'puzzle_gravity_dash',
      title: '課題 6/12：重力で崩して斬る',
      badge: '応用・干渉＋近接',
      goalSummary: '1ターンで相手 (HP34) を撃破',
      hint: '「重力パルス」はパリィを無視して10 DMG。さらに「+0.4s待機」を2回押して0.8s待ち、パリィ明けに「ダッシュ斬り」24 DMGで締めよう！',
      playerLoadout: ['gravity_well', 'dash_slash'],
      playerUltId: 'ult_gravity_collapse',
      playerUltCharge: 0,
      playerStart: m6Units.player,
      enemyStart: m6Units.enemy,
      enemyActions: m6EnemyActions,
    },
    {
      id: 'puzzle_smoke_intercept',
      title: '課題 7/12：煙幕デコイ迎撃',
      badge: '応用・設置迎撃',
      goalSummary: '生存しつつ相手 (HP16) を撃破',
      hint: '敵の突進が止まる自分の開始地点へ「スモーク・デコイ」を置き、自分は横へ「ステップ」で退避！デコイが16 DMG＋スタンで迎撃する。',
      playerLoadout: ['smoke_decoy', 'step_evade'],
      playerUltId: 'ult_arc_nova',
      playerUltCharge: 0,
      playerStart: m7Units.player,
      enemyStart: m7Units.enemy,
      enemyActions: m7EnemyActions,
    },
    {
      id: 'puzzle_hook_dash',
      title: '課題 8/12：フックで引き寄せろ',
      badge: '応用・引寄せ連携',
      goalSummary: '1ターンで相手 (HP34) を撃破',
      hint: '「アンカー・フック」はパリィ不可・10 DMGで敵を自分の方へ引き寄せる。相手のパリィが切れるのを少し待ってから、近づいた敵へ「ダッシュ斬り」24 DMGを重ねよう！',
      playerLoadout: ['anchor_hook', 'dash_slash'],
      playerUltId: 'ult_cross_slash',
      playerUltCharge: 0,
      playerStart: m8Units.player,
      enemyStart: m8Units.enemy,
      enemyActions: m8EnemyActions,
    },
    {
      id: 'puzzle_mirage_bait',
      title: '課題 9/12：残像を囮に斬る',
      badge: '上級・身代わり連携',
      goalSummary: '生存しつつ相手 (HP24) を撃破',
      hint: '「ミラージュ・ステップ」で横へ移ると出発点に残像が残り、敵の突進を身代わりで受けてくれる。突進し終えた敵へ「ダッシュ斬り」で戻り斬ろう！',
      playerLoadout: ['mirage_step', 'dash_slash'],
      playerUltId: 'ult_twin_phantom',
      playerUltCharge: 0,
      playerStart: m9Units.player,
      enemyStart: m9Units.enemy,
      enemyActions: m9EnemyActions,
    },
    {
      id: 'puzzle_ult_nova',
      title: '課題 10/12：ULT爆撃は防げない',
      badge: '奥義・広域爆撃',
      goalSummary: '1ターンで相手 (HP40) を撃破',
      hint: 'パリィは爆発を防げない。盤面を「長押し→敵の位置までなぞる」でULTアークノヴァ（40 DMG）を真上から落とそう！',
      playerLoadout: ['dash_slash', 'meteor_trap'],
      playerUltId: 'ult_arc_nova',
      playerUltCharge: 100,
      playerStart: m10Units.player,
      enemyStart: m10Units.enemy,
      enemyActions: m10EnemyActions,
    },
    {
      id: 'puzzle_ult_twin_phantom',
      title: '課題 11/12：双幻で盾を砕け',
      badge: '奥義・鏡映挟撃',
      goalSummary: '盾を砕いて相手 (HP42) を撃破',
      hint: '通常突進は盾に弾かれる。「長押し→そのまま敵までなぞる」でULTツイン・ファントム発動！本体20＋鏡映の幻影22が盾ごと両側から斬り裂く。',
      playerLoadout: ['dash_slash', 'meteor_trap'],
      playerUltId: 'ult_twin_phantom',
      playerUltCharge: 100,
      playerStart: m11Units.player,
      enemyStart: m11Units.enemy,
      enemyActions: m11EnemyActions,
    },
    {
      id: 'puzzle_ult_gravity_collapse',
      title: '課題 12/12：最終課題・重力崩壊',
      badge: '奥義・超吸引圧壊',
      goalSummary: '突進を止めて相手 (HP42) を撃破',
      hint: '突進してくる敵を逃がすな。「長押し→敵の進路の真ん中までなぞる」でULT重力崩壊！引き戻した敵を14＋28の2段圧壊で仕留めよう。',
      playerLoadout: ['gravity_well', 'dash_slash'],
      playerUltId: 'ult_gravity_collapse',
      playerUltCharge: 100,
      playerStart: m12Units.player,
      enemyStart: m12Units.enemy,
      enemyActions: m12EnemyActions,
    },
  ];
})();

function clonePuzzle(p: PuzzleDef): PuzzleDef {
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

export function getPuzzleMission(index: number): PuzzleDef {
  const safeIdx = ((index % PUZZLES.length) + PUZZLES.length) % PUZZLES.length;
  return clonePuzzle(PUZZLES[safeIdx]);
}

/**
 * Weekly seed: ISO-8601 week of the given date, encoded as YYYYWW
 * (e.g. the week containing 2026-12-03 -> 202649). Same week, same seed.
 */
export function getWeeklySeed(date: Date = new Date()): number {
  const d = new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  );
  const dayNum = (d.getUTCDay() + 6) % 7; // Mon=0 .. Sun=6
  d.setUTCDate(d.getUTCDate() - dayNum + 3); // Thursday of this week
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const firstDayNum = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNum + 3);
  const week =
    1 +
    Math.round(
      (d.getTime() - firstThursday.getTime()) / (7 * 24 * 60 * 60 * 1000)
    );
  return d.getUTCFullYear() * 100 + week;
}

export const WEEKLY_PUZZLE_COUNT = 3;

/**
 * Weekly rotating puzzles, generated with the same seeded RNG that
 * generateCpuActions uses in ai.ts (createSeededRng). The seed picks and
 * shuffles missions out of PUZZLES, so everyone gets the same set within
 * the same week and a fresh set the next week. Deterministic per seed.
 */
export function generateWeeklyPuzzles(
  seed: number = getWeeklySeed(),
  count: number = WEEKLY_PUZZLE_COUNT
): PuzzleDef[] {
  const rng = createSeededRng(seed * 7919 + 104729);
  const indices = PUZZLES.map((_, i) => i);
  // Fisher-Yates shuffle driven by the seeded RNG
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = indices[i];
    indices[i] = indices[j];
    indices[j] = tmp;
  }
  const take = Math.max(0, Math.min(count, indices.length));
  return indices.slice(0, take).map((puzzleIdx, i) => {
    const p = clonePuzzle(PUZZLES[puzzleIdx]);
    return {
      ...p,
      id: `weekly_${seed}_${p.id}`,
      title: `週替わり課題 ${i + 1}/${take}：${p.title.replace(/^課題 \d+\/\d+：/, '')}`,
      badge: '週替わり・シード生成',
    };
  });
}
