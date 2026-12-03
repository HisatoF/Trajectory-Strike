import { ActorSide, CombatEvent, SkillId } from './types';

/**
 * 対戦の振り返り用ハイライト。
 * ターンごとの CombatEvent ログ（ResolvedTurnRecord.result.events）から
 * 「最大ダメージ」と「パリィ成功」を集計する純粋関数群。
 * turnIndex はリプレイ履歴（matchReplayHistory）の添字で、
 * GameOverModal からそのターンへ頭出し再生するために使う。
 */
export interface HighlightEntry {
  /** リプレイ履歴上の位置（0始まり）。頭出し再生の指定に使う */
  turnIndex: number;
  /** 表示用のターン番号 */
  turn: number;
  eventId: string;
  label: string;
  source?: ActorSide;
  target?: ActorSide;
}

export interface MaxDamageHighlight extends HighlightEntry {
  damage: number;
}

export interface MatchHighlights {
  /** 全ターン通算で最大の単発ダメージ（無ければ null） */
  maxDamage: MaxDamageHighlight | null;
  /** パリィ成功イベント（発生順） */
  parries: HighlightEntry[];
  parryCount: number;
}

type TurnEventLog = {
  turn: number;
  result: { events: CombatEvent[] };
};

export function computeMatchHighlights(history: TurnEventLog[]): MatchHighlights {
  let maxDamage: MaxDamageHighlight | null = null;
  const parries: HighlightEntry[] = [];

  history.forEach((rec, turnIndex) => {
    for (const ev of rec.result.events) {
      if (ev.damage > 0 && (maxDamage === null || ev.damage > maxDamage.damage)) {
        maxDamage = {
          turnIndex,
          turn: rec.turn,
          eventId: ev.id,
          label: ev.label,
          source: ev.source,
          target: ev.target,
          damage: ev.damage,
        };
      }
      if (ev.kind === 'parry') {
        parries.push({
          turnIndex,
          turn: rec.turn,
          eventId: ev.id,
          label: ev.label,
          source: ev.source,
          target: ev.target,
        });
      }
    }
  });

  return { maxDamage, parries, parryCount: parries.length };
}

/** 振り返り（全ターン一覧）の1行 */
export interface TurnLogEntry {
  turnIndex: number;
  turn: number;
  playerSkills: SkillId[];
  enemySkills: SkillId[];
  playerHpStart: number;
  playerHpEnd: number;
  enemyHpStart: number;
  enemyHpEnd: number;
  /** このターンに相手へ与えたダメージ（HP差分） */
  damageToEnemy: number;
  /** このターンに自分が受けたダメージ（HP差分） */
  damageToPlayer: number;
  parry: boolean;
  /** 対戦通算の最大単発ダメージが出たターンか */
  hasMaxDamage: boolean;
}

type TurnRecordLike = {
  turn: number;
  result: {
    events: CombatEvent[];
    frames: { player: { hp: number }; enemy: { hp: number } }[];
    finalPlayer: { hp: number };
    finalEnemy: { hp: number };
  };
  playerActions: { skillId: SkillId }[];
  enemyActions: { skillId: SkillId }[];
};

/** 対戦の全ターンを、両者の手・HPの増減・見どころつきで一覧にする */
export function computeTurnLog(history: TurnRecordLike[]): TurnLogEntry[] {
  const { maxDamage } = computeMatchHighlights(history);
  return history.map((rec, turnIndex) => {
    const first = rec.result.frames[0];
    const playerHpStart = Math.round(first?.player.hp ?? rec.result.finalPlayer.hp);
    const enemyHpStart = Math.round(first?.enemy.hp ?? rec.result.finalEnemy.hp);
    const playerHpEnd = Math.round(rec.result.finalPlayer.hp);
    const enemyHpEnd = Math.round(rec.result.finalEnemy.hp);
    return {
      turnIndex,
      turn: rec.turn,
      playerSkills: rec.playerActions.map((a) => a.skillId),
      enemySkills: rec.enemyActions.map((a) => a.skillId),
      playerHpStart,
      playerHpEnd,
      enemyHpStart,
      enemyHpEnd,
      damageToEnemy: Math.max(0, enemyHpStart - enemyHpEnd),
      damageToPlayer: Math.max(0, playerHpStart - playerHpEnd),
      parry: rec.result.events.some((ev) => ev.kind === 'parry'),
      hasMaxDamage: maxDamage !== null && maxDamage.turnIndex === turnIndex,
    };
  });
}
