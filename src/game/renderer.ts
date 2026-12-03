import { PALETTE, prefersReducedMotion } from '../design/tokens';
import {
  ARENA_BASE_RADIUS,
  ARENA_CENTER,
  ARENA_SIZE,
  SHIELD_DEPLOY_RADIUS,
  SKILLS,
  UNIT_RADIUS,
  getSafeArenaRadius,
} from './skills';
import {
  buildTwinPhantomMirrorPoints,
  predictAnchorAtTime,
} from './math';
import {
  ActiveChronoField,
  ActiveDecoy,
  ActiveGravityWell,
  ActivePhantomSlasher,
  ActiveProjectile,
  ActiveRift,
  ActiveShield,
  ActiveTrap,
  CombatEvent,
  PlottedAction,
  SimulationFrame,
  SkillId,
  UltSkillId,
  UnitState,
  Vec2,
} from './types';
import { SkinDef } from './progression';

/**
 * 盤上の文字サイズ倍率。盤はARENA_SIZE基準で縮小描画されるため、
 * スマホのように盤が小さいと文字が6px台まで潰れる。App側が盤の表示サイズに
 * 応じてこの倍率を上げ、画面上の文字が読める大きさを保つ。
 */
let canvasTextScale = 1;
export function setCanvasTextScale(scale: number): void {
  canvasTextScale = Math.max(1, Math.min(1.8, scale));
}
function scaledFont(font: string): string {
  if (canvasTextScale === 1) return font;
  return font.replace(/(\d+(?:\.\d+)?)px/, (_, px) =>
    `${Math.round(parseFloat(px) * canvasTextScale * 10) / 10}px`
  );
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface Shockwave {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  isCross?: boolean;
}

interface FloatingLabel {
  active: boolean;
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

const MAX_PARTICLES = 180;
const MAX_SHOCKWAVES = 24;
const MAX_LABELS = 24;

export class ArenaVfxPool {
  private particles: Particle[] = Array.from({ length: MAX_PARTICLES }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    maxLife: 0.4,
    size: 2,
    color: '#fff',
  }));
  private particleIdx = 0;

  private shockwaves: Shockwave[] = Array.from({ length: MAX_SHOCKWAVES }, () => ({
    active: false,
    x: 0,
    y: 0,
    radius: 0,
    maxRadius: 40,
    life: 0,
    maxLife: 0.35,
    color: '#fff',
  }));
  private shockwaveIdx = 0;

  private labels: FloatingLabel[] = Array.from({ length: MAX_LABELS }, () => ({
    active: false,
    x: 0,
    y: 0,
    text: '',
    color: '#fff',
    life: 0,
    maxLife: 0.85,
  }));
  private labelIdx = 0;

  public trauma = 0;
  public hitstopTimer = 0;
  public koFlashAlpha = 0;
  public koFlashColor = '#F8FAFC';

  public reset() {
    for (const p of this.particles) p.active = false;
    for (const s of this.shockwaves) s.active = false;
    for (const l of this.labels) l.active = false;
    this.trauma = 0;
    this.hitstopTimer = 0;
    this.koFlashAlpha = 0;
  }

  public hasActive(): boolean {
    if (this.trauma > 0.01 || this.hitstopTimer > 0 || this.koFlashAlpha > 0.01) {
      return true;
    }
    for (const p of this.particles) if (p.active) return true;
    for (const s of this.shockwaves) if (s.active) return true;
    for (const l of this.labels) if (l.active) return true;
    return false;
  }

  public spawnBurst(x: number, y: number, color: string, count: number, speed = 170) {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleIdx];
      this.particleIdx = (this.particleIdx + 1) % MAX_PARTICLES;
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const spd = speed * (0.45 + Math.random() * 0.8);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd;
      p.life = 0;
      p.maxLife = 0.25 + Math.random() * 0.25;
      p.size = 2 + Math.random() * 2.5;
      p.color = color;
    }
  }

  public spawnShockwave(
    x: number,
    y: number,
    maxRadius: number,
    color: string,
    isCross = false
  ) {
    const s = this.shockwaves[this.shockwaveIdx];
    this.shockwaveIdx = (this.shockwaveIdx + 1) % MAX_SHOCKWAVES;
    s.active = true;
    s.x = x;
    s.y = y;
    s.radius = 6;
    s.maxRadius = maxRadius;
    s.life = 0;
    s.maxLife = 0.36;
    s.color = color;
    s.isCross = isCross;
  }

  public spawnLabel(x: number, y: number, text: string, color: string) {
    const l = this.labels[this.labelIdx];
    this.labelIdx = (this.labelIdx + 1) % MAX_LABELS;
    l.active = true;
    l.x = x;
    l.y = y - 14;
    l.text = text;
    l.color = color;
    l.life = 0;
    l.maxLife = 0.85;
  }

  public triggerCombatEvents(events: CombatEvent[]) {
    for (const ev of events) {
      if (ev.kind === 'hit') {
        this.spawnBurst(ev.x, ev.y, '#FB7185', 18, 210);
        this.spawnShockwave(ev.x, ev.y, 44, '#FB7185');
        this.spawnLabel(ev.x, ev.y, ev.label, '#FCA5A5');
        this.trauma = Math.min(1, this.trauma + 0.48);
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.045);
      } else if (ev.kind === 'clash') {
        this.spawnBurst(ev.x, ev.y, '#FBBF24', 24, 240);
        this.spawnShockwave(ev.x, ev.y, 58, '#FBBF24');
        this.spawnLabel(ev.x, ev.y, ev.label, '#FDE68A');
        this.trauma = Math.min(1, this.trauma + 0.55);
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.06);
      } else if (ev.kind === 'parry') {
        this.spawnBurst(ev.x, ev.y, '#FBBF24', 26, 260);
        this.spawnShockwave(ev.x, ev.y, 68, '#FBBF24');
        this.spawnLabel(ev.x, ev.y, ev.label, '#FCD34D');
        this.trauma = Math.min(1, this.trauma + 0.65);
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.07);
      } else if (ev.kind === 'shield_block') {
        this.spawnBurst(ev.x, ev.y, '#34D399', 14, 160);
        this.spawnShockwave(ev.x, ev.y, 40, '#34D399');
        this.spawnLabel(ev.x, ev.y, ev.label, '#6EE7B7');
        this.trauma = Math.min(1, this.trauma + 0.25);
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.03);
      } else if (ev.kind === 'shield_break') {
        this.spawnBurst(ev.x, ev.y, '#C084FC', 22, 230);
        this.spawnShockwave(ev.x, ev.y, 58, '#C084FC');
        this.spawnLabel(ev.x, ev.y, ev.label, '#E9D5FF');
        this.trauma = Math.min(1, this.trauma + 0.45);
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.05);
      } else if (ev.kind === 'dodge') {
        this.spawnBurst(ev.x, ev.y, '#2DD4BF', 10, 120);
        this.spawnLabel(ev.x, ev.y, ev.label, '#5EEAD4');
      } else if (ev.kind === 'trap_explode') {
        this.spawnBurst(ev.x, ev.y, '#F59E0B', 28, 250);
        this.spawnShockwave(ev.x, ev.y, 68, '#F59E0B');
        this.trauma = Math.min(1, this.trauma + 0.5);
      } else if (ev.kind === 'ult_explode') {
        this.spawnBurst(ev.x, ev.y, '#E879F9', 36, 300);
        this.spawnShockwave(ev.x, ev.y, 102, '#E879F9');
        this.spawnLabel(ev.x, ev.y, ev.label, '#F5D0FE');
        this.trauma = Math.min(1, this.trauma + 0.72);
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.065);
      } else if (ev.kind === 'ring_burn') {
        this.spawnBurst(ev.x, ev.y, '#EF4444', 14, 150);
        this.spawnLabel(ev.x, ev.y, ev.label, '#FCA5A5');
      } else if (ev.kind === 'gravity_pull') {
        this.spawnBurst(ev.x, ev.y, '#818CF8', 18, 175);
        this.spawnShockwave(ev.x, ev.y, 54, '#A5B4FC');
        this.spawnLabel(ev.x, ev.y, ev.label, '#C7D2FE');
        this.trauma = Math.min(1, this.trauma + 0.28);
      } else if (ev.kind === 'shockwave_burst') {
        this.spawnBurst(ev.x, ev.y, '#FB923C', 22, 240);
        this.spawnShockwave(ev.x, ev.y, SKILLS.shockwave.radius, '#FB923C');
        this.spawnLabel(ev.x, ev.y, ev.label, '#FED7AA');
        this.trauma = Math.min(1, this.trauma + 0.35);
      } else if (ev.kind === 'cross_slash_burst') {
        this.spawnBurst(ev.x, ev.y, '#A3E635', 22, 230);
        this.spawnShockwave(ev.x, ev.y, SKILLS.dash_cross.radius, '#A3E635', true);
        this.spawnLabel(ev.x, ev.y, ev.label, '#D9F99D');
        this.trauma = Math.min(1, this.trauma + 0.34);
      } else if (ev.kind === 'decoy_trigger') {
        this.spawnBurst(ev.x, ev.y, '#CBD5E1', 20, 180);
        this.spawnShockwave(ev.x, ev.y, 48, '#E2E8F0');
        this.spawnLabel(ev.x, ev.y, ev.label, '#F1F5F9');
        this.trauma = Math.min(1, this.trauma + 0.3);
      } else if (ev.kind === 'chrono_deploy') {
        this.spawnBurst(ev.x, ev.y, '#22D3EE', 14, 150);
        this.spawnShockwave(ev.x, ev.y, SKILLS.chrono_field.radius, '#22D3EE');
        this.spawnLabel(ev.x, ev.y, ev.label, '#67E8F9');
      } else if (ev.kind === 'hook_pull') {
        this.spawnBurst(ev.x, ev.y, '#FDBA74', 18, 195);
        this.spawnShockwave(ev.x, ev.y, 44, '#FDBA74');
        this.spawnLabel(ev.x, ev.y, ev.label, '#FED7AA');
        this.trauma = Math.min(1, this.trauma + 0.35);
      }
    }
  }

  public triggerKoFinisher(x: number, y: number, label: string, accentColor: string) {
    this.spawnBurst(x, y, accentColor, 34, 300);
    this.spawnBurst(x, y, '#FDE68A', 22, 240);
    this.spawnShockwave(x, y, 74, '#FFFFFF');
    this.spawnShockwave(x, y, 128, accentColor);
    this.spawnShockwave(x, y, 175, '#FBBF24');
    this.spawnLabel(x, y - 6, label, '#FDE68A');
    this.koFlashAlpha = 0.42;
    this.koFlashColor = accentColor;
    this.trauma = Math.min(1, this.trauma + 0.82);
  }

  public update(dt: number) {
    this.trauma = Math.max(0, this.trauma - dt * 2.2);
    this.koFlashAlpha = Math.max(0, this.koFlashAlpha - dt * 1.4);
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
    }
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
    }
    for (const s of this.shockwaves) {
      if (!s.active) continue;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        continue;
      }
      const prog = s.life / s.maxLife;
      s.radius = 8 + (s.maxRadius - 8) * (1 - Math.pow(1 - prog, 2));
    }
    for (const l of this.labels) {
      if (!l.active) continue;
      l.life += dt;
      if (l.life >= l.maxLife) {
        l.active = false;
        continue;
      }
      l.y -= 26 * dt;
    }
  }

  public draw(ctx: CanvasRenderingContext2D) {
    if (this.koFlashAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = this.koFlashAlpha * 0.4;
      ctx.fillStyle = this.koFlashColor;
      ctx.fillRect(0, 0, ARENA_SIZE, ARENA_SIZE);
      ctx.restore();
    }

    for (const s of this.shockwaves) {
      if (!s.active) continue;
      const alpha = Math.max(0, 1 - s.life / s.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 3 * alpha + 1;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.stroke();
      if (s.isCross) {
        const d = s.radius * 0.78;
        ctx.lineWidth = 4 * alpha + 1;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s.x - d, s.y - d);
        ctx.lineTo(s.x + d, s.y + d);
        ctx.moveTo(s.x + d, s.y - d);
        ctx.lineTo(s.x - d, s.y + d);
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const p of this.particles) {
      if (!p.active) continue;
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * alpha + 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const l of this.labels) {
      if (!l.active) continue;
      const alpha = Math.max(0, 1 - Math.pow(l.life / l.maxLife, 1.8));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = scaledFont('700 14px "Outfit", "Noto Sans JP", sans-serif');
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = PALETTE.board[950];
      ctx.strokeText(l.text, l.x, l.y);
      ctx.fillStyle = l.color;
      ctx.fillText(l.text, l.x, l.y);
      ctx.restore();
    }
  }
}

