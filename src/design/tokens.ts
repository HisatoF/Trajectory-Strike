/**
 * 軌跡デュエル デザイントークン（Canvas / SVG 用）
 *
 * CSS 側の @theme（src/index.css）と同じ値を持つ。Canvas の描画やインライン SVG など
 * Tailwind のクラスが届かない場所ではこちらを参照する。値を変えるときは両方を更新すること。
 * 世界観と使い分けのルールは docs/DESIGN_SYSTEM.md を参照。
 */
export const PALETTE = {
  /** 盤 — 宵の戦術盤（明るめの藍） */
  board: {
    950: '#161C52',
    900: '#1D2566',
    850: '#26307A',
    800: '#2F3B90',
    700: '#4050AD',
    600: '#5A69C8',
    /** アリーナ中心の明るい面 */
    fieldCenter: '#3445A6',
    /** アリーナ外縁 */
    fieldEdge: '#222C78',
  },
  /** 蒼軌 — 自分・決定 */
  p1: { base: '#38BDF8', soft: '#7DD3FC', deep: '#0369A1', light: '#BAE6FD' },
  /** 紅軌 — 相手・脅威 */
  p2: { base: '#FB7185', soft: '#FDA4AF', strong: '#F43F5E', deep: '#9F1239', light: '#FECDD3' },
  /** 刻 — 時間・待機・リプレイ・注意 */
  chrono: { base: '#FBBF24', soft: '#FDE68A' },
  /** 虚 — 奥義 ULT */
  ult: { base: '#C084FC', bright: '#E879F9', soft: '#E9D5FF', deep: '#3B0764' },
  /** 墨 — INK */
  ink: '#22D3EE',
  /** 成 — 達成・解放 */
  clear: { base: '#34D399', soft: '#6EE7B7' },
  /** 危 — ダメージ・圏外 */
  danger: '#F87171',
  /** 文字 */
  text: { strong: '#F8FAFC', body: '#CBD5E1', muted: '#94A3B8', faint: '#64748B' },
} as const;

/** モーション（ms）。CSS の --duration-* と揃える */
export const MOTION = {
  instant: 100,
  fast: 150,
  base: 240,
  slow: 500,
} as const;

/** ユーザーが OS で動きの軽減を選んでいるか（Canvas 演出の抑制に使う） */
let reducedMotionQuery: MediaQueryList | null | undefined;

export function prefersReducedMotion(): boolean {
  if (reducedMotionQuery === undefined) {
    reducedMotionQuery =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
  }
  // MediaQueryList.matches は設定変更に追従するので、毎フレーム呼んでも安い
  return reducedMotionQuery?.matches ?? false;
}
