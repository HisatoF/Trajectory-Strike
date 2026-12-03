import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSwipeAction,
  buildTapAction,
  distance,
  evaluateTrajectoryAtTime,
  rechainPlottedActions,
} from './math';
import { createInitialUnits, simulateTurn } from './engine';
import {
  GAUNTLET_STAGES,
  generateCpuActions,
  getCpuPresetForMode,
  getGauntletStageConfig,
} from './ai';
import {
  PUZZLES,
  WEEKLY_PUZZLE_COUNT,
  generateWeeklyPuzzles,
  getWeeklySeed,
} from './puzzles';
import {
  DEFAULT_ENEMY_LOADOUT,
  MAX_AP,
  MAX_INK,
  RING_BURN_DAMAGE,
  SHIELD_DEPLOY_RADIUS,
  SKILLS,
  computeReserveUltBonus,
  resolveSmartSkillForGesture,
} from './skills';

test('buildSwipeAction clamps path length to remaining ink and assigns monotonic timestamps', () => {
  const action = buildSwipeAction({
    id: 'a1',
    skillId: 'dash_slash', // inkPerPx = 1.0
    rawPoints: [
      { x: 300, y: 400 },
      { x: 300, y: 150 }, // 250px
    ],
    startTime: 0,
    remainingInk: 120,
  });

  assert.ok(action);
  assert.ok(action.inkCost <= 120, `expected inkCost <= 120, got ${action.inkCost}`);
  assert.ok(action.pathLength <= 121);
  for (let i = 1; i < action.points.length; i++) {
    assert.ok(action.points[i].t >= action.points[i - 1].t);
  }
});

test('evaluateTrajectoryAtTime linearly interpolates position', () => {
  const pts = [
    { x: 100, y: 100, t: 0 },
    { x: 200, y: 100, t: 1 },
  ];
  const mid = evaluateTrajectoryAtTime(pts, 0.5);
  assert.equal(mid.x, 150);
  assert.equal(mid.y, 100);
});

test('dash_slash hits stationary opponent along path', () => {
  const { player, enemy } = createInitialUnits();
  const dash = buildSwipeAction({
    id: 'p1',
    skillId: 'dash_slash',
    rawPoints: [
      { x: player.x, y: player.y },
      { x: enemy.x, y: enemy.y },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  });
  assert.ok(dash);

  const res = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [dash],
    enemyActions: [],
  });

  assert.equal(res.finalEnemy.hp, 100 - SKILLS.dash_slash.damage);
  assert.equal(res.finalPlayer.hp, 100);
  assert.ok(res.events.some((e) => e.kind === 'hit'));
});