function drawArrowHead(
  ctx: CanvasRenderingContext2D,
  from: Vec2,
  to: Vec2,
  size: number,
  color: string
) {
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  ctx.save();
  ctx.translate(to.x, to.y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-size, -size * 0.55);
  ctx.lineTo(-size * 0.72, 0);
  ctx.lineTo(-size, size * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

let cachedArenaCanvas: HTMLCanvasElement | null = null;
let cachedArenaTurn = -1;

function drawArenaSurface(ctx: CanvasRenderingContext2D, turn: number) {
  if (typeof document !== 'undefined') {
    if (!cachedArenaCanvas) {
      cachedArenaCanvas = document.createElement('canvas');
      cachedArenaCanvas.width = ARENA_SIZE;
      cachedArenaCanvas.height = ARENA_SIZE;
    }
    if (cachedArenaTurn !== 0) {
      const bgCtx = cachedArenaCanvas.getContext('2d');
      if (bgCtx) {
        paintArenaSurface(bgCtx);
        cachedArenaTurn = 0;
      }
    }
    clearWholeCanvas(ctx);
    ctx.drawImage(cachedArenaCanvas, 0, 0);
  } else {
    clearWholeCanvas(ctx);
    paintArenaSurface(ctx);
  }
  drawSafeZone(ctx, getSafeArenaRadius(turn));
}

/** 盤の外（四隅）は透明にして、ページ背景の光をそのまま見せる */
function clearWholeCanvas(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
}

function paintArenaSurface(ctx: CanvasRenderingContext2D) {
  ctx.clearRect(0, 0, ARENA_SIZE, ARENA_SIZE);

  // Outer floor disc
  const grad = ctx.createRadialGradient(
    ARENA_CENTER.x,
    ARENA_CENTER.y,
    30,
    ARENA_CENTER.x,
    ARENA_CENTER.y,
    ARENA_BASE_RADIUS
  );
  grad.addColorStop(0, PALETTE.board.fieldCenter);
  grad.addColorStop(1, PALETTE.board.fieldEdge);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(
    ARENA_CENTER.x,
    ARENA_CENTER.y,
    ARENA_BASE_RADIUS,
    0,
    Math.PI * 2
  );
  ctx.fill();

  // Tactical concentric range rings & crosshair hairlines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  ctx.lineWidth = 1;
  for (const r of [80, 160, 230]) {
    ctx.beginPath();
    ctx.arc(ARENA_CENTER.x, ARENA_CENTER.y, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.moveTo(ARENA_CENTER.x - ARENA_BASE_RADIUS, ARENA_CENTER.y);
  ctx.lineTo(ARENA_CENTER.x + ARENA_BASE_RADIUS, ARENA_CENTER.y);
  ctx.moveTo(ARENA_CENTER.x, ARENA_CENTER.y - ARENA_BASE_RADIUS);
  ctx.lineTo(ARENA_CENTER.x, ARENA_CENTER.y + ARENA_BASE_RADIUS);
  ctx.stroke();

  // Base outer boundary
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(
    ARENA_CENTER.x,
    ARENA_CENTER.y,
    ARENA_BASE_RADIUS,
    0,
    Math.PI * 2
  );
  ctx.stroke();
}

/**
 * 外周の縮小（4ターン目以降）。ターンが進んで安全圏の半径が小さくなったら、
 * 一瞬で切り替えず約1秒かけて縮めて見せる。広がる方向（新しい対戦・リプレイの巻き戻し）は即座に合わせる。
 */
const SHRINK_ANIM_MS = 1100;
let shownSafeR = ARENA_BASE_RADIUS;
let shrinkFrom = ARENA_BASE_RADIUS;
let shrinkTo = ARENA_BASE_RADIUS;
let shrinkStartedAt = 0;

function now(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

/** 外周の縮小アニメーション中か（プロット中も再描画を続けるために App が参照する） */
export function isArenaShrinkAnimating(): boolean {
  return shownSafeR !== shrinkTo || now() - shrinkStartedAt < SHRINK_ANIM_MS;
}

function updateShownSafeRadius(targetR: number): number {
  const t = now();
  if (targetR !== shrinkTo) {
    if (targetR > shownSafeR || prefersReducedMotion()) {
      shownSafeR = targetR;
      shrinkFrom = targetR;
      shrinkTo = targetR;
      shrinkStartedAt = 0;
      return shownSafeR;
    }
    shrinkFrom = shownSafeR;
    shrinkTo = targetR;
    shrinkStartedAt = t;
  }
  const p = Math.min(1, (t - shrinkStartedAt) / SHRINK_ANIM_MS);
  const eased = 1 - Math.pow(1 - p, 3);
  shownSafeR = p >= 1 ? shrinkTo : shrinkFrom + (shrinkTo - shrinkFrom) * eased;
  return shownSafeR;
}

function drawSafeZone(ctx: CanvasRenderingContext2D, targetR: number) {
  const safeR = updateShownSafeRadius(targetR);
  if (safeR >= ARENA_BASE_RADIUS - 0.01) return;
  const animP = Math.min(1, (now() - shrinkStartedAt) / SHRINK_ANIM_MS);
  const animating = animP < 1 && shrinkStartedAt > 0;
  // 縮み始めは赤を濃く、境界線を太くして「狭まった」ことを知らせる
  const pulse = animating ? 1 - animP : 0;

  ctx.save();
  ctx.beginPath();
  ctx.arc(ARENA_CENTER.x, ARENA_CENTER.y, ARENA_BASE_RADIUS, 0, Math.PI * 2);
  ctx.arc(ARENA_CENTER.x, ARENA_CENTER.y, safeR, 0, Math.PI * 2, true);
  ctx.fillStyle = `rgba(239, 68, 68, ${0.12 + pulse * 0.22})`;
  ctx.fill();

  if (animating) {
    // 縮む前の境界を薄く残して、どれだけ狭まったかを見せる
    ctx.strokeStyle = `rgba(248, 113, 113, ${0.5 * pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ARENA_CENTER.x, ARENA_CENTER.y, shrinkFrom, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = `rgba(248, 113, 113, ${0.72 + pulse * 0.28})`;
  ctx.lineWidth = 2 + pulse * 4;
  ctx.setLineDash([7, 6]);
  ctx.lineDashOffset = animating ? -animP * 40 : 0;
  ctx.beginPath();
  ctx.arc(ARENA_CENTER.x, ARENA_CENTER.y, safeR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawUnit(
  ctx: CanvasRenderingContext2D,
  unit: UnitState,
  t: number,
  labelText: string,
  ultReady = false,
  playerSkin?: SkinDef
) {
  const isPlayer = unit.side === 'player';
  const baseColor = isPlayer ? (playerSkin?.color ?? PALETTE.p1.base) : PALETTE.p2.base;
  const darkColor = isPlayer ? (playerSkin?.darkColor ?? PALETTE.p1.deep) : PALETTE.p2.deep;
  const isFlashing = t < unit.hitFlashUntil;
  const isInvuln = t < unit.invulnUntil;
  const isParrying = t < unit.parryingUntil;
  const isRecovering = !isParrying && t < unit.recoveringUntil;
  const isStunned = t < unit.stunnedUntil;

  ctx.save();
  ctx.translate(unit.x, unit.y);

  // Empowered (+8 DMG after Dodge) outer teal-gold glow ring
  if (unit.empowered) {
    ctx.save();
    ctx.strokeStyle = '#2DD4BF';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, UNIT_RADIUS + 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 100% ULT Ready pulsing purple aura
  if (ultReady) {
    ctx.save();
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.72)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, UNIT_RADIUS + 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Invulnerable dodge aura
  if (isInvuln) {
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = '#2DD4BF';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, UNIT_RADIUS + 7, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Parry golden diamond stance
  if (isParrying) {
    ctx.save();
    ctx.rotate(t * 2.5);
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 2.5;
    ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
    const r = UNIT_RADIUS + 9;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Post-parry recovery gap indicator (vulnerable 0.3s window)
  if (isRecovering) {
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.72)';
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, UNIT_RADIUS + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Slowed (Chrono Field) cyan time ring indicator
  if (unit.slowed) {
    ctx.save();
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(0, 0, UNIT_RADIUS + 11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Stunned indicator
  if (isStunned) {
    ctx.strokeStyle = '#F87171';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, UNIT_RADIUS + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Main unit disc with directional notch
  ctx.rotate(unit.angle);
  ctx.fillStyle = isFlashing ? '#FFFFFF' : darkColor;
  ctx.strokeStyle = isFlashing ? '#FFFFFF' : baseColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, UNIT_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Directional spearhead inside unit
  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.moveTo(UNIT_RADIUS - 2, 0);
  ctx.lineTo(-5, -7);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-5, 7);
  ctx.closePath();
  ctx.fill();

  ctx.restore();

  // Subtle role tag above unit
  ctx.save();
  ctx.font = scaledFont('700 10px "JetBrains Mono", monospace');
  ctx.textAlign = 'center';
  ctx.fillStyle = isPlayer ? PALETTE.p1.light : PALETTE.p2.light;
  ctx.fillText(labelText, unit.x, unit.y - UNIT_RADIUS - 8);
  ctx.restore();
}

function drawPlottedAction(
  ctx: CanvasRenderingContext2D,
  action: PlottedAction,
  index: number,
  side: 'player' | 'enemy',
  isReconGhost = false,
  previewTime: number | null = null
) {
  const skill = SKILLS[action.skillId];
  const color = isReconGhost
    ? side === 'enemy'
      ? 'rgba(251, 113, 133, 0.28)'
      : 'rgba(56, 189, 248, 0.28)'
    : side === 'player'
      ? skill.accentColor
      : skill.isUlt
        ? skill.accentColor
        : '#FB7185';

  ctx.save();
  if (isReconGhost) {
    ctx.setLineDash([5, 6]);
  }

  if (action.type === 'tap' && action.points.length > 0) {
    const pt = action.points[0];
    if (action.skillId === 'meteor_trap' || action.skillId === 'ult_arc_nova') {
      const isUlt = action.skillId === 'ult_arc_nova';
      const detonateT = action.startTime + skill.activeDuration;
      const previewHit =
        !isReconGhost && previewTime !== null && previewTime >= detonateT;
      ctx.strokeStyle = color;
      ctx.lineWidth = previewHit ? 3.5 : isUlt ? 2.5 : 2;
      ctx.setLineDash(previewHit ? [] : [5, 4]);
      ctx.fillStyle = isReconGhost
        ? 'rgba(251, 113, 133, 0.06)'
        : previewHit
          ? 'rgba(251, 191, 36, 0.28)'
          : isUlt
            ? 'rgba(244, 114, 182, 0.14)'
            : 'rgba(245, 158, 11, 0.12)';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, skill.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      if (!isReconGhost) {
        ctx.font = scaledFont('700 10px "JetBrains Mono", monospace');
        ctx.textAlign = 'center';
        ctx.fillStyle = isUlt ? '#FBCFE8' : '#FDE68A';
        ctx.fillText(`爆${detonateT.toFixed(1)}s`, pt.x, pt.y + 14);
      }
    } else if (action.skillId === 'parry_stance') {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, UNIT_RADIUS + 11, 0, Math.PI * 2);
      ctx.stroke();
      if (!isReconGhost) {
        ctx.font = scaledFont('700 9px "JetBrains Mono", monospace');
        ctx.textAlign = 'center';
        ctx.fillStyle = '#FDE68A';
        ctx.fillText(
          `${action.startTime.toFixed(1)}-${(action.startTime + skill.activeDuration).toFixed(1)}s`,
          pt.x,
          pt.y + UNIT_RADIUS + 22
        );
      }
    } else if (action.skillId === 'gravity_well' || action.skillId === 'ult_gravity_collapse') {
      const isUlt = action.skillId === 'ult_gravity_collapse';
      const endT = Math.min(3.0, action.startTime + skill.activeDuration);
      ctx.strokeStyle = color;
      ctx.lineWidth = isUlt ? 2.5 : 2;
      ctx.setLineDash([5, 4]);
      ctx.fillStyle = isReconGhost
        ? 'rgba(129, 140, 248, 0.06)'
        : isUlt
          ? 'rgba(165, 180, 252, 0.16)'
          : 'rgba(129, 140, 248, 0.13)';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, skill.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.strokeStyle = isReconGhost ? 'rgba(165, 180, 252, 0.25)' : '#A5B4FC';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, skill.radius * 0.45, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, isUlt ? 5.5 : 4.5, 0, Math.PI * 2);
      ctx.fill();

      if (!isReconGhost) {
        ctx.font = scaledFont('700 10px "JetBrains Mono", monospace');
        ctx.textAlign = 'center';
        ctx.fillStyle = '#C7D2FE';
        ctx.fillText(
          `${isUlt ? '崩壊' : '引力'}${action.startTime.toFixed(1)}-${endT.toFixed(1)}s`,
          pt.x,
          pt.y + 15
        );
      }
    } else if (action.skillId === 'shockwave') {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.fillStyle = isReconGhost ? 'rgba(251, 146, 60, 0.05)' : 'rgba(251, 146, 60, 0.11)';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, skill.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      if (!isReconGhost) {
        ctx.font = scaledFont('700 10px "JetBrains Mono", monospace');
        ctx.textAlign = 'center';
        ctx.fillStyle = '#FED7AA';
        ctx.fillText(`衝撃${action.startTime.toFixed(1)}s`, pt.x, pt.y + 14);
      }
    } else if (action.skillId === 'smoke_decoy') {
      const endT = Math.min(3.0, action.startTime + skill.activeDuration);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.fillStyle = isReconGhost ? 'rgba(203, 213, 225, 0.05)' : 'rgba(203, 213, 225, 0.14)';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, skill.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      if (!isReconGhost) {
        ctx.font = scaledFont('700 10px "JetBrains Mono", monospace');
        ctx.textAlign = 'center';
        ctx.fillStyle = '#E2E8F0';
        ctx.fillText(`煙幕${action.startTime.toFixed(1)}-${endT.toFixed(1)}s`, pt.x, pt.y + 14);
      }
    } else if (action.skillId === 'chrono_field') {
      const endT = Math.min(3.0, action.startTime + skill.activeDuration);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.fillStyle = isReconGhost ? 'rgba(34, 211, 238, 0.05)' : 'rgba(34, 211, 238, 0.11)';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, skill.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      if (!isReconGhost) {
        ctx.font = scaledFont('700 10px "JetBrains Mono", monospace');
        ctx.textAlign = 'center';
        ctx.fillStyle = '#67E8F9';
        ctx.fillText(`減速${action.startTime.toFixed(1)}-${endT.toFixed(1)}s`, pt.x, pt.y + 14);
      }
    }

    if (!isReconGhost) {
      drawOrderBadge(
        ctx,
        pt.x,
        pt.y - 16,
        index + 1,
        color,
        action.waitBefore
      );
    }
    ctx.restore();
    return;
  }

  if (action.points.length < 2) {
    ctx.restore();
    return;
  }

  // Step evade splits bright invulnerable window (0.45s) vs non-invulnerable tail
  if (action.skillId === 'step_evade' && !isReconGhost) {
    const invulnEndT = action.startTime + SKILLS.step_evade.activeDuration;
    let splitPt: Vec2 | null = null;
    const invPts: Vec2[] = [];
    const postPts: Vec2[] = [];

    for (let i = 0; i < action.points.length; i++) {
      const p = action.points[i];
      if (p.t <= invulnEndT) {
        invPts.push(p);
      } else {
        if (!splitPt && i > 0) {
          const prev = action.points[i - 1];
          const span = p.t - prev.t;
          const alpha = span > 0.0001 ? (invulnEndT - prev.t) / span : 1;
          splitPt = {
            x: prev.x + (p.x - prev.x) * alpha,
            y: prev.y + (p.y - prev.y) * alpha,
          };
          invPts.push(splitPt);
          postPts.push(splitPt);
        }
        postPts.push(p);
      }
    }

    if (invPts.length >= 2) {
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.25)';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(invPts[0].x, invPts[0].y);
      for (let i = 1; i < invPts.length; i++) ctx.lineTo(invPts[i].x, invPts[i].y);
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(invPts[0].x, invPts[0].y);
      for (let i = 1; i < invPts.length; i++) ctx.lineTo(invPts[i].x, invPts[i].y);
      ctx.stroke();
    }

    if (postPts.length >= 2) {
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(postPts[0].x, postPts[0].y);
      for (let i = 1; i < postPts.length; i++) ctx.lineTo(postPts[i].x, postPts[i].y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (splitPt) {
      ctx.fillStyle = PALETTE.board[900];
      ctx.strokeStyle = '#2DD4BF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(splitPt.x, splitPt.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = scaledFont('700 9px "Noto Sans JP", sans-serif');
      ctx.textAlign = 'center';
      ctx.fillStyle = '#5EEAD4';
      ctx.fillText('無敵終', splitPt.x, splitPt.y - 8);
    }
  } else {
    // Standard trajectory path
    ctx.strokeStyle = color;
    ctx.lineWidth = action.skillId === 'energy_shield' ? 5 : 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (
      (action.skillId === 'slash_wave' ||
        action.skillId === 'boomerang_blade' ||
        action.skillId === 'anchor_hook') &&
      !isReconGhost
    ) {
      ctx.setLineDash([8, 5]);
    }
    ctx.beginPath();
    ctx.moveTo(action.points[0].x, action.points[0].y);
    for (let i = 1; i < action.points.length; i++) {
      ctx.lineTo(action.points[i].x, action.points[i].y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    if (!isReconGhost && action.skillId === 'dash_cross') {
      const endPt = action.points[action.points.length - 1];
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = 'rgba(163, 230, 53, 0.1)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(endPt.x, endPt.y, SKILLS.dash_cross.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(endPt.x - 16, endPt.y - 16);
      ctx.lineTo(endPt.x + 16, endPt.y + 16);
      ctx.moveTo(endPt.x + 16, endPt.y - 16);
      ctx.lineTo(endPt.x - 16, endPt.y + 16);
      ctx.stroke();
      ctx.restore();
    } else if (!isReconGhost && action.skillId === 'boomerang_blade') {
      const startPt = action.points[0];
      const endPt = action.points[action.points.length - 1];
      ctx.save();
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(endPt.x, endPt.y);
      ctx.lineTo(startPt.x, startPt.y);
      ctx.stroke();
      ctx.restore();
    } else if (!isReconGhost && action.skillId === 'mirage_step') {
      const startPt = action.points[0];
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = 'rgba(94, 234, 212, 0.12)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(startPt.x, startPt.y, SKILLS.mirage_step.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (!isReconGhost && action.skillId === 'ult_twin_phantom') {
      const mirrorPts = buildTwinPhantomMirrorPoints(
        action.points,
        SKILLS.ult_twin_phantom.activeDuration
      );
      if (mirrorPts.length >= 2) {
        ctx.save();
        ctx.strokeStyle = 'rgba(232, 121, 249, 0.72)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(mirrorPts[0].x, mirrorPts[0].y);
        for (let i = 1; i < mirrorPts.length; i++) {
          ctx.lineTo(mirrorPts[i].x, mirrorPts[i].y);
        }
        ctx.stroke();
        ctx.setLineDash([]);
        drawArrowHead(
          ctx,
          mirrorPts[mirrorPts.length - 2],
          mirrorPts[mirrorPts.length - 1],
          9,
          '#E879F9'
        );
        ctx.restore();
      }
    }
  }

  // Time tick markers along path every 0.5s
  if (!isReconGhost && action.skillId !== 'energy_shield') {
    const firstT = action.points[0].t;
    const lastT = action.points[action.points.length - 1].t;
    for (let tick = Math.ceil(firstT * 2) / 2; tick < lastT; tick += 0.5) {
      if (tick <= firstT + 0.06) continue;
      for (let i = 1; i < action.points.length; i++) {
        const a = action.points[i - 1];
        const b = action.points[i];
        if (tick >= a.t && tick <= b.t && b.t > a.t) {
          const alpha = (tick - a.t) / (b.t - a.t);
          const tx = a.x + (b.x - a.x) * alpha;
          const ty = a.y + (b.y - a.y) * alpha;
          ctx.fillStyle = PALETTE.board[900];
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(tx, ty, 3.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          break;
        }
      }
    }
  }

  if (action.skillId !== 'energy_shield') {
    const n = action.points.length;
    drawArrowHead(ctx, action.points[n - 2], action.points[n - 1], 11, color);
  }

  if (!isReconGhost) {
    const p0 = action.points[0];
    const p1 = action.points[1];
    const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
    const badgeX = index === 0 ? p0.x + Math.cos(ang) * 26 : p0.x;
    const badgeY = index === 0 ? p0.y + Math.sin(ang) * 26 : p0.y;
    drawOrderBadge(ctx, badgeX, badgeY, index + 1, color, action.waitBefore);
  }
  ctx.restore();
}

function drawOrderBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  num: number,
  color: string,
  waitBefore = 0
) {
  ctx.save();
  ctx.fillStyle = PALETTE.board[900];
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#F8FAFC';
  ctx.font = scaledFont('700 11px "JetBrains Mono", monospace');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(num), x, y + 0.5);

  if (waitBefore > 0) {
    ctx.font = scaledFont('700 10px "JetBrains Mono", monospace');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = PALETTE.board[900];
    ctx.strokeText(`+${waitBefore.toFixed(1)}s`, x + 14, y - 4);
    ctx.fillStyle = '#FCD34D';
    ctx.fillText(`+${waitBefore.toFixed(1)}s`, x + 14, y - 4);
  }
  ctx.restore();
}

export function renderPlotScene(params: {
  ctx: CanvasRenderingContext2D;
  turn: number;
  player: UnitState;
  enemy: UnitState;
  activeSide?: 'player' | 'enemy';
  isLocalPvp?: boolean;
  playerUltReady?: boolean;
  enemyUltReady?: boolean;
  activeUltId?: UltSkillId;
  ultHoldProgress?: number;
  ultHoldPos?: Vec2 | null;
  ultHoldArmed?: boolean;
  plottedActions: PlottedAction[];
  lastOpponentActions: PlottedAction[];
  draftPoints: Vec2[];
  selectedSkillId: SkillId;
  activeDraftSkillId: SkillId;
  anchorPos: Vec2;
  smartEnabled: boolean;
  canPlotMore: boolean;
  hoverPos: Vec2 | null;
  hoverSkillId: SkillId | null;
  previewTime: number | null;
  showShieldRange?: boolean;
  isPuzzlePreview?: boolean;
  playerSkin?: SkinDef;
  vfx: ArenaVfxPool;
}) {
  const {
    ctx,
    turn,
    player,
    enemy,
    plottedActions,
    lastOpponentActions,
    activeSide = 'player',
    isLocalPvp = false,
  } = params;
  drawArenaSurface(ctx, turn);

  const actorUnit = activeSide === 'player' ? player : enemy;
  const oppSide: 'player' | 'enemy' = activeSide === 'player' ? 'enemy' : 'player';

  // Energy Shield deployment radius ring centered on anchorPos
  if (params.showShieldRange && params.canPlotMore) {
    const isDrawingShield = params.activeDraftSkillId === 'energy_shield' && params.draftPoints.length > 0;
    ctx.save();
    ctx.strokeStyle = isDrawingShield
      ? 'rgba(52, 211, 153, 0.55)'
      : 'rgba(52, 211, 153, 0.24)';
    ctx.fillStyle = isDrawingShield
      ? 'rgba(52, 211, 153, 0.05)'
      : 'rgba(52, 211, 153, 0.02)';
    ctx.lineWidth = isDrawingShield ? 1.75 : 1.25;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(params.anchorPos.x, params.anchorPos.y, SHIELD_DEPLOY_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);

    const bottomY = params.anchorPos.y + SHIELD_DEPLOY_RADIUS + 14;
    const labelY =
      bottomY <= ARENA_SIZE - 18
        ? bottomY
        : Math.max(24, params.anchorPos.y - SHIELD_DEPLOY_RADIUS - 16);
    ctx.font = scaledFont('700 9.5px "Noto Sans JP", "JetBrains Mono", sans-serif');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(29, 37, 102, 0.9)';
    const rangeLabel = `盾展開範囲 r${SHIELD_DEPLOY_RADIUS}`;
    ctx.strokeText(rangeLabel, params.anchorPos.x, labelY);
    ctx.fillStyle = isDrawingShield
      ? 'rgba(110, 231, 183, 0.92)'
      : 'rgba(52, 211, 153, 0.65)';
    ctx.fillText(rangeLabel, params.anchorPos.x, labelY);
    ctx.restore();
  }

  // Clean anchor ring indicating next action start position
  if (params.canPlotMore) {
    ctx.save();
    ctx.strokeStyle =
      activeSide === 'player'
        ? 'rgba(56, 189, 248, 0.28)'
        : 'rgba(251, 113, 133, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(params.anchorPos.x, params.anchorPos.y, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Recon ghost trails (or clear enemy preview trails in Puzzle mode)
  if (params.isPuzzlePreview) {
    ctx.save();
    ctx.globalAlpha = 0.82;
    for (let i = 0; i < lastOpponentActions.length; i++) {
      drawPlottedAction(ctx, lastOpponentActions[i], i, oppSide, false);
    }
    ctx.restore();
  } else {
    for (let i = 0; i < lastOpponentActions.length; i++) {
      drawPlottedAction(ctx, lastOpponentActions[i], i, oppSide, true);
    }
  }

  // Draw units before plotted trajectories so order badges stay visible
  const p1Label = isLocalPvp ? '1P' : 'YOU';
  const p2Label = isLocalPvp ? '2P' : 'CPU';
  drawUnit(ctx, enemy, 0, p2Label, Boolean(params.enemyUltReady));
  drawUnit(ctx, player, 0, p1Label, Boolean(params.playerUltReady), params.playerSkin);

  // Active plotter's plotted actions
  for (let i = 0; i < plottedActions.length; i++) {
    drawPlottedAction(
      ctx,
      plottedActions[i],
      i,
      activeSide,
      false,
      params.previewTime
    );
  }

  // ULT Long-Press Charge Ring & Armed Area/Path Preview
  const holdPos = params.ultHoldPos ?? null;
  const holdProg = params.ultHoldProgress ?? 0;
  if (holdPos && holdProg > 0.05 && !params.ultHoldArmed) {
    ctx.save();
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.25)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(holdPos.x, holdPos.y, 34, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#E879F9';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(
      holdPos.x,
      holdPos.y,
      34,
      -Math.PI / 2,
      -Math.PI / 2 + Math.PI * 2 * Math.min(1, holdProg)
    );
    ctx.stroke();

    const pillY = holdPos.y < 76 ? holdPos.y + 48 : holdPos.y - 48;
    const label = '長押し → ULT解放';
    ctx.font = scaledFont('700 10px "Noto Sans JP", sans-serif');
    const boxW = ctx.measureText(label).width + 14;
    ctx.fillStyle = 'rgba(29, 37, 102, 0.92)';
    ctx.strokeStyle = '#E879F9';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(holdPos.x - boxW / 2, pillY - 10, boxW, 20, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F5D0FE';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, holdPos.x, pillY + 0.5);
    ctx.restore();
  }

  // Armed ULT Area Designation Preview (tap ULTs) or Armed Waiting Ring (swipe ULTs)
  const armedDraftSkill = SKILLS[params.activeDraftSkillId];
  if (
    params.ultHoldArmed &&
    armedDraftSkill?.isUlt &&
    armedDraftSkill.inputType === 'tap'
  ) {
    const aimPt = params.draftPoints[0] ?? holdPos ?? params.hoverPos;
    if (aimPt) {
      ctx.save();
      if (holdPos && Math.hypot(aimPt.x - holdPos.x, aimPt.y - holdPos.y) >= 12) {
        ctx.strokeStyle = 'rgba(244, 114, 182, 0.45)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(holdPos.x, holdPos.y);
        ctx.lineTo(aimPt.x, aimPt.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.fillStyle =
        armedDraftSkill.id === 'ult_gravity_collapse'
          ? 'rgba(165, 180, 252, 0.16)'
          : 'rgba(244, 114, 182, 0.16)';
      ctx.strokeStyle = armedDraftSkill.accentColor;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(aimPt.x, aimPt.y, armedDraftSkill.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = armedDraftSkill.accentColor;
      ctx.beginPath();
      ctx.arc(aimPt.x, aimPt.y, 5, 0, Math.PI * 2);
      ctx.fill();

      const pillX = Math.max(70, Math.min(ARENA_SIZE - 70, aimPt.x));
      const pillY = aimPt.y < 82 ? aimPt.y + 42 : aimPt.y - 42;
      const callout = `${armedDraftSkill.shortName} · 範囲指定`;
      ctx.font = scaledFont('700 11px "Noto Sans JP", sans-serif');
      const boxW = ctx.measureText(callout).width + 16;
      ctx.fillStyle = PALETTE.board[900];
      ctx.strokeStyle = armedDraftSkill.accentColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(pillX - boxW / 2, pillY - 11, boxW, 22, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FCE7F3';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(callout, pillX, pillY + 0.5);
      ctx.restore();
    }
  } else if (
    params.ultHoldArmed &&
    armedDraftSkill?.isUlt &&
    armedDraftSkill.inputType === 'swipe' &&
    params.draftPoints.length < 2 &&
    holdPos
  ) {
    ctx.save();
    ctx.strokeStyle = armedDraftSkill.accentColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(holdPos.x, holdPos.y, 34, 0, Math.PI * 2);
    ctx.stroke();
    const pillY = holdPos.y < 76 ? holdPos.y + 46 : holdPos.y - 46;
    const label = `${armedDraftSkill.shortName} READY · なぞって軌跡指定`;
    ctx.font = scaledFont('700 10.5px "Noto Sans JP", sans-serif');
    const boxW = ctx.measureText(label).width + 16;
    const pillX = Math.max(boxW / 2 + 10, Math.min(ARENA_SIZE - boxW / 2 - 10, holdPos.x));
    ctx.fillStyle = PALETTE.board[900];
    ctx.strokeStyle = armedDraftSkill.accentColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(pillX - boxW / 2, pillY - 11, boxW, 22, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F3E8FF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, pillX, pillY + 0.5);
    ctx.restore();
  }

  // Active live drag draft preview
  if (
    params.draftPoints.length >= 2 &&
    !(armedDraftSkill?.isUlt && armedDraftSkill.inputType === 'tap')
  ) {
    const skill = SKILLS[params.activeDraftSkillId];
    ctx.save();
    if (skill.id === 'ult_cross_slash' || skill.id === 'ult_twin_phantom') {
      ctx.strokeStyle =
        skill.id === 'ult_twin_phantom'
          ? 'rgba(232, 121, 249, 0.2)'
          : 'rgba(192, 132, 252, 0.22)';
      ctx.lineWidth = skill.radius * 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(params.draftPoints[0].x, params.draftPoints[0].y);
      for (let i = 1; i < params.draftPoints.length; i++) {
        ctx.lineTo(params.draftPoints[i].x, params.draftPoints[i].y);
      }
      ctx.stroke();
    }
    if (skill.id === 'ult_twin_phantom') {
      const mirrorDraft = buildTwinPhantomMirrorPoints(
        params.draftPoints.map((p, idx) => ({ ...p, t: idx * 0.05 })),
        skill.activeDuration
      );
      if (mirrorDraft.length >= 2) {
        ctx.save();
        ctx.strokeStyle = 'rgba(232, 121, 249, 0.72)';
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(mirrorDraft[0].x, mirrorDraft[0].y);
        for (let i = 1; i < mirrorDraft.length; i++) {
          ctx.lineTo(mirrorDraft[i].x, mirrorDraft[i].y);
        }
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.strokeStyle = skill.accentColor;
    ctx.lineWidth =
      skill.id === 'energy_shield' || skill.isUlt ? 5 : 3.5;
    ctx.globalAlpha = 0.92;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(params.draftPoints[0].x, params.draftPoints[0].y);
    for (let i = 1; i < params.draftPoints.length; i++) {
      ctx.lineTo(params.draftPoints[i].x, params.draftPoints[i].y);
    }
    ctx.stroke();
    const last = params.draftPoints[params.draftPoints.length - 1];
    if (skill.id === 'dash_cross') {
      ctx.save();
      ctx.strokeStyle = skill.accentColor;
      ctx.fillStyle = 'rgba(163, 230, 53, 0.14)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(last.x, last.y, skill.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(last.x - 16, last.y - 16);
      ctx.lineTo(last.x + 16, last.y + 16);
      ctx.moveTo(last.x + 16, last.y - 16);
      ctx.lineTo(last.x - 16, last.y + 16);
      ctx.stroke();
      ctx.restore();
    }
    if (
      skill.id === 'energy_shield' &&
      params.hoverPos &&
      Math.hypot(
        params.hoverPos.x - params.anchorPos.x,
        params.hoverPos.y - params.anchorPos.y
      ) > SHIELD_DEPLOY_RADIUS + 2
    ) {
      ctx.save();
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.38)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(params.hoverPos.x, params.hoverPos.y);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = skill.accentColor;
    ctx.beginPath();
    ctx.arc(last.x, last.y, 5.5, 0, Math.PI * 2);
    ctx.fill();

    // Compute draft length & arrival hint for finger-clearance callout above thumb
    let draftLen = 0;
    for (let i = 1; i < params.draftPoints.length; i++) {
      draftLen += Math.hypot(
        params.draftPoints[i].x - params.draftPoints[i - 1].x,
        params.draftPoints[i].y - params.draftPoints[i - 1].y
      );
    }
    const durStr =
      skill.speed > 0
        ? `${Math.max(0.18, draftLen / skill.speed).toFixed(1)}s`
        : `${skill.activeDuration.toFixed(1)}s`;
    const callout = skill.isUlt
      ? `${skill.shortName} · 盾破壊`
      : `${skill.shortName} · ${durStr}`;
    const pillX = Math.max(58, Math.min(ARENA_SIZE - 58, last.x));
    const pillY = last.y < 74 ? last.y + 38 : last.y - 38;

    ctx.font = scaledFont('700 11px "Noto Sans JP", "JetBrains Mono", sans-serif');
    const textW = ctx.measureText(callout).width;
    const boxW = textW + 16;
    const boxH = 22;

    ctx.globalAlpha = 0.94;
    ctx.fillStyle = PALETTE.board[900];
    ctx.strokeStyle = skill.accentColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(pillX - boxW / 2, pillY - boxH / 2, boxW, boxH, 7);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(callout, pillX, pillY + 0.5);
    ctx.restore();
  } else if (
    !params.ultHoldArmed &&
    params.hoverPos &&
    params.hoverSkillId &&
    params.canPlotMore &&
    params.smartEnabled &&
    !plottedActions.some(
      (a) =>
        a.type === 'tap' &&
        a.points.length > 0 &&
        Math.hypot(a.points[0].x - params.hoverPos!.x, a.points[0].y - params.hoverPos!.y) < 26
    )
  ) {
    const sk = SKILLS[params.hoverSkillId];
    ctx.save();
    ctx.font = scaledFont('700 10px "Noto Sans JP", sans-serif');
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = PALETTE.board[950];
    const label = `${sk.shortName}`;
    ctx.strokeText(label, params.hoverPos.x, params.hoverPos.y - 16);
    ctx.fillStyle = sk.accentColor;
    ctx.fillText(label, params.hoverPos.x, params.hoverPos.y - 16);
    ctx.restore();
  }

  // Timeline scrub ghost preview
  if (params.previewTime !== null && plottedActions.length > 0) {
    const ghostPos = predictAnchorAtTime(
      actorUnit,
      plottedActions,
      params.previewTime
    );
    const ghostColor = activeSide === 'player' ? '#38BDF8' : '#FB7185';
    ctx.save();
    ctx.strokeStyle = ghostColor;
    ctx.fillStyle =
      activeSide === 'player'
        ? 'rgba(56, 189, 248, 0.22)'
        : 'rgba(251, 113, 133, 0.22)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(ghostPos.x, ghostPos.y, UNIT_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = scaledFont('700 10px "JetBrains Mono", monospace');
    ctx.textAlign = 'center';
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(
      `t=${params.previewTime.toFixed(1)}s`,
      ghostPos.x,
      ghostPos.y + UNIT_RADIUS + 13
    );
    ctx.restore();
  }

  params.vfx.draw(ctx);
}

function drawActiveShield(
  ctx: CanvasRenderingContext2D,
  shield: ActiveShield,
  t: number
) {
  if (shield.points.length < 2) return;
  const color = shield.owner === 'player' ? '#34D399' : '#FB7185';
  const pulse = 0.78 + Math.sin(t * 14) * 0.22;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = pulse;
  ctx.beginPath();
  ctx.moveTo(shield.points[0].x, shield.points[0].y);
  for (let i = 1; i < shield.points.length; i++) {
    ctx.lineTo(shield.points[i].x, shield.points[i].y);
  }
  ctx.stroke();

  ctx.strokeStyle = '#F8FAFC';
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.75;
  ctx.stroke();
  ctx.restore();
}

function drawActiveTrap(
  ctx: CanvasRenderingContext2D,
  trap: ActiveTrap,
  t: number
) {
  if (trap.detonated) return;
  const totalFuse = Math.max(0.1, trap.detonateTime - trap.plantTime);
  const elapsed = Math.max(0, t - trap.plantTime);
  const progress = Math.min(1, elapsed / totalFuse);
  const color = trap.isUlt
    ? '#F472B6'
    : trap.owner === 'player'
      ? '#F59E0B'
      : '#F43F5E';

  ctx.save();
  ctx.fillStyle = trap.isUlt
    ? 'rgba(244, 114, 182, 0.16)'
    : trap.owner === 'player'
      ? 'rgba(245, 158, 11, 0.14)'
      : 'rgba(244, 63, 94, 0.14)';
  ctx.strokeStyle = color;
  ctx.lineWidth = trap.isUlt ? 3 : 2;
  ctx.beginPath();
  ctx.arc(trap.x, trap.y, trap.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = trap.isUlt ? '#FBCFE8' : '#FDE68A';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(
    trap.x,
    trap.y,
    Math.max(4, trap.radius * (1 - progress)),
    0,
    Math.PI * 2
  );
  ctx.stroke();
  ctx.restore();
}

function drawActiveGravityWell(
  ctx: CanvasRenderingContext2D,
  well: ActiveGravityWell,
  t: number
) {
  const isPlayer = well.owner === 'player';
  const strokeColor = isPlayer ? '#818CF8' : '#E879F9';
  const innerColor = isPlayer ? '#C7D2FE' : '#F5D0FE';
  const pullCycle = (t * 1.4) % 1;

  ctx.save();
  const grad = ctx.createRadialGradient(
    well.x,
    well.y,
    4,
    well.x,
    well.y,
    well.radius
  );
  grad.addColorStop(
    0,
    isPlayer ? 'rgba(129, 140, 248, 0.34)' : 'rgba(232, 121, 249, 0.34)'
  );
  grad.addColorStop(
    1,
    isPlayer ? 'rgba(99, 102, 241, 0.04)' : 'rgba(192, 132, 252, 0.04)'
  );
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(well.x, well.y, well.radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(well.x, well.y);
  ctx.rotate(t * 2.2);
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 2.2;
  ctx.setLineDash([10, 7]);
  ctx.beginPath();
  ctx.arc(0, 0, well.radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = innerColor;
  ctx.lineWidth = 1.6;
  ctx.globalAlpha = 0.72 * (1 - pullCycle * 0.5);
  ctx.beginPath();
  ctx.arc(
    well.x,
    well.y,
    Math.max(8, well.radius * (1 - pullCycle)),
    0,
    Math.PI * 2
  );
  ctx.stroke();

  ctx.globalAlpha = 0.95;
  ctx.fillStyle = innerColor;
  ctx.beginPath();
  ctx.arc(well.x, well.y, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawActiveRift(
  ctx: CanvasRenderingContext2D,
  rift: ActiveRift,
  t: number
) {
  if (rift.detonated || rift.points.length < 2) return;
  const pulse = 0.65 + Math.sin(t * 24) * 0.35;
  ctx.save();
  ctx.strokeStyle = '#C084FC';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = pulse * 0.45;
  ctx.beginPath();
  ctx.moveTo(rift.points[0].x, rift.points[0].y);
  for (let i = 1; i < rift.points.length; i++) {
    ctx.lineTo(rift.points[i].x, rift.points[i].y);
  }
  ctx.stroke();

  ctx.strokeStyle = '#F5D0FE';
  ctx.lineWidth = 2.5;
  ctx.globalAlpha = 0.9;
  ctx.stroke();
  ctx.restore();
}

function drawActiveChronoField(
  ctx: CanvasRenderingContext2D,
  cf: ActiveChronoField,
  t: number
) {
  ctx.save();
  ctx.fillStyle = 'rgba(34, 211, 238, 0.1)';
  ctx.strokeStyle = '#22D3EE';
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.arc(cf.x, cf.y, cf.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.translate(cf.x, cf.y);
  ctx.strokeStyle = 'rgba(103, 232, 249, 0.7)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.rotate(t * 1.4);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -9);
  ctx.moveTo(0, 0);
  ctx.lineTo(6, 3);
  ctx.stroke();
  ctx.restore();
}

function drawActiveDecoy(
  ctx: CanvasRenderingContext2D,
  dec: ActiveDecoy,
  t: number
) {
  const isSmoke = dec.kind === 'smoke_decoy';
  const color = isSmoke
    ? dec.owner === 'player'
      ? '#CBD5E1'
      : '#FDA4AF'
    : dec.owner === 'player'
      ? '#5EEAD4'
      : '#FB7185';
  const pulse = 0.72 + Math.sin(t * 10) * 0.25;
  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.fillStyle = isSmoke ? 'rgba(203, 213, 225, 0.16)' : 'rgba(94, 234, 212, 0.18)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.arc(dec.x, dec.y, dec.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.beginPath();
  ctx.arc(dec.x, dec.y, isSmoke ? 9 : UNIT_RADIUS * 0.72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawActivePhantomSlasher(
  ctx: CanvasRenderingContext2D,
  ph: ActivePhantomSlasher
) {
  ctx.save();
  ctx.translate(ph.x, ph.y);
  ctx.rotate(ph.angle);
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = 'rgba(232, 121, 249, 0.35)';
  ctx.strokeStyle = '#E879F9';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, UNIT_RADIUS - 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FAE8FF';
  ctx.beginPath();
  ctx.moveTo(UNIT_RADIUS - 2, 0);
  ctx.lineTo(-5, -6);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-5, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawProjectile(
  ctx: CanvasRenderingContext2D,
  proj: ActiveProjectile,
  casterUnit: UnitState
) {
  const color =
    proj.kind === 'boomerang'
      ? '#FDE047'
      : proj.kind === 'hook'
        ? '#FDBA74'
        : proj.owner === 'player'
          ? '#60A5FA'
          : '#FB7185';
  const ang = Math.atan2(proj.y - proj.prevY, proj.x - proj.prevX);

  if (proj.kind === 'hook') {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(casterUnit.x, casterUnit.y);
    ctx.lineTo(proj.x, proj.y);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(proj.x, proj.y);
  if (proj.kind === 'boomerang') {
    ctx.rotate((proj.localTime ?? 0) * 18);
    ctx.strokeStyle = color;
    ctx.fillStyle = 'rgba(253, 224, 71, 0.3)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-proj.radius, 0);
    ctx.quadraticCurveTo(0, -proj.radius * 0.85, proj.radius, 0);
    ctx.quadraticCurveTo(0, proj.radius * 0.85, -proj.radius, 0);
    ctx.fill();
    ctx.stroke();
  } else if (proj.kind === 'hook') {
    ctx.rotate(ang);
    ctx.strokeStyle = '#FFF7ED';
    ctx.fillStyle = color;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-6, -8);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-6, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.rotate(ang);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 2;
    // Crescent slash wave silhouette
    ctx.beginPath();
    ctx.arc(0, 0, proj.radius, -Math.PI * 0.65, Math.PI * 0.65);
    ctx.quadraticCurveTo(4, 0, Math.cos(-Math.PI * 0.65) * proj.radius, Math.sin(-Math.PI * 0.65) * proj.radius);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawUnitAfterimage(
  ctx: CanvasRenderingContext2D,
  unit: UnitState,
  alpha: number
) {
  const isPlayer = unit.side === 'player';
  ctx.save();
  ctx.translate(unit.x, unit.y);
  ctx.rotate(unit.angle);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = isPlayer ? '#38BDF8' : '#FB7185';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, UNIT_RADIUS - 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function renderResolutionScene(params: {
  ctx: CanvasRenderingContext2D;
  turn: number;
  frame: SimulationFrame;
  trailFrames?: SimulationFrame[];
  isLocalPvp?: boolean;
  playerActions: PlottedAction[];
  enemyActions: PlottedAction[];
  playerSkin?: SkinDef;
  vfx: ArenaVfxPool;
}) {
  const { ctx, turn, frame, playerActions, enemyActions, vfx, isLocalPvp } = params;
  ctx.save();

  // Trauma-squared screen shake
  // OS で「動きを減らす」が選ばれていれば画面揺れを止める（ヒットストップ等は維持）
  const shake = prefersReducedMotion() ? 0 : vfx.trauma * vfx.trauma * 9;
  if (shake > 0.2) {
    const ox = (Math.random() * 2 - 1) * shake;
    const oy = (Math.random() * 2 - 1) * shake;
    ctx.translate(ox, oy);
  }

  drawArenaSurface(ctx, turn);

  // Faintly show both players' trajectories during simultaneous reveal
  ctx.save();
  ctx.globalAlpha = 0.28;
  for (let i = 0; i < enemyActions.length; i++) {
    drawPlottedAction(ctx, enemyActions[i], i, 'enemy', false);
  }
  for (let i = 0; i < playerActions.length; i++) {
    drawPlottedAction(ctx, playerActions[i], i, 'player', false);
  }
  ctx.restore();

  for (const cf of frame.chronoFields) {
    drawActiveChronoField(ctx, cf, frame.time);
  }
  for (const well of frame.gravityWells) {
    drawActiveGravityWell(ctx, well, frame.time);
  }
  for (const dec of frame.decoys) {
    drawActiveDecoy(ctx, dec, frame.time);
  }
  for (const rift of frame.rifts) {
    drawActiveRift(ctx, rift, frame.time);
  }
  for (const trap of frame.traps) {
    drawActiveTrap(ctx, trap, frame.time);
  }
  for (const shield of frame.shields) {
    drawActiveShield(ctx, shield, frame.time);
  }
  for (const proj of frame.projectiles) {
    drawProjectile(ctx, proj, proj.owner === 'player' ? frame.player : frame.enemy);
  }
  for (const ph of frame.phantoms) {
    drawActivePhantomSlasher(ctx, ph);
  }

  // Kinetic motion afterimages when units dash rapidly
  if (params.trailFrames && params.trailFrames.length > 0) {
    for (let i = 0; i < params.trailFrames.length; i++) {
      const tf = params.trailFrames[i];
      const alpha = 0.14 + (i / params.trailFrames.length) * 0.22;
      if (
        Math.hypot(frame.player.x - tf.player.x, frame.player.y - tf.player.y) > 8
      ) {
        drawUnitAfterimage(ctx, tf.player, alpha);
      }
      if (
        Math.hypot(frame.enemy.x - tf.enemy.x, frame.enemy.y - tf.enemy.y) > 8
      ) {
        drawUnitAfterimage(ctx, tf.enemy, alpha);
      }
    }
  }

  drawUnit(ctx, frame.enemy, frame.time, isLocalPvp ? '2P' : 'CPU');
  drawUnit(ctx, frame.player, frame.time, isLocalPvp ? '1P' : 'YOU', false, params.playerSkin);
  vfx.draw(ctx);

  ctx.restore();
}

export function renderTitleBackdrop(
  ctx: CanvasRenderingContext2D,
  elapsed: number
) {
  drawArenaSurface(ctx, 1);

  const cycle = elapsed % 4.0;
  const p = Math.min(1, cycle / 3.0);

  // Two subtle demo arcs sweeping and crossing in center
  ctx.save();
  ctx.globalAlpha = 0.32;
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(180, 440);
  ctx.quadraticCurveTo(230, 310, 390, 170);
  ctx.stroke();

  ctx.strokeStyle = '#FB7185';
  ctx.beginPath();
  ctx.moveTo(420, 160);
  ctx.quadraticCurveTo(370, 290, 210, 430);
  ctx.stroke();

  // Moving markers
  const t = p;
  const inv = 1 - t;
  const bx = inv * inv * 180 + 2 * inv * t * 230 + t * t * 390;
  const by = inv * inv * 440 + 2 * inv * t * 310 + t * t * 170;
  const rx = inv * inv * 420 + 2 * inv * t * 370 + t * t * 210;
  const ry = inv * inv * 160 + 2 * inv * t * 290 + t * t * 430;

  ctx.globalAlpha = 0.7;
  ctx.fillStyle = '#38BDF8';
  ctx.beginPath();
  ctx.arc(bx, by, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FB7185';
  ctx.beginPath();
  ctx.arc(rx, ry, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
