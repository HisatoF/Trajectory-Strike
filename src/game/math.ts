import {
  ARENA_BASE_RADIUS,
  ARENA_CENTER,
  SHIELD_DEPLOY_RADIUS,
  SKILLS,
  isAnchorOriginSwipeSkill,
  isAnchorTapSkill,
  isUnitMoveSkill,
} from './skills';
import { PlottedAction, SkillId, TrajectoryPoint, Vec2 } from './types';

export function distance(a: Vec2, b: Vec2): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function clampToRadius(pt: Vec2, center: Vec2, maxRadius: number): Vec2 {
  const dx = pt.x - center.x;
  const dy = pt.y - center.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= maxRadius || dist === 0) return { x: pt.x, y: pt.y };
  const ratio = maxRadius / dist;
  return {
    x: center.x + dx * ratio,
    y: center.y + dy * ratio,
  };
}

export function clampToArena(pt: Vec2, margin = 12): Vec2 {
  return clampToRadius(pt, ARENA_CENTER, ARENA_BASE_RADIUS - margin);
}

export function computePathLength(points: Vec2[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += distance(points[i - 1], points[i]);
  }
  return len;
}

/**
 * Resamples raw pointer points into uniform segments, enforces remaining ink & maxLength,
 * clamps inside the arena, and assigns timestamps `t` based on skill speed & startTime.
 */
export function buildSwipeAction(params: {
  id: string;
  skillId: SkillId;
  rawPoints: Vec2[];
  startTime: number;
  waitBefore?: number;
  remainingInk: number;
  anchorPos?: Vec2;
}): PlottedAction | null {
  const skill = SKILLS[params.skillId];
  if (skill.inputType !== 'swipe') return null;
  if (params.rawPoints.length < 2) return null;

  const normalizePoint = (pt: Vec2): Vec2 => {
    const ranged =
      params.skillId === 'energy_shield' && params.anchorPos
        ? clampToRadius(pt, params.anchorPos, SHIELD_DEPLOY_RADIUS)
        : pt;
    return clampToArena(ranged);
  };

  const maxAllowedByInk =
    skill.inkPerPx > 0 ? params.remainingInk / skill.inkPerPx : skill.maxLength;
  const maxAllowedLength = Math.min(skill.maxLength, maxAllowedByInk);

  if (maxAllowedLength < skill.minLength) return null;

  // Step 1: sample points cleanly while respecting maxAllowedLength
  const stepSize = 10;
  const clampedStart = normalizePoint(params.rawPoints[0]);
  const sampled: Vec2[] = [clampedStart];
  let accumLen = 0;
  let totalLen = 0;

  for (let i = 1; i < params.rawPoints.length; i++) {
    const prev = sampled[sampled.length - 1];
    const target = normalizePoint(params.rawPoints[i]);
    const segLen = distance(prev, target);
    if (segLen < 1) continue;

    if (totalLen + segLen >= maxAllowedLength) {
      const remain = maxAllowedLength - totalLen;
      if (remain > 0.5) {
        const ratio = remain / segLen;
        sampled.push({
          x: prev.x + (target.x - prev.x) * ratio,
          y: prev.y + (target.y - prev.y) * ratio,
        });
        totalLen += remain;
      }
      break;
    }

    accumLen += segLen;
    totalLen += segLen;
    if (accumLen >= stepSize || i === params.rawPoints.length - 1) {
      sampled.push(target);
      accumLen = 0;
    }
  }

  if (sampled.length < 2 || totalLen < skill.minLength) {
    return null;
  }

  // Step 2: compute duration & timestamps
  const isStaticDeploy = skill.speed === 0;
  const duration = isStaticDeploy
    ? skill.activeDuration
    : Math.max(0.18, totalLen / skill.speed);

  const timelineAdvance =
    skill.timelineAdvance > 0 ? skill.timelineAdvance : duration;

  const timedPoints: TrajectoryPoint[] = [];
  let runningDist = 0;

  for (let i = 0; i < sampled.length; i++) {
    if (i > 0) {
      runningDist += distance(sampled[i - 1], sampled[i]);
    }
    const frac = totalLen > 0 ? runningDist / totalLen : 0;
    const t = isStaticDeploy
      ? params.startTime
      : params.startTime + skill.windup + frac * duration;
    timedPoints.push({
      x: Math.round(sampled[i].x * 10) / 10,
      y: Math.round(sampled[i].y * 10) / 10,
      t: Math.round(t * 1000) / 1000,
    });
  }

  const inkCost = Math.round(totalLen * skill.inkPerPx);

  return {
    id: params.id,
    skillId: params.skillId,
    type: 'swipe',
    points: timedPoints,
    startTime: params.startTime,
    waitBefore: params.waitBefore ?? 0,
    duration: isStaticDeploy ? skill.activeDuration : skill.windup + duration,
    timelineAdvance: isStaticDeploy
      ? skill.timelineAdvance
      : skill.windup + timelineAdvance,
    inkCost,
    pathLength: Math.round(totalLen),
  };
}

