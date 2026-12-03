import test from 'node:test';
import assert from 'node:assert/strict';
import { computeMatchHighlights, computeTurnLog } from './highlights';
import { CombatEvent } from './types';

function ev(partial: Partial<CombatEvent> & { id: string }): CombatEvent {
  return {
    time: 0,
    kind: 'hit',
    x: 0,
    y: 0,
    damage: 0,
    label: '',
    ...partial,
  };
}

test('computeMatchHighlights picks the largest single damage across turns', () => {
  const highlights = computeMatchHighlights([
    {
      turn: 1,
      result: {
        events: [
          ev({ id: 'a', damage: 12, label: '斬撃' }),
          ev({ id: 'b', damage: 30, label: 'メテオ', source: 'player' }),
        ],
      },
    },
    {
      turn: 2,
      result: { events: [ev({ id: 'c', damage: 25, label: '斬撃' })] },
    },
  ]);

  assert.ok(highlights.maxDamage);
  assert.equal(highlights.maxDamage.damage, 30);
  assert.equal(highlights.maxDamage.turn, 1);
  assert.equal(highlights.maxDamage.turnIndex, 0);
  assert.equal(highlights.maxDamage.label, 'メテオ');
});

test('computeMatchHighlights collects parry successes in order with turn index', () => {
  const highlights = computeMatchHighlights([
    { turn: 1, result: { events: [ev({ id: 'a', kind: 'parry', label: 'パリィ' })] } },
    {
      turn: 3,
      result: {
        events: [
          ev({ id: 'b', kind: 'hit', damage: 5 }),
          ev({ id: 'c', kind: 'parry', label: 'パリィ', source: 'enemy' }),
        ],
      },
    },
  ]);

  assert.equal(highlights.parryCount, 2);
  assert.deepEqual(
    highlights.parries.map((p) => [p.turn, p.turnIndex]),
    [
      [1, 0],
      [3, 1],
    ]
  );
});

test('computeMatchHighlights returns empty highlights for no events', () => {
  const highlights = computeMatchHighlights([
    { turn: 1, result: { events: [] } },
  ]);
  assert.equal(highlights.maxDamage, null);
  assert.equal(highlights.parryCount, 0);
  assert.deepEqual(highlights.parries, []);
});

test('computeTurnLog lists every turn with both sides\' moves and HP changes', () => {
  const unit = (hp: number) => ({ hp });
  const log = computeTurnLog([
    {
      turn: 1,
      result: {
        events: [ev({ id: 'a', damage: 12, source: 'player', target: 'enemy' })],
        frames: [{ player: unit(100), enemy: unit(100) }],
        finalPlayer: unit(92),
        finalEnemy: unit(88),
      },
      playerActions: [{ skillId: 'dash_slash' }, { skillId: 'meteor_trap' }],
      enemyActions: [{ skillId: 'parry_stance' }],
    },
    {
      turn: 2,
      result: {
        events: [ev({ id: 'b', kind: 'parry', damage: 0 })],
        frames: [{ player: unit(92), enemy: unit(88) }],
        finalPlayer: unit(92),
        finalEnemy: unit(88),
      },
      playerActions: [],
      enemyActions: [{ skillId: 'dash_slash' }],
    },
  ]);
  assert.equal(log.length, 2);
  assert.deepEqual(log[0].playerSkills, ['dash_slash', 'meteor_trap']);
  assert.equal(log[0].damageToEnemy, 12);
  assert.equal(log[0].damageToPlayer, 8);
  assert.equal(log[0].hasMaxDamage, true);
  assert.equal(log[1].parry, true);
  assert.equal(log[1].damageToEnemy, 0);
  assert.equal(log[1].hasMaxDamage, false);
});
