import { ActorSide, CombatEvent } from './types';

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