export function buildTapAction(params: {
  id: string;
  skillId: SkillId;
  target: Vec2;
  startTime: number;
  waitBefore?: number;
}): PlottedAction | null {
  const skill = SKILLS[params.skillId];
  if (skill.inputType !== 'tap') return null;

  const clamped = clampToArena(params.target);
  return {
    id: params.id,
    skillId: params.skillId,
    type: 'tap',
    points: [
      {
        x: Math.round(clamped.x * 10) / 10,
        y: Math.round(clamped.y * 10) / 10,
        t: params.startTime,
      },
    ],
    startTime: params.startTime,
    waitBefore: params.waitBefore ?? 0,
    duration: skill.activeDuration,
    timelineAdvance: skill.timelineAdvance,
    inkCost: 0,
    pathLength: 0,
  };
}

/**
 * Evaluates a unit or projectile position along a timed trajectory at time `t` via linear interpolation.
 */
export function evaluateTrajectoryAtTime(
  points: TrajectoryPoint[],
  t: number
): Vec2 {
  if (points.length === 0) return { x: 0, y: 0 };
  if (points.length === 1 || t <= points[0].t) {
    return { x: points[0].x, y: points[0].y };
  }
  const last = points[points.length - 1];
  if (t >= last.t) {
    return { x: last.x, y: last.y };
  }

  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (t <= b.t) {
      const span = b.t - a.t;
      const alpha = span > 0.0001 ? (t - a.t) / span : 1;
      return {
        x: a.x + (b.x - a.x) * alpha,
        y: a.y + (b.y - a.y) * alpha,
      };
    }
  }
  return { x: last.x, y: last.y };
}

export function distPointToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 0.0001) return distance(p, a);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const projX = a.x + t * dx;
  const projY = a.y + t * dy;
  return Math.hypot(p.x - projX, p.y - projY);
}

export function distPointToPolyline(p: Vec2, poly: Vec2[]): number {
  if (poly.length === 0) return Infinity;
  if (poly.length === 1) return distance(p, poly[0]);
  let minD = Infinity;
  for (let i = 1; i < poly.length; i++) {
    const d = distPointToSegment(p, poly[i - 1], poly[i]);
    if (d < minD) minD = d;
  }
  return minD;
}

export function segmentsIntersect(a1: Vec2, a2: Vec2, b1: Vec2, b2: Vec2): boolean {
  const ccw = (p1: Vec2, p2: Vec2, p3: Vec2) =>
    (p3.y - p1.y) * (p2.x - p1.x) > (p2.y - p1.y) * (p3.x - p1.x);
  return (
    ccw(a1, b1, b2) !== ccw(a2, b1, b2) &&
    ccw(a1, a2, b1) !== ccw(a1, a2, b2)
  );
}

/**
 * Builds the mirrored flank trajectory for ult_twin_phantom.
 * Reflects points laterally across the chord p0 -> pEnd; if nearly straight, bows along the normal.
 */