test('dash_slash vs dash_slash head-on results in Clash with mutual knockback and no lethal damage', () => {
  const { player, enemy } = createInitialUnits();
  const pDash = buildSwipeAction({
    id: 'p1',
    skillId: 'dash_slash',
    rawPoints: [
      { x: player.x, y: player.y },
      { x: 300, y: 200 },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;
  const eDash = buildSwipeAction({
    id: 'e1',
    skillId: 'dash_slash',
    rawPoints: [
      { x: enemy.x, y: enemy.y },
      { x: 300, y: 400 },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;

  const res = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [pDash],
    enemyActions: [eDash],
  });

  assert.ok(res.events.some((e) => e.kind === 'clash'));
  assert.equal(res.finalPlayer.hp, 100);
  assert.equal(res.finalEnemy.hp, 100);
  assert.equal(res.finalPlayer.stunnedUntil, -1);
  assert.equal(res.finalEnemy.stunnedUntil, -1);
});

test('parry_stance beats dash_slash: defender takes 0 damage and attacker receives counter damage', () => {
  const { player, enemy } = createInitialUnits();
  // Position closer so dash reaches enemy within parry's 0.65s window
  enemy.y = player.y - 110;
  const pDash = buildSwipeAction({
    id: 'p1',
    skillId: 'dash_slash',
    rawPoints: [
      { x: player.x, y: player.y },
      { x: enemy.x, y: enemy.y },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;
  const eParry = buildTapAction({
    id: 'e1',
    skillId: 'parry_stance',
    target: { x: enemy.x, y: enemy.y },
    startTime: 0,
  })!;

  const res = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [pDash],
    enemyActions: [eParry],
  });

  assert.ok(res.events.some((e) => e.kind === 'parry'));
  assert.equal(res.finalEnemy.hp, 100);
  assert.equal(res.finalPlayer.hp, 100 - SKILLS.parry_stance.damage);
});

test('energy_shield destroys enemy slash_wave and stuns enemy dash_slash', () => {
  const { player, enemy } = createInitialUnits();
  const pShield = buildSwipeAction({
    id: 'p_sh',
    skillId: 'energy_shield',
    rawPoints: [
      { x: 240, y: 300 },
      { x: 360, y: 300 },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;
  const eWave = buildSwipeAction({
    id: 'e_wv',
    skillId: 'slash_wave',
    rawPoints: [
      { x: enemy.x, y: enemy.y },
      { x: player.x, y: player.y },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;

  const waveBlocked = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [pShield],
    enemyActions: [eWave],
  });

  assert.ok(waveBlocked.events.some((e) => e.kind === 'shield_block'));
  assert.equal(waveBlocked.finalPlayer.hp, 100);

  const eDash = buildSwipeAction({
    id: 'e_ds',
    skillId: 'dash_slash',
    rawPoints: [
      { x: enemy.x, y: enemy.y },
      { x: player.x, y: player.y },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;

  const dashStunned = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [pShield],
    enemyActions: [eDash],
  });

  assert.ok(dashStunned.events.some((e) => e.kind === 'shield_block'));
  assert.equal(dashStunned.finalPlayer.hp, 100);
  assert.ok(dashStunned.finalEnemy.y < 305);
});

test('step_evade invulnerability window dodges incoming slash_wave', () => {
  const { player, enemy } = createInitialUnits();
  enemy.y = player.y - 80;
  const pStep = buildSwipeAction({
    id: 'p_st',
    skillId: 'step_evade',
    rawPoints: [
      { x: player.x, y: player.y },
      { x: player.x, y: player.y - 40 },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;
  const eWave = buildSwipeAction({
    id: 'e_wv',
    skillId: 'slash_wave',
    rawPoints: [
      { x: enemy.x, y: enemy.y },
      { x: player.x, y: player.y },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;

  const res = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [pStep],
    enemyActions: [eWave],
  });

  assert.equal(res.finalPlayer.hp, 100);
  assert.ok(res.events.some((e) => e.kind === 'dodge'));
});

test('meteor_trap detonates after 1.5s and damages opponent inside blast radius', () => {
  const { player, enemy } = createInitialUnits();
  const pTrap = buildTapAction({
    id: 'p_tr',
    skillId: 'meteor_trap',
    target: { x: enemy.x, y: enemy.y },
    startTime: 0,
  })!;

  const res = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [pTrap],
    enemyActions: [],
  });

  const explodeEv = res.events.find((e) => e.kind === 'trap_explode');
  assert.ok(explodeEv);
  assert.ok(Math.abs(explodeEv.time - 1.5) < 0.05);
  assert.equal(res.finalEnemy.hp, 100 - SKILLS.meteor_trap.damage);
});

test('shrinking arena ring burns unit ending outside safe zone on turn 5', () => {
  const { player, enemy } = createInitialUnits();
  // Move player to edge of base arena (outside turn 5 safe radius ~229)
  player.x = 300;
  player.y = 555;

  const res = simulateTurn({
    turn: 5,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [],
    enemyActions: [],
  });

  assert.equal(res.playerRingBurn, RING_BURN_DAMAGE);
  assert.equal(res.finalPlayer.hp, 100 - RING_BURN_DAMAGE);
});

test('CPU tactical and dummy generators obey AP <= 3 and Ink <= 360', () => {
  const { player, enemy } = createInitialUnits();
  const dummyActs = generateCpuActions({
    turn: 1,
    mode: 'dummy',
    enemy,
    player,
    enemyLoadout: DEFAULT_ENEMY_LOADOUT,
  });
  assert.equal(dummyActs.length, 1);

  for (let turn = 1; turn <= 6; turn++) {
    const tacActs = generateCpuActions({
      turn,
      mode: 'tactical',
      enemy,
      player,
      enemyLoadout: DEFAULT_ENEMY_LOADOUT,
      seed: turn * 123,
    });
    assert.ok(tacActs.length <= MAX_AP);
    const totalInk = tacActs.reduce((acc, a) => acc + a.inkCost, 0);
    assert.ok(totalInk <= MAX_INK, `CPU exceeded ink: ${totalInk}`);
  }
});

test('resolveSmartSkillForGesture maps tap/swipe & anchor proximity intuitively', () => {
  const anchor = { x: 300, y: 435 };

  // Loadout: dash_slash + meteor_trap + parry_stance
  assert.equal(
    resolveSmartSkillForGesture({
      gesture: 'tap',
      startPt: { x: 305, y: 440 },
      anchorPos: anchor,
      loadout: ['dash_slash', 'meteor_trap', 'parry_stance'],
      currentSelected: 'dash_slash',
      smartEnabled: true,
    }),
    'parry_stance'
  );

  assert.equal(
    resolveSmartSkillForGesture({
      gesture: 'tap',
      startPt: { x: 300, y: 180 },
      anchorPos: anchor,
      loadout: ['dash_slash', 'meteor_trap', 'parry_stance'],
      currentSelected: 'dash_slash',
      smartEnabled: true,
    }),
    'meteor_trap'
  );

  // Loadout: dash_slash + energy_shield + parry_stance
  assert.equal(
    resolveSmartSkillForGesture({
      gesture: 'swipe',
      startPt: { x: 220, y: 290 },
      anchorPos: anchor,
      loadout: ['dash_slash', 'energy_shield', 'parry_stance'],
      currentSelected: 'dash_slash',
      smartEnabled: true,
    }),
    'energy_shield'
  );

  assert.equal(
    resolveSmartSkillForGesture({
      gesture: 'swipe',
      startPt: { x: 302, y: 430 },
      anchorPos: anchor,
      loadout: ['dash_slash', 'energy_shield', 'parry_stance'],
      currentSelected: 'energy_shield',
      smartEnabled: true,
    }),
    'dash_slash'
  );
});

test('ult_cross_slash costs 0 ink, shatters enemy energy_shield, and deals dash + delayed rift damage', () => {
  const { player, enemy } = createInitialUnits();
  const pUlt = buildSwipeAction({
    id: 'p_ult',
    skillId: 'ult_cross_slash',
    rawPoints: [
      { x: player.x, y: player.y },
      { x: enemy.x, y: enemy.y },
    ],
    startTime: 0,
    remainingInk: 0,
  })!;
  assert.ok(pUlt);
  assert.equal(pUlt.inkCost, 0);

  const eShield = buildSwipeAction({
    id: 'e_sh',
    skillId: 'energy_shield',
    rawPoints: [
      { x: 240, y: 300 },
      { x: 360, y: 300 },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;

  const res = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [pUlt],
    enemyActions: [eShield],
  });

  assert.ok(res.events.some((e) => e.kind === 'shield_break'));
  assert.ok(res.events.some((e) => e.kind === 'ult_explode'));
  assert.equal(res.finalEnemy.hp, 100 - 36);
});

test('ult_arc_nova detonates at 0.85s for 40 damage across 92px radius', () => {
  const { player, enemy } = createInitialUnits();
  const pUlt = buildTapAction({
    id: 'p_nova',
    skillId: 'ult_arc_nova',
    target: { x: enemy.x + 60, y: enemy.y },
    startTime: 0,
  })!;

  const res = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [pUlt],
    enemyActions: [],
  });

  const novaEv = res.events.find((e) => e.kind === 'ult_explode');
  assert.ok(novaEv);
  assert.ok(Math.abs(novaEv.time - 0.85) < 0.05);
  assert.equal(res.finalEnemy.hp, 100 - 40);
  assert.ok(res.enemyUltGain > 18);
});

test('resolveSmartSkillForGesture disambiguates same-category skills by drag direction', () => {
  const anchor = { x: 300, y: 435 };
  const enemy = { x: 300, y: 165 };

  // Both dash_slash and step_evade equipped: drag toward enemy -> dash_slash; drag away -> step_evade
  assert.equal(
    resolveSmartSkillForGesture({
      gesture: 'swipe',
      startPt: { x: 300, y: 435 },
      dragEndPt: { x: 300, y: 310 },
      anchorPos: anchor,
      enemyPos: enemy,
      loadout: ['dash_slash', 'step_evade', 'meteor_trap'],
      currentSelected: 'step_evade',
      smartEnabled: true,
    }),
    'dash_slash'
  );

  assert.equal(
    resolveSmartSkillForGesture({
      gesture: 'swipe',
      startPt: { x: 300, y: 435 },
      dragEndPt: { x: 300, y: 520 },
      anchorPos: anchor,
      enemyPos: enemy,
      loadout: ['dash_slash', 'step_evade', 'meteor_trap'],
      currentSelected: 'dash_slash',
      smartEnabled: true,
    }),
    'step_evade'
  );

  // Both energy_shield and slash_wave equipped: lateral line -> energy_shield; radial outward ray -> slash_wave
  assert.equal(
    resolveSmartSkillForGesture({
      gesture: 'swipe',
      startPt: { x: 250, y: 320 },
      dragEndPt: { x: 350, y: 320 },
      anchorPos: anchor,
      enemyPos: enemy,
      loadout: ['energy_shield', 'slash_wave', 'parry_stance'],
      currentSelected: 'slash_wave',
      smartEnabled: true,
    }),
    'energy_shield'
  );

  assert.equal(
    resolveSmartSkillForGesture({
      gesture: 'swipe',
      startPt: { x: 300, y: 340 },
      dragEndPt: { x: 300, y: 190 },
      anchorPos: anchor,
      enemyPos: enemy,
      loadout: ['energy_shield', 'slash_wave', 'parry_stance'],
      currentSelected: 'energy_shield',
      smartEnabled: true,
    }),
    'slash_wave'
  );
});

test('delayed dash_slash (waitBefore 0.75s) punishes 0.65s parry_stance during 0.3s recovery gap', () => {
  const { player, enemy } = createInitialUnits();
  enemy.y = player.y - 110;

  const pDashDelayed = buildSwipeAction({
    id: 'p_wait_dash',
    skillId: 'dash_slash',
    rawPoints: [
      { x: player.x, y: player.y },
      { x: enemy.x, y: enemy.y },
    ],
    startTime: 0.75,
    waitBefore: 0.75,
    remainingInk: MAX_INK,
  })!;
  const eParry = buildTapAction({
    id: 'e_parry',
    skillId: 'parry_stance',
    target: { x: enemy.x, y: enemy.y },
    startTime: 0,
  })!;

  assert.equal(SKILLS.parry_stance.activeDuration, 0.65);
  assert.equal(eParry.timelineAdvance, 0.95);

  const res = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [pDashDelayed],
    enemyActions: [eParry],
  });

  assert.equal(res.events.some((e) => e.kind === 'parry'), false);
  assert.equal(res.finalPlayer.hp, 100);
  assert.equal(res.finalEnemy.hp, 100 - SKILLS.dash_slash.damage);
});

test('rechainPlottedActions re-anchors subsequent moves and preserves waitBefore when deleting action #1', () => {
  const startPos = { x: 300, y: 435 };
  const a1 = buildSwipeAction({
    id: 'a1',
    skillId: 'dash_slash',
    rawPoints: [
      { x: 300, y: 435 },
      { x: 300, y: 315 },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;
  const a2 = buildSwipeAction({
    id: 'a2',
    skillId: 'step_evade',
    rawPoints: [
      { x: 300, y: 315 },
      { x: 220, y: 315 },
    ],
    startTime: a1.timelineAdvance + 0.4,
    waitBefore: 0.4,
    remainingInk: MAX_INK - a1.inkCost,
  })!;

  const rechained = rechainPlottedActions(startPos, [a2], MAX_INK);
  assert.equal(rechained.length, 1);
  assert.equal(rechained[0].startTime, 0.4);
  assert.equal(rechained[0].waitBefore, 0.4);
  assert.equal(Math.round(rechained[0].points[0].x), 300);
  assert.equal(Math.round(rechained[0].points[0].y), 435);
  assert.equal(Math.round(rechained[0].points[rechained[0].points.length - 1].x), 220);
});

test('CPU counter_shield and rush_trap personalities respect AP and Ink limits', () => {
  const { player, enemy } = createInitialUnits();
  for (const mode of ['counter_shield', 'rush_trap'] as const) {
    const preset = getCpuPresetForMode(mode);
    assert.equal(preset.loadout.length, 2);
    assert.equal(
      preset.loadout.filter((id) => SKILLS[id].inputType === 'tap').length,
      1
    );
    assert.equal(
      preset.loadout.filter((id) => SKILLS[id].inputType === 'swipe').length,
      1
    );
    const acts = generateCpuActions({
      turn: 2,
      mode,
      enemy,
      player,
      enemyLoadout: preset.loadout,
      seed: 42,
    });
    assert.ok(acts.length > 0 && acts.length <= MAX_AP);
    const ink = acts.reduce((acc, a) => acc + a.inkCost, 0);
    assert.ok(ink <= MAX_INK);
  }
});

test('2-skill loadout maps tap and swipe gestures 1-to-1 without ambiguity', () => {
  const anchor = { x: 300, y: 435 };
  const loadout: ['dash_slash', 'meteor_trap'] = ['dash_slash', 'meteor_trap'];

  assert.equal(
    resolveSmartSkillForGesture({
      gesture: 'tap',
      startPt: { x: 300, y: 435 }, // even near anchor, resolves to equipped tap skill
      anchorPos: anchor,
      loadout,
      currentSelected: 'dash_slash',
      smartEnabled: true,
    }),
    'meteor_trap'
  );

  assert.equal(
    resolveSmartSkillForGesture({
      gesture: 'swipe',
      startPt: { x: 200, y: 200 }, // anywhere on arena, resolves to equipped swipe skill
      anchorPos: anchor,
      loadout,
      currentSelected: 'meteor_trap',
      smartEnabled: true,
    }),
    'dash_slash'
  );
});

test('CPU difficulty tiers differentiate Easy (<=2 acts, no wait) and Hard (habit counter + AP/Ink valid)', () => {
  const { player, enemy } = createInitialUnits();

  // Easy tier: max 2 actions, <= 210 ink, no waitBefore feints
  for (let t = 1; t <= 4; t++) {
    const easyActs = generateCpuActions({
      turn: t,
      mode: 'tactical',
      difficulty: 'easy',
      enemy,
      player,
      enemyLoadout: DEFAULT_ENEMY_LOADOUT,
      seed: t * 55,
    });
    assert.ok(easyActs.length > 0 && easyActs.length <= 2);
    assert.ok(easyActs.every((a) => a.waitBefore === 0));
    const ink = easyActs.reduce((acc, a) => acc + a.inkCost, 0);
    assert.ok(ink <= 215);
  }

  // Hard tier vs a player who opened with parry_stance last turn
  const playerLastParry = [
    buildTapAction({
      id: 'p_prev_parry',
      skillId: 'parry_stance',
      target: { x: player.x, y: player.y },
      startTime: 0,
    })!,
  ];
  const hardActs = generateCpuActions({
    turn: 2,
    mode: 'rush_trap',
    difficulty: 'hard',
    enemy,
    player,
    enemyLoadout: getCpuPresetForMode('rush_trap').loadout,
    lastPlayerActions: playerLastParry,
    seed: 77,
  });
  assert.ok(hardActs.length > 0 && hardActs.length <= MAX_AP);
  const hardInk = hardActs.reduce((acc, a) => acc + a.inkCost, 0);
  assert.ok(hardInk <= MAX_INK);
  // Hard AI should either delay a dash (> 0 waitBefore), use a trap, or evade rather than blindly rushing at t=0
  assert.ok(
    hardActs.some(
      (a) =>
        a.waitBefore > 0 ||
        a.skillId === 'meteor_trap' ||
        a.skillId === 'step_evade'
    )
  );
});

test('energy_shield clamps deployment points within SHIELD_DEPLOY_RADIUS of anchorPos', () => {
  const anchorPos = { x: 300, y: 435 };
  // Attempt to draw a shield far across the arena on top of enemy spawn (y=165)
  const shield = buildSwipeAction({
    id: 'p_sh_clamp',
    skillId: 'energy_shield',
    rawPoints: [
      { x: 200, y: 165 },
      { x: 400, y: 165 },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
    anchorPos,
  });

  assert.ok(shield);
  for (const pt of shield.points) {
    const d = distance(pt, anchorPos);
    assert.ok(
      d <= SHIELD_DEPLOY_RADIUS + 0.5,
      `shield point (${pt.x}, ${pt.y}) exceeded SHIELD_DEPLOY_RADIUS=${SHIELD_DEPLOY_RADIUS} (dist=${d.toFixed(1)})`
    );
  }
});

test('parry_stance cannot block ranged slash_wave or meteor_trap', () => {
  const { player, enemy } = createInitialUnits();
  enemy.y = player.y - 140;

  const eParry = buildTapAction({
    id: 'e_parry_wave',
    skillId: 'parry_stance',
    target: { x: enemy.x, y: enemy.y },
    startTime: 0,
  })!;
  const pWave = buildSwipeAction({
    id: 'p_wave',
    skillId: 'slash_wave',
    rawPoints: [
      { x: player.x, y: player.y },
      { x: enemy.x, y: enemy.y },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;

  const waveRes = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [pWave],
    enemyActions: [eParry],
  });

  assert.equal(waveRes.events.some((e) => e.kind === 'parry'), false);
  assert.equal(waveRes.finalEnemy.hp, 100 - SKILLS.slash_wave.damage);

  // Meteor trap detonating during parry window (startTime=0, detonate at 1.5s, parry at 1.2s)
  const pTrap = buildTapAction({
    id: 'p_trap',
    skillId: 'meteor_trap',
    target: { x: enemy.x, y: enemy.y },
    startTime: 0,
  })!;
  const eLateParry = buildTapAction({
    id: 'e_parry_trap',
    skillId: 'parry_stance',
    target: { x: enemy.x, y: enemy.y },
    startTime: 1.2,
    waitBefore: 1.2,
  })!;

  const trapRes = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [pTrap],
    enemyActions: [eLateParry],
  });

  assert.equal(trapRes.events.some((e) => e.kind === 'parry'), false);
  assert.equal(trapRes.finalEnemy.hp, 100 - SKILLS.meteor_trap.damage);
});

test('step_evade dodge grants +30 ULT bonus and empowered (+8 DMG) on next hit', () => {
  const { player, enemy } = createInitialUnits();
  enemy.y = player.y - 80;

  const pStep = buildSwipeAction({
    id: 'p_dodge_step',
    skillId: 'step_evade',
    rawPoints: [
      { x: player.x, y: player.y },
      { x: player.x, y: player.y - 40 },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;
  const eWave = buildSwipeAction({
    id: 'e_wave',
    skillId: 'slash_wave',
    rawPoints: [
      { x: enemy.x, y: enemy.y },
      { x: player.x, y: player.y },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;

  const dodgeRes = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [pStep],
    enemyActions: [eWave],
  });

  assert.ok(dodgeRes.events.some((e) => e.kind === 'dodge'));
  assert.equal(dodgeRes.finalPlayer.empowered, true);
  assert.ok(
    dodgeRes.playerUltGain >= 30,
    `expected dodge ULT gain >= 30, got ${dodgeRes.playerUltGain}`
  );

  // Next turn: empowered player hits enemy with dash_slash for 24 + 8 = 32 DMG and consumes empowered
  const empoweredPlayer = { ...dodgeRes.finalPlayer };
  const pFollowDash = buildSwipeAction({
    id: 'p_emp_dash',
    skillId: 'dash_slash',
    rawPoints: [
      { x: empoweredPlayer.x, y: empoweredPlayer.y },
      { x: enemy.x, y: enemy.y },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;

  const followRes = simulateTurn({
    turn: 2,
    playerStart: empoweredPlayer,
    enemyStart: dodgeRes.finalEnemy,
    playerActions: [pFollowDash],
    enemyActions: [],
  });

  assert.equal(
    followRes.finalEnemy.hp,
    dodgeRes.finalEnemy.hp - (SKILLS.dash_slash.damage + 8)
  );
  assert.equal(followRes.finalPlayer.empowered, false);
});

test('all 3 詰めデュエル puzzles are 1-turn solvable with valid player actions', () => {
  // Puzzle 1: Wait Feint (+0.8s) + dash_slash beats parry_stance
  const pz1 = PUZZLES[0];
  const pz1Dash = buildSwipeAction({
    id: 'pz1_p1',
    skillId: 'dash_slash',
    rawPoints: [
      { x: pz1.playerStart.x, y: pz1.playerStart.y },
      { x: pz1.enemyStart.x, y: pz1.enemyStart.y },
    ],
    startTime: 0.8,
    waitBefore: 0.8,
    remainingInk: MAX_INK,
  })!;
  const res1 = simulateTurn({
    turn: 1,
    playerStart: pz1.playerStart,
    enemyStart: pz1.enemyStart,
    playerActions: [pz1Dash],
    enemyActions: pz1.enemyActions,
  });
  assert.ok(res1.finalEnemy.hp <= 0 && res1.finalPlayer.hp > 0);

  // Puzzle 2: step_evade away + meteor_trap at playerStart (enemy endpoint)
  const pz2 = PUZZLES[1];
  const pz2Step = buildSwipeAction({
    id: 'pz2_p1',
    skillId: 'step_evade',
    rawPoints: [
      { x: pz2.playerStart.x, y: pz2.playerStart.y },
      { x: pz2.playerStart.x + 80, y: pz2.playerStart.y },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;
  const pz2Trap = buildTapAction({
    id: 'pz2_p2',
    skillId: 'meteor_trap',
    target: { x: pz2.playerStart.x, y: pz2.playerStart.y },
    startTime: pz2Step.timelineAdvance,
  })!;
  const res2 = simulateTurn({
    turn: 1,
    playerStart: pz2.playerStart,
    enemyStart: pz2.enemyStart,
    playerActions: [pz2Step, pz2Trap],
    enemyActions: pz2.enemyActions,
  });
  assert.ok(res2.finalEnemy.hp <= 0 && res2.finalPlayer.hp > 0);

  // Puzzle 3: ult_cross_slash shatters enemy shield and kills enemy
  const pz3 = PUZZLES[2];
  const pz3Ult = buildSwipeAction({
    id: 'pz3_p1',
    skillId: 'ult_cross_slash',
    rawPoints: [
      { x: pz3.playerStart.x, y: pz3.playerStart.y },
      { x: pz3.enemyStart.x, y: pz3.enemyStart.y },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;
  const res3 = simulateTurn({
    turn: 1,
    playerStart: pz3.playerStart,
    enemyStart: pz3.enemyStart,
    playerActions: [pz3Ult],
    enemyActions: pz3.enemyActions,
  });
  assert.ok(res3.events.some((e) => e.kind === 'shield_break'));
  assert.ok(res3.finalEnemy.hp <= 0 && res3.finalPlayer.hp > 0);
});

test('gravity_well pulls enemy, bends dash trajectory, deals 10 DMG bypassing parry, and can be dodged', () => {
  const { player, enemy } = createInitialUnits();
  // Place gravity well 60px to the right of enemy spawn so it captures & pulls enemy rightward and bypasses parry
  const wellPos = { x: enemy.x + 60, y: enemy.y };
  const pWell = buildTapAction({
    id: 'p_well',
    skillId: 'gravity_well',
    target: wellPos,
    startTime: 0,
  })!;
  const eParry = buildTapAction({
    id: 'e_parry',
    skillId: 'parry_stance',
    target: { x: enemy.x, y: enemy.y },
    startTime: 0,
  })!;
  const eDashDown = buildSwipeAction({
    id: 'e_dash',
    skillId: 'dash_slash',
    rawPoints: [
      { x: enemy.x, y: enemy.y },
      { x: enemy.x, y: enemy.y + 120 },
    ],
    startTime: eParry.timelineAdvance,
    remainingInk: MAX_INK,
  })!;

  const res = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [pWell],
    enemyActions: [eParry, eDashDown],
  });

  assert.ok(res.events.some((e) => e.kind === 'gravity_pull'));
  assert.equal(res.finalEnemy.hp, 100 - SKILLS.gravity_well.damage);
  assert.ok(
    res.finalEnemy.x > enemy.x + 15,
    `expected gravity_well to pull/bend enemy rightward, got x=${res.finalEnemy.x} vs start ${enemy.x}`
  );

  // Invulnerable step_evade dashing through & out of gravity well before 0.45s expires avoids damage and empowers
  const eStep = buildSwipeAction({
    id: 'e_step',
    skillId: 'step_evade',
    rawPoints: [
      { x: enemy.x, y: enemy.y },
      { x: enemy.x + 160, y: enemy.y },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;
  const dodgeRes = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [pWell],
    enemyActions: [eStep],
  });

  assert.equal(dodgeRes.finalEnemy.hp, 100);
  assert.ok(dodgeRes.events.some((e) => e.kind === 'dodge'));
  assert.equal(dodgeRes.finalEnemy.empowered, true);
});

test('computeReserveUltBonus rewards unused AP and Ink, and returns 0 when ULT is used', () => {
  const fullReserve = computeReserveUltBonus([]);
  assert.equal(fullReserve, 27); // 3 AP * 6 + floor(360 / 40) = 18 + 9

  const trapOnly = buildTapAction({
    id: 't1',
    skillId: 'meteor_trap',
    target: { x: 300, y: 200 },
    startTime: 0,
  })!;
  assert.equal(computeReserveUltBonus([trapOnly]), 21); // 2 AP * 6 + 9

  const ultAct = buildTapAction({
    id: 'u1',
    skillId: 'ult_arc_nova',
    target: { x: 300, y: 200 },
    startTime: 0,
  })!;
  assert.equal(computeReserveUltBonus([ultAct]), 0);

  const { player, enemy } = createInitialUnits();
  const sim = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [trapOnly],
    enemyActions: [],
  });
  assert.equal(sim.playerReserveBonus, 21);
  assert.ok(sim.playerUltGain >= 18 + 21);
});

test('getGauntletStageConfig progresses from Easy (85 HP) -> Normal (95 HP) -> Hard (100 HP)', () => {
  const s1 = getGauntletStageConfig(1);
  const s2 = getGauntletStageConfig(2);
  const s3 = getGauntletStageConfig(3);

  assert.equal(s1.difficulty, 'easy');
  assert.equal(s1.enemyHp, 85);
  assert.equal(s2.difficulty, 'normal');
  assert.equal(s2.enemyHp, 95);
  assert.equal(s3.difficulty, 'hard');
  assert.equal(s3.enemyHp, 100);
});

test('consecutive energy_shield placements stagger start times instead of deploying simultaneously', () => {
  const { player } = createInitialUnits();
  const s1 = buildSwipeAction({
    id: 'sh1',
    skillId: 'energy_shield',
    rawPoints: [
      { x: 250, y: 370 },
      { x: 350, y: 370 },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
    anchorPos: player,
  })!;
  assert.ok(s1);
  assert.ok(
    s1.timelineAdvance >= 0.85,
    `expected shield timelineAdvance >= 0.85s, got ${s1.timelineAdvance}`
  );

  const s2 = buildSwipeAction({
    id: 'sh2',
    skillId: 'energy_shield',
    rawPoints: [
      { x: 250, y: 360 },
      { x: 350, y: 360 },
    ],
    startTime: s1.startTime + s1.timelineAdvance,
    remainingInk: MAX_INK - s1.inkCost,
    anchorPos: player,
  })!;
  const s3 = buildSwipeAction({
    id: 'sh3',
    skillId: 'energy_shield',
    rawPoints: [
      { x: 250, y: 350 },
      { x: 350, y: 350 },
    ],
    startTime: s2.startTime + s2.timelineAdvance,
    remainingInk: MAX_INK - s1.inkCost - s2.inkCost,
    anchorPos: player,
  })!;

  assert.ok(s2.startTime >= 0.85);
  assert.ok(s3.startTime >= 1.7);

  // Verify shield #2 does not appear in frame t=0.3s before its staggered start time
  const res = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: createInitialUnits().enemy,
    playerActions: [s1, s2, s3],
    enemyActions: [],
  });
  const earlyFrame = res.frames[Math.floor(0.3 * 60)];
  assert.equal(earlyFrame.shields.length, 1);
  const lateFrame = res.frames[Math.floor(1.8 * 60)];
  assert.ok(lateFrame.shields.length >= 1);
});

test('shockwave deals 12 DMG with strong knockback and bypasses parry_stance', () => {
  const { player, enemy } = createInitialUnits();
  enemy.y = player.y - 50;

  const pShock = buildTapAction({
    id: 'p_sw',
    skillId: 'shockwave',
    target: { x: player.x, y: player.y },
    startTime: 0,
  })!;
  const eParry = buildTapAction({
    id: 'e_parry',
    skillId: 'parry_stance',
    target: { x: enemy.x, y: enemy.y },
    startTime: 0,
  })!;

  const res = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [pShock],
    enemyActions: [eParry],
  });

  assert.ok(res.events.some((e) => e.kind === 'shockwave_burst'));
  assert.equal(res.events.some((e) => e.kind === 'parry'), false);
  assert.equal(res.finalPlayer.hp, 100);
  assert.equal(res.finalEnemy.hp, 100 - SKILLS.shockwave.damage);
  assert.ok(res.finalEnemy.y < enemy.y - 15);
});

test('smoke_decoy intercepts dash_slash (16 DMG + stun) and destroys projectiles', () => {
  const { player, enemy } = createInitialUnits();
  const decoyPos = { x: player.x, y: player.y - 80 };
  const pDecoy = buildTapAction({
    id: 'p_dec',
    skillId: 'smoke_decoy',
    target: decoyPos,
    startTime: 0,
  })!;
  const eDash = buildSwipeAction({
    id: 'e_dash',
    skillId: 'dash_slash',
    rawPoints: [
      { x: enemy.x, y: enemy.y },
      { x: player.x, y: player.y },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;

  const dashRes = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [pDecoy],
    enemyActions: [eDash],
  });

  assert.ok(dashRes.events.some((e) => e.kind === 'decoy_trigger'));
  assert.equal(dashRes.finalPlayer.hp, 100);
  assert.equal(dashRes.finalEnemy.hp, 100 - SKILLS.smoke_decoy.damage);

  const eWave = buildSwipeAction({
    id: 'e_wave',
    skillId: 'slash_wave',
    rawPoints: [
      { x: enemy.x, y: enemy.y },
      { x: player.x, y: player.y },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;

  const waveRes = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [pDecoy],
    enemyActions: [eWave],
  });

  assert.ok(waveRes.events.some((e) => e.kind === 'decoy_trigger'));
  assert.equal(waveRes.finalPlayer.hp, 100);
});

test('chrono_field halves enemy movement and projectile speed (0.5x)', () => {
  const { player, enemy } = createInitialUnits();
  const fieldPos = { x: enemy.x, y: enemy.y + 80 };
  const pChrono = buildTapAction({
    id: 'p_cf',
    skillId: 'chrono_field',
    target: fieldPos,
    startTime: 0,
  })!;
  const eDash = buildSwipeAction({
    id: 'e_dash',
    skillId: 'dash_slash',
    rawPoints: [
      { x: enemy.x, y: enemy.y },
      { x: enemy.x, y: enemy.y + 240 },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;

  const normalRes = simulateTurn({
    turn: 1,
    playerStart: { ...player, x: 140 },
    enemyStart: enemy,
    playerActions: [],
    enemyActions: [eDash],
  });
  const slowedRes = simulateTurn({
    turn: 1,
    playerStart: { ...player, x: 140 },
    enemyStart: enemy,
    playerActions: [pChrono],
    enemyActions: [eDash],
  });

  assert.ok(slowedRes.events.some((e) => e.kind === 'chrono_deploy'));
  assert.ok(slowedRes.frames.some((f) => f.enemy.slowed));
  const checkStep = Math.floor(0.55 * 60);
  const normalDist = normalRes.frames[checkStep].enemy.y - enemy.y;
  const slowedDist = slowedRes.frames[checkStep].enemy.y - enemy.y;
  assert.ok(
    slowedDist < normalDist * 0.82,
    `expected chrono_field to slow dash progress (${slowedDist.toFixed(1)} vs ${normalDist.toFixed(1)})`
  );
});

test('dash_cross deals 24 DMG in r54 X-slash burst at endpoint and can be parried there', () => {
  const { player, enemy } = createInitialUnits();
  const pCross = buildSwipeAction({
    id: 'p_cross',
    skillId: 'dash_cross',
    rawPoints: [
      { x: player.x, y: player.y },
      { x: enemy.x + 38, y: enemy.y },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;

  const hitRes = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [pCross],
    enemyActions: [],
  });

  assert.ok(hitRes.events.some((e) => e.kind === 'cross_slash_burst'));
  assert.equal(hitRes.finalEnemy.hp, 100 - SKILLS.dash_cross.damage);

  // Close-range parry beats dash_cross at endpoint
  const nearEnemy = { ...enemy, y: player.y - 100 };
  const pShortCross = buildSwipeAction({
    id: 'p_cross_short',
    skillId: 'dash_cross',
    rawPoints: [
      { x: player.x, y: player.y },
      { x: nearEnemy.x, y: nearEnemy.y + 20 },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;
  const eParry = buildTapAction({
    id: 'e_parry',
    skillId: 'parry_stance',
    target: { x: nearEnemy.x, y: nearEnemy.y },
    startTime: 0,
  })!;

  const parryRes = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: nearEnemy,
    playerActions: [pShortCross],
    enemyActions: [eParry],
  });

  assert.ok(parryRes.events.some((e) => e.kind === 'parry'));
  assert.equal(parryRes.finalEnemy.hp, 100);
  assert.equal(parryRes.finalPlayer.hp, 100 - SKILLS.parry_stance.damage);
});

test('boomerang_blade deals 12 DMG outbound and 14 DMG returning (26 total)', () => {
  const { player, enemy } = createInitialUnits();
  enemy.y = player.y - 110;

  const pBoom = buildSwipeAction({
    id: 'p_boom',
    skillId: 'boomerang_blade',
    rawPoints: [
      { x: player.x, y: player.y },
      { x: enemy.x, y: enemy.y - 45 },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;

  const res = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [pBoom],
    enemyActions: [],
  });

  const hits = res.events.filter((e) => e.kind === 'hit');
  assert.equal(hits.length, 2);
  assert.equal(res.finalEnemy.hp, 100 - (12 + 14));
});

test('anchor_hook hits for 10 DMG, pulls target toward caster, and bypasses parry_stance', () => {
  const { player, enemy } = createInitialUnits();
  const pHook = buildSwipeAction({
    id: 'p_hook',
    skillId: 'anchor_hook',
    rawPoints: [
      { x: player.x, y: player.y },
      { x: enemy.x, y: enemy.y },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;
  const eParry = buildTapAction({
    id: 'e_parry',
    skillId: 'parry_stance',
    target: { x: enemy.x, y: enemy.y },
    startTime: 0,
  })!;

  const res = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [pHook],
    enemyActions: [eParry],
  });

  assert.ok(res.events.some((e) => e.kind === 'hook_pull'));
  assert.equal(res.events.some((e) => e.kind === 'parry'), false);
  assert.equal(res.finalEnemy.hp, 100 - SKILLS.anchor_hook.damage);
  assert.ok(res.finalEnemy.y > enemy.y + 80);
});

test('mirage_step intercepts enemy dash at departure point and grants +15% ULT bonus', () => {
  const { player, enemy } = createInitialUnits();
  enemy.y = player.y - 110;

  const pMirage = buildSwipeAction({
    id: 'p_mirage',
    skillId: 'mirage_step',
    rawPoints: [
      { x: player.x, y: player.y },
      { x: player.x + 110, y: player.y },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;
  const eDash = buildSwipeAction({
    id: 'e_dash',
    skillId: 'dash_slash',
    rawPoints: [
      { x: enemy.x, y: enemy.y },
      { x: player.x, y: player.y },
    ],
    startTime: 0.08,
    waitBefore: 0.08,
    remainingInk: MAX_INK,
  })!;

  const res = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [pMirage],
    enemyActions: [eDash],
  });

  assert.ok(res.events.some((e) => e.kind === 'shield_block' && e.label?.includes('MIRAGE')));
  assert.equal(res.finalPlayer.hp, 100);
  assert.ok(res.playerUltGain >= 18 + 18 + 15);
});

test('ult_gravity_collapse pulls enemy inward and deals 14 + 28 (42 DMG) across 2 pulses', () => {
  const { player, enemy } = createInitialUnits();
  const pUlt = buildTapAction({
    id: 'p_grav_ult',
    skillId: 'ult_gravity_collapse',
    target: { x: enemy.x + 55, y: enemy.y },
    startTime: 0,
  })!;

  const res = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [pUlt],
    enemyActions: [],
  });

  assert.ok(res.events.some((e) => e.kind === 'gravity_pull'));
  assert.ok(res.events.some((e) => e.kind === 'ult_explode'));
  assert.equal(res.finalEnemy.hp, 100 - 42);
});

test('ult_twin_phantom strikes with main (20) + mirrored phantom (22) and shatters shield', () => {
  const { player, enemy } = createInitialUnits();
  const pUlt = buildSwipeAction({
    id: 'p_twin',
    skillId: 'ult_twin_phantom',
    rawPoints: [
      { x: player.x, y: player.y },
      { x: enemy.x, y: enemy.y },
    ],
    startTime: 0,
    remainingInk: 0,
  })!;
  const eShield = buildSwipeAction({
    id: 'e_sh',
    skillId: 'energy_shield',
    rawPoints: [
      { x: 240, y: 300 },
      { x: 360, y: 300 },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;

  const res = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [pUlt],
    enemyActions: [eShield],
  });

  assert.ok(res.events.some((e) => e.kind === 'shield_break'));
  assert.ok(res.events.some((e) => e.kind === 'ult_explode'));
  assert.equal(res.finalEnemy.hp, 100 - 42);
});

test('anti-warp: knocked-back unit never teleports back and re-anchors subsequent swipe trajectory', () => {
  const { player, enemy } = createInitialUnits();
  enemy.y = player.y - 50; // within shockwave r75

  // Action 1: player waits slightly and intends to dash rightward from original y=435
  // Enemy fires shockwave at t=0.06, knocking player downward (y > 460)
  const eShock = buildTapAction({
    id: 'e_shock',
    skillId: 'shockwave',
    target: { x: enemy.x, y: enemy.y },
    startTime: 0,
  })!;

  const pDash = buildSwipeAction({
    id: 'p_dash_after_kb',
    skillId: 'dash_slash',
    rawPoints: [
      { x: player.x, y: player.y },
      { x: player.x + 120, y: player.y },
    ],
    startTime: 0.4,
    waitBefore: 0.4,
    remainingInk: MAX_INK,
  })!;

  const res = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [pDash],
    enemyActions: [eShock],
  });

  // Verify zero frame-to-frame teleportation jumps across entire simulation
  for (let i = 1; i < res.frames.length; i++) {
    const stepJump = distance(res.frames[i].player, res.frames[i - 1].player);
    assert.ok(
      stepJump <= 14,
      `detected teleport jump of ${stepJump.toFixed(1)}px at frame ${i} (${res.frames[i].time}s)`
    );
  }

  // Player was knocked downward (y > player.y + 15) BEFORE pDash started,
  // and pDash mimicked (+120, 0) horizontally from that knocked-back Y rather than snapping back to y=435
  assert.ok(res.finalPlayer.x >= player.x + 100);
  assert.ok(
    res.finalPlayer.y > player.y + 15,
    `expected player to dash from knocked-back Y (> ${player.y + 15}), got ${res.finalPlayer.y.toFixed(1)}`
  );
});

test('clashed or intercepted ult_cross_slash activates rift only along traveled path and never on un-traveled remainder', () => {
  const { player, enemy } = createInitialUnits();
  // Enemy stays near top (y=150) while planting smoke_decoy mid-arena (y=310)
  const farEnemy = { ...enemy, x: 300, y: 150 };
  const pUlt = buildSwipeAction({
    id: 'p_ult_cut',
    skillId: 'ult_cross_slash',
    rawPoints: [
      { x: player.x, y: player.y }, // (300, 435)
      { x: 300, y: 150 },           // un-traveled far target
    ],
    startTime: 0,
    remainingInk: 0,
  })!;
  const eDecoy = buildTapAction({
    id: 'e_dec_mid',
    skillId: 'smoke_decoy',
    target: { x: 300, y: 310 },
    startTime: 0,
  })!;

  const cutRes = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: farEnemy,
    playerActions: [pUlt],
    enemyActions: [eDecoy],
  });

  const explodeEv = cutRes.events.find((e) => e.kind === 'ult_explode');
  assert.ok(explodeEv, 'expected delayed rift explosion after mid-flight interruption');
  // Enemy at un-traveled y=150 must take ZERO damage
  assert.equal(cutRes.finalEnemy.hp, 100);

  // Inspect exploded rift geometry: no point should extend past the interception zone toward y=150
  const postFrame = cutRes.frames.find((f) => f.rifts.some((r) => r.detonated));
  assert.ok(postFrame);
  const explodedRift = postFrame.rifts.find((r) => r.detonated)!;
  assert.ok(explodedRift.points.length >= 2);
  assert.ok(
    explodedRift.points.every((pt) => pt.y >= 260),
    `expected intercepted rift to stop around decoy (y>=260), minY=${Math.min(...explodedRift.points.map((p) => p.y))}`
  );

  // Dash vs ULT dash clash mid-arena detonates rift around the clash timing (~clash + 0.45s) at traveled segment
  const pUltClash = buildSwipeAction({
    id: 'p_ult_clash',
    skillId: 'ult_cross_slash',
    rawPoints: [
      { x: player.x, y: player.y },
      { x: enemy.x, y: enemy.y },
    ],
    startTime: 0,
    remainingInk: 0,
  })!;
  const eDashClash = buildSwipeAction({
    id: 'e_dash_clash',
    skillId: 'dash_slash',
    rawPoints: [
      { x: enemy.x, y: enemy.y },
      { x: player.x, y: player.y },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;

  const clashRes = simulateTurn({
    turn: 1,
    playerStart: player,
    enemyStart: enemy,
    playerActions: [pUltClash],
    enemyActions: [eDashClash],
  });

  const clashEv = clashRes.events.find((e) => e.kind === 'clash');
  const riftEv = clashRes.events.find((e) => e.kind === 'ult_explode');
  assert.ok(clashEv && riftEv);
  // Delayed rift should detonate ~0.45s after the clash, along the traveled half (y >= 290)
  assert.ok(Math.abs(riftEv.time - (clashEv.time + 0.45)) < 0.08);
  const clashRiftFrame = clashRes.frames.find((f) => f.rifts.some((r) => r.detonated))!;
  const clashRift = clashRiftFrame.rifts.find((r) => r.detonated)!;
  assert.ok(
    clashRift.points.every((pt) => pt.y >= 290),
    `expected clashed ULT rift to trace traveled segment only (y>=290), minY=${Math.min(...clashRift.points.map((p) => p.y))}`
  );
});



test('content volume: 12 puzzles and 7 gauntlet stages are registered', () => {
  assert.ok(PUZZLES.length >= 10, `expected >=10 puzzles, got ${PUZZLES.length}`);
  assert.equal(PUZZLES.length, 12);
  assert.equal(new Set(PUZZLES.map((p) => p.id)).size, PUZZLES.length);
  assert.ok(
    GAUNTLET_STAGES.length >= 5,
    `expected >=5 gauntlet stages, got ${GAUNTLET_STAGES.length}`
  );
  assert.equal(GAUNTLET_STAGES.length, 7);
  assert.deepEqual(
    GAUNTLET_STAGES.map((s) => s.stage),
    [1, 2, 3, 4, 5, 6, 7]
  );
  const last = getGauntletStageConfig(7);
  assert.equal(last.difficulty, 'hard');
  assert.equal(last.enemyHp, 100);
  // Out-of-range stages still clamp to the final stage
  assert.equal(getGauntletStageConfig(99).stage, 7);
});

test('puzzles 4-6 are 1-turn solvable (ranged pierce / boomerang / gravity + dash)', () => {
  // Puzzle 4: slash_wave cannot be parried
  const pz4 = PUZZLES[3];
  const pz4Wave = buildSwipeAction({
    id: 'pz4_p1',
    skillId: 'slash_wave',
    rawPoints: [
      { x: pz4.playerStart.x, y: pz4.playerStart.y },
      { x: pz4.enemyStart.x, y: pz4.enemyStart.y },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;
  const res4 = simulateTurn({
    turn: 1,
    playerStart: pz4.playerStart,
    enemyStart: pz4.enemyStart,
    playerActions: [pz4Wave],
    enemyActions: pz4.enemyActions,
  });
  assert.ok(res4.finalEnemy.hp <= 0 && res4.finalPlayer.hp > 0);

  // Puzzle 5: boomerang hits 12 outbound + 14 returning past the parrying enemy
  const pz5 = PUZZLES[4];
  const pz5Boom = buildSwipeAction({
    id: 'pz5_p1',
    skillId: 'boomerang_blade',
    rawPoints: [
      { x: pz5.playerStart.x, y: pz5.playerStart.y },
      { x: pz5.enemyStart.x, y: pz5.enemyStart.y - 45 },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;
  const res5 = simulateTurn({
    turn: 1,
    playerStart: pz5.playerStart,
    enemyStart: pz5.enemyStart,
    playerActions: [pz5Boom],
    enemyActions: pz5.enemyActions,
  });
  assert.ok(res5.finalEnemy.hp <= 0 && res5.finalPlayer.hp > 0);

  // Puzzle 6: gravity_well (10, ignores parry) + dash_slash after the parry expires (+0.8s)
  const pz6 = PUZZLES[5];
  const pz6Well = buildTapAction({
    id: 'pz6_p1',
    skillId: 'gravity_well',
    target: { x: pz6.enemyStart.x, y: pz6.enemyStart.y },
    startTime: 0,
  })!;
  const pz6Dash = buildSwipeAction({
    id: 'pz6_p2',
    skillId: 'dash_slash',
    rawPoints: [
      { x: pz6.playerStart.x, y: pz6.playerStart.y },
      { x: pz6.enemyStart.x, y: pz6.enemyStart.y },
    ],
    startTime: pz6Well.timelineAdvance + 0.55,
    waitBefore: 0.55,
    remainingInk: MAX_INK,
  })!;
  const res6 = simulateTurn({
    turn: 1,
    playerStart: pz6.playerStart,
    enemyStart: pz6.enemyStart,
    playerActions: [pz6Well, pz6Dash],
    enemyActions: pz6.enemyActions,
  });
  assert.ok(res6.finalEnemy.hp <= 0 && res6.finalPlayer.hp > 0);
});

test('puzzles 7-9 are 1-turn solvable (smoke decoy / hook + dash / mirage bait)', () => {
  // Puzzle 7: step aside + smoke_decoy at the dash endpoint intercepts it
  const pz7 = PUZZLES[6];
  const pz7Step = buildSwipeAction({
    id: 'pz7_p1',
    skillId: 'step_evade',
    rawPoints: [
      { x: pz7.playerStart.x, y: pz7.playerStart.y },
      { x: pz7.playerStart.x + 80, y: pz7.playerStart.y },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;
  const pz7Decoy = buildTapAction({
    id: 'pz7_p2',
    skillId: 'smoke_decoy',
    target: { x: pz7.playerStart.x, y: pz7.playerStart.y },
    startTime: pz7Step.timelineAdvance,
  })!;
  const res7 = simulateTurn({
    turn: 1,
    playerStart: pz7.playerStart,
    enemyStart: pz7.enemyStart,
    playerActions: [pz7Step, pz7Decoy],
    enemyActions: pz7.enemyActions,
  });
  assert.ok(res7.finalEnemy.hp <= 0 && res7.finalPlayer.hp > 0);

  // Puzzle 8: anchor_hook (10 + pull, unparryable) + delayed dash_slash after the parry ends
  const pz8 = PUZZLES[7];
  const pz8Hook = buildSwipeAction({
    id: 'pz8_p1',
    skillId: 'anchor_hook',
    rawPoints: [
      { x: pz8.playerStart.x, y: pz8.playerStart.y },
      { x: pz8.enemyStart.x, y: pz8.enemyStart.y },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;
  const pz8Dash = buildSwipeAction({
    id: 'pz8_p2',
    skillId: 'dash_slash',
    rawPoints: [
      { x: pz8.playerStart.x, y: pz8.playerStart.y },
      { x: pz8.enemyStart.x, y: pz8.enemyStart.y },
    ],
    // Wait for the enemy's parry (0.65s) to expire before the dash lands
    startTime: pz8Hook.timelineAdvance + 0.3,
    waitBefore: 0.3,
    remainingInk: MAX_INK,
  })!;
  const res8 = simulateTurn({
    turn: 1,
    playerStart: pz8.playerStart,
    enemyStart: pz8.enemyStart,
    playerActions: [pz8Hook, pz8Dash],
    enemyActions: pz8.enemyActions,
  });
  assert.ok(res8.finalEnemy.hp <= 0 && res8.finalPlayer.hp > 0);

  // Puzzle 9: mirage_step decoy eats the dash, then a delayed dash_slash hits the stunned, knocked-back enemy
  const pz9 = PUZZLES[8];
  const pz9Mirage = buildSwipeAction({
    id: 'pz9_p1',
    skillId: 'mirage_step',
    rawPoints: [
      { x: pz9.playerStart.x, y: pz9.playerStart.y },
      { x: pz9.playerStart.x + 80, y: pz9.playerStart.y },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;
  const pz9Dash = buildSwipeAction({
    id: 'pz9_p2',
    skillId: 'dash_slash',
    rawPoints: [
      { x: pz9.playerStart.x + 80, y: pz9.playerStart.y },
      // The decoy knocks the enemy back toward its start, so aim slightly past the decoy
      { x: pz9.playerStart.x, y: pz9.playerStart.y - 70 },
    ],
    startTime: pz9Mirage.timelineAdvance + 0.45,
    waitBefore: 0.45,
    remainingInk: MAX_INK,
  })!;
  const res9 = simulateTurn({
    turn: 1,
    playerStart: pz9.playerStart,
    enemyStart: pz9.enemyStart,
    playerActions: [pz9Mirage, pz9Dash],
    enemyActions: pz9.enemyActions,
  });
  assert.ok(res9.finalEnemy.hp <= 0 && res9.finalPlayer.hp > 0);
});

test('puzzles 10-12 are 1-turn solvable with their charged ULTs', () => {
  // Puzzle 10: ult_arc_nova (40) — explosions cannot be parried
  const pz10 = PUZZLES[9];
  const pz10Ult = buildTapAction({
    id: 'pz10_p1',
    skillId: 'ult_arc_nova',
    target: { x: pz10.enemyStart.x, y: pz10.enemyStart.y },
    startTime: 0,
  })!;
  const res10 = simulateTurn({
    turn: 1,
    playerStart: pz10.playerStart,
    enemyStart: pz10.enemyStart,
    playerActions: [pz10Ult],
    enemyActions: pz10.enemyActions,
  });
  assert.ok(res10.finalEnemy.hp <= 0 && res10.finalPlayer.hp > 0);

  // Puzzle 11: ult_twin_phantom shatters the shield and kills (20 + 22)
  const pz11 = PUZZLES[10];
  const pz11Ult = buildSwipeAction({
    id: 'pz11_p1',
    skillId: 'ult_twin_phantom',
    rawPoints: [
      { x: pz11.playerStart.x, y: pz11.playerStart.y },
      { x: pz11.enemyStart.x, y: pz11.enemyStart.y },
    ],
    startTime: 0,
    remainingInk: MAX_INK,
  })!;
  const res11 = simulateTurn({
    turn: 1,
    playerStart: pz11.playerStart,
    enemyStart: pz11.enemyStart,
    playerActions: [pz11Ult],
    enemyActions: pz11.enemyActions,
  });
  assert.ok(res11.events.some((e) => e.kind === 'shield_break'));
  assert.ok(res11.finalEnemy.hp <= 0 && res11.finalPlayer.hp > 0);

  // Puzzle 12: ult_gravity_collapse on the dash path pulls the enemy back (14 + 28)
  const pz12 = PUZZLES[11];
  const pz12Ult = buildTapAction({
    id: 'pz12_p1',
    skillId: 'ult_gravity_collapse',
    target: {
      x: pz12.enemyStart.x,
      y: (pz12.enemyStart.y + pz12.playerStart.y) / 2,
    },
    startTime: 0,
  })!;
  const res12 = simulateTurn({
    turn: 1,
    playerStart: pz12.playerStart,
    enemyStart: pz12.enemyStart,
    playerActions: [pz12Ult],
    enemyActions: pz12.enemyActions,
  });
  assert.ok(res12.finalEnemy.hp <= 0 && res12.finalPlayer.hp > 0);
});

test('weekly puzzles are deterministic per seed and rotate with the seed', () => {
  // ISO week seed: 2026-12-03 (Thu) belongs to week 49 of 2026
  assert.equal(getWeeklySeed(new Date(2026, 11, 3)), 202649);
  // Sunday of the same ISO week shares the seed; the next Monday does not
  assert.equal(getWeeklySeed(new Date(2026, 11, 6)), 202649);
  assert.equal(getWeeklySeed(new Date(2026, 11, 7)), 202650);

  const a = generateWeeklyPuzzles(202649);
  const b = generateWeeklyPuzzles(202649);
  assert.equal(a.length, WEEKLY_PUZZLE_COUNT);
  assert.deepEqual(
    a.map((p) => p.id),
    b.map((p) => p.id)
  );
  // Weekly entries are rebranded clones of registered puzzles, all distinct
  assert.ok(a.every((p) => p.id.startsWith('weekly_202649_')));
  assert.equal(new Set(a.map((p) => p.id)).size, a.length);
  assert.ok(
    a.every((p) =>
      PUZZLES.some((base) => p.id === `weekly_202649_${base.id}`)
    )
  );
  // A different week yields a different selection and/or order
  const c = generateWeeklyPuzzles(202650);
  assert.notDeepEqual(
    c.map((p) => p.id),
    a.map((p) => p.id)
  );
  // Returned puzzles are deep copies: mutating one must not corrupt PUZZLES
  a[0].enemyStart.hp = -999;
  assert.ok(PUZZLES.every((p) => p.enemyStart.hp > 0));
});

test('progression: puzzle clears unlock ULTs and opponent modes, gauntlet unlocks skins', async () => {
  const {
    DEFAULT_PROGRESS,
    isOpponentModeUnlocked,
    isSkinUnlocked,
    isUltUnlocked,
    loadProgress,
    recordGauntletStageClear,
    recordPuzzleClear,
    saveProgress,
    selectSkin,
  } = await import('./progression');

  // Initial state: only the default ULT / skin / opponent modes are open.
  assert.equal(isUltUnlocked(DEFAULT_PROGRESS, 'ult_cross_slash'), true);
  assert.equal(isUltUnlocked(DEFAULT_PROGRESS, 'ult_arc_nova'), false);
  assert.equal(isOpponentModeUnlocked(DEFAULT_PROGRESS, 'tactical'), true);
  assert.equal(isOpponentModeUnlocked(DEFAULT_PROGRESS, 'counter_shield'), false);
  assert.equal(isSkinUnlocked(DEFAULT_PROGRESS, 'azure'), true);
  assert.equal(isSkinUnlocked(DEFAULT_PROGRESS, 'gold_champion'), false);

  // Clearing puzzle 1 unlocks its ULT and opponent mode, idempotently.
  const afterP1 = recordPuzzleClear(DEFAULT_PROGRESS, 'puzzle_wait_feint');
  assert.equal(isUltUnlocked(afterP1, 'ult_arc_nova'), true);
  assert.equal(isOpponentModeUnlocked(afterP1, 'counter_shield'), true);
  assert.equal(recordPuzzleClear(afterP1, 'puzzle_wait_feint'), afterP1);

  // The void skin needs every puzzle, not just the ULT-unlocking first three.
  let firstThree = afterP1;
  firstThree = recordPuzzleClear(firstThree, 'puzzle_dodge_trap');
  firstThree = recordPuzzleClear(firstThree, 'puzzle_ult_break');
  assert.equal(isSkinUnlocked(firstThree, 'void_phantom'), false);

  // Clearing every puzzle unlocks the void skin; locked skins cannot be selected.
  const all = PUZZLES.reduce((acc, p) => recordPuzzleClear(acc, p.id), firstThree);
  assert.equal(isSkinUnlocked(all, 'void_phantom'), true);
  assert.equal(selectSkin(all, 'gold_champion'), all);
  assert.equal(selectSkin(all, 'void_phantom').selectedSkinId, 'void_phantom');

  // Gauntlet: reaching stage 2 is not a clear; clearing the final stage is.
  const mid = recordGauntletStageClear(DEFAULT_PROGRESS, 2, 3);
  assert.equal(mid.gauntletCleared, false);
  assert.equal(mid.gauntletBestStage, 2);
  const cleared = recordGauntletStageClear(mid, 3, 3);
  assert.equal(cleared.gauntletCleared, true);
  assert.equal(isSkinUnlocked(cleared, 'gold_champion'), true);

  // localStorage round-trip through an in-memory storage stub.
  const store = new Map<string, string>();
  const stub = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  };
  saveProgress(cleared, stub);
  assert.deepEqual(loadProgress(stub), cleared);
  store.set('trajectory-strike:progress:v1', '{broken json');
  assert.deepEqual(loadProgress(stub), DEFAULT_PROGRESS);
});