export function buildTwinPhantomMirrorPoints(
  points: TrajectoryPoint[],
  delaySec = 0.32
): TrajectoryPoint[] {
  if (points.length < 2) return [];
  const p0 = points[0];
  const pEnd = points[points.length - 1];
  const vx = pEnd.x - p0.x;
  const vy = pEnd.y - p0.y;
  const chordLen = Math.hypot(vx, vy) || 1;
  const ux = vx / chordLen;
  const uy = vy / chordLen;
  const nx = -uy;
  const ny = ux;

  let maxDev = 0;
  for (const pt of points) {
    const dev = Math.abs((pt.x - p0.x) * nx + (pt.y - p0.y) * ny);
    if (dev > maxDev) maxDev = dev;
  }

  const straightBow = maxDev < 14;
  return points.map((pt, idx) => {
    const dx = pt.x - p0.x;
    const dy = pt.y - p0.y;
    const along = dx * ux + dy * uy;
    const perp = dx * nx + dy * ny;
    const frac = points.length > 1 ? idx / (points.length - 1) : 0;
    const targetPerp = straightBow
      ? Math.sin(Math.PI * frac) * 58
      : -perp;
    const mirrored = clampToArena(
      {
        x: p0.x + ux * along + nx * targetPerp,
        y: p0.y + uy * along + ny * targetPerp,
      },
      18
    );
    return {
      x: Math.round(mirrored.x * 10) / 10,
      y: Math.round(mirrored.y * 10) / 10,
      t: Math.round((pt.t + delaySec) * 1000) / 1000,
    };
  });
}

/**
 * Computes the planned anchor position and next startTime after a sequence of plotted actions.
 */
export function getPlannedCursorState(
  startPos: Vec2,
  actions: PlottedAction[]
): { anchorPos: Vec2; nextStartTime: number; usedInk: number } {
  let anchorPos = { x: startPos.x, y: startPos.y };
  let nextStartTime = 0;
  let usedInk = 0;

  for (const act of actions) {
    usedInk += act.inkCost;
    nextStartTime = Math.min(2.8, act.startTime + act.timelineAdvance);
    if (isUnitMoveSkill(act.skillId) && act.points.length > 0) {
      const endPt = act.points[act.points.length - 1];
      anchorPos = { x: endPt.x, y: endPt.y };
    }
  }

  return {
    anchorPos,
    nextStartTime: Math.round(nextStartTime * 1000) / 1000,
    usedInk,
  };
}

/**
 * Predicts where a unit will be at any time `t` during plotting (ignoring combat collisions).
 */
export function predictAnchorAtTime(
  startPos: Vec2,
  actions: PlottedAction[],
  t: number
): Vec2 {
  let pos = { x: startPos.x, y: startPos.y };
  for (const act of actions) {
    if (!isUnitMoveSkill(act.skillId)) {
      continue;
    }
    if (act.points.length === 0) continue;
    const firstT = act.points[0].t;
    const lastT = act.points[act.points.length - 1].t;
    if (t < firstT) {
      return pos;
    }
    if (t <= lastT) {
      return evaluateTrajectoryAtTime(act.points, t);
    }
    const last = act.points[act.points.length - 1];
    pos = { x: last.x, y: last.y };
  }
  return pos;
}

/**
 * Re-chains remaining actions after deleting an intermediate action,
 * keeping anchor continuity, waitBefore delays, and valid timestamps.
 */
export function rechainPlottedActions(
  startPos: Vec2,
  actions: PlottedAction[],
  maxInk: number
): PlottedAction[] {
  const result: PlottedAction[] = [];

  for (const act of actions) {
    const cursor = getPlannedCursorState(startPos, result);
    const remainingInk = Math.max(0, maxInk - cursor.usedInk);
    const wait = act.waitBefore ?? 0;
    const nextStart = Math.round(Math.min(2.75, cursor.nextStartTime + wait) * 1000) / 1000;

    if (act.type === 'tap') {
      const target = isAnchorTapSkill(act.skillId)
        ? cursor.anchorPos
        : act.points[0] ?? cursor.anchorPos;
      const rebuilt = buildTapAction({
        id: act.id,
        skillId: act.skillId,
        target,
        startTime: nextStart,
        waitBefore: wait,
      });
      if (rebuilt) result.push(rebuilt);
      continue;
    }

    const isAnchored = isAnchorOriginSwipeSkill(act.skillId);

    let rawPoints: Vec2[] = act.points.map((p) => ({ x: p.x, y: p.y }));
    if (isAnchored && rawPoints.length >= 2) {
      const dx = cursor.anchorPos.x - rawPoints[0].x;
      const dy = cursor.anchorPos.y - rawPoints[0].y;
      rawPoints = rawPoints.map((p) =>
        clampToArena({ x: p.x + dx, y: p.y + dy })
      );
    }

    const rebuilt = buildSwipeAction({
      id: act.id,
      skillId: act.skillId,
      rawPoints,
      startTime: nextStart,
      waitBefore: wait,
      remainingInk,
      anchorPos: cursor.anchorPos,
    });
    if (rebuilt) result.push(rebuilt);
  }

  return result;
}

