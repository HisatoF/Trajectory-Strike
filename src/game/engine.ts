import {
  ARENA_CENTER,
  MAX_HP,
  MAX_ULT_CHARGE,
  RING_BURN_DAMAGE,
  RESOLUTION_DURATION,
  SKILLS,
  UNIT_RADIUS,
  computeReserveUltBonus,
  getSafeArenaRadius,
  isAnchorOriginSwipeSkill,
  isUnitMoveSkill,
} from './skills';
import {
  buildTwinPhantomMirrorPoints,
  clampToArena,
  distance,
  distPointToPolyline,
  evaluateTrajectoryAtTime,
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
  ActorSide,
  CombatEvent,
  PlottedAction,
  SimulationFrame,
  TurnResult,
  UnitState,
} from './types';

const SIM_FPS = 60;
const SIM_DT = 1 / SIM_FPS;

interface UnitRuntime {
  state: UnitState;
  actions: PlottedAction[];
  activeMoveId: string | null;
  driftX: number;
  driftY: number;
  halfTicks: number;
  actionClock: number;
  interruptedActionIds: Set<string>;
  resolvedAttackIds: Set<string>;
  startedActionIds: Set<string>;
  anchoredActionIds: Set<string>;
}

function cloneUnit(u: UnitState): UnitState {
  return { ...u };
}

function applyKnockback(u: UnitState, fromX: number, fromY: number, strength: number) {
  const dx = u.x - fromX;
  const dy = u.y - fromY;
  const len = Math.hypot(dx, dy) || 1;
  u.knockbackVx = (dx / len) * strength;
  u.knockbackVy = (dy / len) * strength;
}

function getActiveDashAction(rt: UnitRuntime, effT: number): PlottedAction | null {
  if (rt.state.stunnedUntil > 0 && effT < rt.state.stunnedUntil) return null;
  for (const act of rt.actions) {
    if (
      act.skillId !== 'dash_slash' &&
      act.skillId !== 'ult_cross_slash' &&
      act.skillId !== 'ult_twin_phantom'
    ) {
      continue;
    }
    if (rt.interruptedActionIds.has(act.id)) continue;
    if (act.points.length < 2) continue;
    const t0 = act.points[0].t;
    const t1 = act.points[act.points.length - 1].t;
    if (effT >= t0 && effT <= t1) return act;
  }
  return null;
}

function getActiveShieldBlockableDash(rt: UnitRuntime, effT: number): PlottedAction | null {
  if (rt.state.stunnedUntil > 0 && effT < rt.state.stunnedUntil) return null;
  for (const act of rt.actions) {
    if (
      act.skillId !== 'dash_slash' &&
      act.skillId !== 'dash_cross' &&
      act.skillId !== 'ult_cross_slash' &&
      act.skillId !== 'ult_twin_phantom'
    ) {
      continue;
    }
    if (rt.interruptedActionIds.has(act.id)) continue;
    if (act.points.length < 2) continue;
    const t0 = act.points[0].t;
    const t1 = act.points[act.points.length - 1].t;
    if (effT >= t0 && effT <= t1) return act;
  }
  return null;
}

function getActiveMoveAction(rt: UnitRuntime, effT: number, worldT: number): PlottedAction | null {
  if (worldT < rt.state.stunnedUntil) return null;
  for (const act of rt.actions) {
    if (!isUnitMoveSkill(act.skillId)) {
      continue;
    }
    if (rt.interruptedActionIds.has(act.id)) continue;
    if (act.points.length < 2) continue;
    const t0 = act.points[0].t;
    const t1 = act.points[act.points.length - 1].t;
    if (effT >= t0 && effT <= t1) return act;
  }
  return null;
}

export function simulateTurn(params: {
  turn: number;
  playerStart: UnitState;
  enemyStart: UnitState;
  playerActions: PlottedAction[];
  enemyActions: PlottedAction[];
}): TurnResult {
  const safeRadius = getSafeArenaRadius(params.turn);
  const totalSteps = Math.round(RESOLUTION_DURATION * SIM_FPS);

  const cloneActions = (acts: PlottedAction[]): PlottedAction[] =>
    acts.map((a) => ({
      ...a,
      points: a.points.map((p) => ({ ...p })),
    }));

  const playerRt: UnitRuntime = {
    state: {
      ...cloneUnit(params.playerStart),
      stunnedUntil: -1,
      invulnUntil: -1,
      parryingUntil: -1,
      recoveringUntil: -1,
      hitFlashUntil: -1,
      knockbackVx: 0,
      knockbackVy: 0,
      slowed: false,
    },
    actions: cloneActions(params.playerActions),
    activeMoveId: null,
    driftX: 0,
    driftY: 0,
    halfTicks: 0,
    actionClock: 0,
    interruptedActionIds: new Set(),
    resolvedAttackIds: new Set(),
    startedActionIds: new Set(),
    anchoredActionIds: new Set(),
  };

  const enemyRt: UnitRuntime = {
    state: {
      ...cloneUnit(params.enemyStart),
      stunnedUntil: -1,
      invulnUntil: -1,
      parryingUntil: -1,
      recoveringUntil: -1,
      hitFlashUntil: -1,
      knockbackVx: 0,
      knockbackVy: 0,
      slowed: false,
    },
    actions: cloneActions(params.enemyActions),
    activeMoveId: null,
    driftX: 0,
    driftY: 0,
    halfTicks: 0,
    actionClock: 0,
    interruptedActionIds: new Set(),
    resolvedAttackIds: new Set(),
    startedActionIds: new Set(),
    anchoredActionIds: new Set(),
  };

  const projectiles: ActiveProjectile[] = [];
  const traps: ActiveTrap[] = [];
  const gravityWells: ActiveGravityWell[] = [];
  const rifts: ActiveRift[] = [];
  const shields: ActiveShield[] = [];
  const decoys: ActiveDecoy[] = [];
  const chronoFields: ActiveChronoField[] = [];
  const phantoms: ActivePhantomSlasher[] = [];
  const mirageUltBonus: Record<ActorSide, number> = { player: 0, enemy: 0 };
  const allEvents: CombatEvent[] = [];
  const frames: SimulationFrame[] = [];
  let eventSeq = 1;

  const pushEvent = (
    frameEvents: CombatEvent[],
    ev: Omit<CombatEvent, 'id'>
  ) => {
    const full: CombatEvent = { id: `ev_${eventSeq++}`, ...ev };
    frameEvents.push(full);
    allEvents.push(full);
  };

  const damageUnit = (rt: UnitRuntime, amount: number, t: number) => {
    rt.state.hp = Math.max(0, rt.state.hp - amount);
    rt.state.hitFlashUntil = t + 0.12;
  };

  const consumeEmpoweredBonus = (attackerRt: UnitRuntime): number => {
    if (!attackerRt.state.empowered) return 0;
    attackerRt.state.empowered = false;
    return 8;
  };

  const recordRiftPoint = (
    rift: ActiveRift,
    x: number,
    y: number,
    time: number,
    force = false
  ) => {
    const last = rift.points[rift.points.length - 1];
    if (!last || force || Math.hypot(x - last.x, y - last.y) >= 3) {
      rift.points.push({ x, y, t: time });
    }
  };

  const interruptFutureMoves = (
    rt: UnitRuntime,
    currentActionId: string,
    time: number
  ) => {
    rt.interruptedActionIds.add(currentActionId);
    const rift = rifts.find(
      (rf) => !rf.detonated && rf.id === `rift_${currentActionId}`
    );
    if (rift) {
      recordRiftPoint(rift, rt.state.x, rt.state.y, time, true);
      rift.detonateTime = Math.min(
        RESOLUTION_DURATION - 0.05,
        time + SKILLS.ult_cross_slash.activeDuration
      );
    }
  };

  const shiftActionsFrom = (rt: UnitRuntime, fromIdx: number, delta: number) => {
    for (let i = fromIdx; i < rt.actions.length; i++) {
      const a = rt.actions[i];
      if (rt.startedActionIds.has(a.id) || rt.anchoredActionIds.has(a.id)) continue;
      a.startTime = Math.round((a.startTime + delta) * 1000) / 1000;
      a.points = a.points.map((p) => ({
        ...p,
        t: Math.round((p.t + delta) * 1000) / 1000,
      }));
    }
  };

  const reanchorSwipePoints = (act: PlottedAction, originX: number, originY: number) => {
    if (act.points.length === 0) return;
    const dx = originX - act.points[0].x;
    const dy = originY - act.points[0].y;
    if (Math.hypot(dx, dy) <= 0.5) return;
    const margin = isUnitMoveSkill(act.skillId) ? UNIT_RADIUS : 12;
    act.points = act.points.map((p, idx) => {
      if (idx === 0) {
        return { x: originX, y: originY, t: p.t };
      }
      const clamped = clampToArena({ x: p.x + dx, y: p.y + dy }, margin);
      return { x: clamped.x, y: clamped.y, t: p.t };
    });
  };

  const processActionStarts = (
    rt: UnitRuntime,
    targetRt: UnitRuntime,
    effT: number,
    worldT: number,
    frameEvents: CombatEvent[]
  ) => {
    if (worldT < rt.state.stunnedUntil) return;

    for (let i = 0; i < rt.actions.length; i++) {
      const act = rt.actions[i];
      if (rt.startedActionIds.has(act.id)) continue;

      if (!rt.anchoredActionIds.has(act.id) && effT >= act.startTime) {
        const delayDelta = effT - act.startTime;
        if (delayDelta > 0.025) {
          shiftActionsFrom(rt, i, delayDelta);
        }
        rt.anchoredActionIds.add(act.id);
        if (isAnchorOriginSwipeSkill(act.skillId) && act.points.length >= 2) {
          reanchorSwipePoints(act, rt.state.x, rt.state.y);
          rt.driftX = 0;
          rt.driftY = 0;
        }
      }

      if (
        act.skillId === 'slash_wave' ||
        act.skillId === 'boomerang_blade' ||
        act.skillId === 'anchor_hook'
      ) {
        const sk = SKILLS[act.skillId];
        const triggerT = act.startTime + sk.windup;
        if (effT >= triggerT && act.points.length >= 2) {
          reanchorSwipePoints(act, rt.state.x, rt.state.y);
          rt.startedActionIds.add(act.id);
          const p0 = act.points[0];
          const kind =
            act.skillId === 'boomerang_blade'
              ? 'boomerang'
              : act.skillId === 'anchor_hook'
                ? 'hook'
                : 'slash_wave';
          projectiles.push({
            id: `proj_${act.id}`,
            kind,
            owner: rt.state.side,
            actionId: act.id,
            points: act.points,
            startTime: p0.t,
            endTime: act.points[act.points.length - 1].t,
            x: p0.x,
            y: p0.y,
            prevX: p0.x,
            prevY: p0.y,
            radius: sk.radius,
            damage: sk.damage,
            destroyed: false,
            localTime: p0.t,
          });
        }
        continue;
      }

      if (act.skillId === 'shockwave') {
        const triggerT = act.startTime + SKILLS.shockwave.windup;
        if (effT >= triggerT) {
          rt.startedActionIds.add(act.id);
          const ox = rt.state.x;
          const oy = rt.state.y;
          pushEvent(frameEvents, {
            time: worldT,
            kind: 'shockwave_burst',
            x: ox,
            y: oy,
            source: rt.state.side,
            damage: 0,
            label: 'SHOCKWAVE!',
          });
          const dist = distance({ x: ox, y: oy }, targetRt.state);
          if (dist <= SKILLS.shockwave.radius + UNIT_RADIUS * 0.4) {
            if (worldT < targetRt.state.invulnUntil) {
              targetRt.state.empowered = true;
              pushEvent(frameEvents, {
                time: worldT,
                kind: 'dodge',
                x: targetRt.state.x,
                y: targetRt.state.y,
                target: targetRt.state.side,
                damage: 0,
                label: 'DODGE! +8強化',
              });
            } else {
              const bonus = consumeEmpoweredBonus(rt);
              const totalDmg = SKILLS.shockwave.damage + bonus;
              damageUnit(targetRt, totalDmg, worldT);
              applyKnockback(targetRt.state, ox, oy, 340);
              pushEvent(frameEvents, {
                time: worldT,
                kind: 'hit',
                x: targetRt.state.x,
                y: targetRt.state.y,
                source: rt.state.side,
                target: targetRt.state.side,
                damage: totalDmg,
                label: bonus > 0 ? `-${totalDmg}!` : `-${totalDmg}`,
              });
            }
          }
        }
        continue;
      }

      if (effT >= act.startTime) {
        rt.startedActionIds.add(act.id);
        if (act.skillId === 'step_evade') {
          rt.state.invulnUntil = Math.max(
            rt.state.invulnUntil,
            worldT + SKILLS.step_evade.activeDuration
          );
        } else if (act.skillId === 'mirage_step' && act.points.length >= 1) {
          decoys.push({
            id: `mirage_${act.id}`,
            kind: 'mirage_step',
            owner: rt.state.side,
            x: act.points[0].x,
            y: act.points[0].y,
            plantTime: worldT,
            endTime: worldT + SKILLS.mirage_step.activeDuration,
            radius: SKILLS.mirage_step.radius,
            damage: 0,
            triggered: false,
          });
        } else if (act.skillId === 'parry_stance') {
          rt.state.parryingUntil = Math.max(
            rt.state.parryingUntil,
            worldT + SKILLS.parry_stance.activeDuration
          );
          rt.state.recoveringUntil = Math.max(
            rt.state.recoveringUntil,
            worldT + SKILLS.parry_stance.timelineAdvance
          );
        } else if (act.skillId === 'energy_shield' && act.points.length >= 2) {
          shields.push({
            id: `shield_${act.id}`,
            owner: rt.state.side,
            points: act.points,
            startTime: worldT,
            endTime: worldT + SKILLS.energy_shield.activeDuration,
            broken: false,
          });
        } else if (act.skillId === 'meteor_trap' && act.points.length >= 1) {
          traps.push({
            id: `trap_${act.id}`,
            owner: rt.state.side,
            x: act.points[0].x,
            y: act.points[0].y,
            plantTime: worldT,
            detonateTime: worldT + SKILLS.meteor_trap.activeDuration,
            radius: SKILLS.meteor_trap.radius,
            damage: SKILLS.meteor_trap.damage,
            detonated: false,
          });
        } else if (act.skillId === 'smoke_decoy' && act.points.length >= 1) {
          decoys.push({
            id: `decoy_${act.id}`,
            kind: 'smoke_decoy',
            owner: rt.state.side,
            x: act.points[0].x,
            y: act.points[0].y,
            plantTime: worldT,
            endTime: worldT + SKILLS.smoke_decoy.activeDuration,
            radius: SKILLS.smoke_decoy.radius,
            damage: SKILLS.smoke_decoy.damage,
            triggered: false,
          });
        } else if (act.skillId === 'chrono_field' && act.points.length >= 1) {
          chronoFields.push({
            id: `chrono_${act.id}`,
            owner: rt.state.side,
            x: act.points[0].x,
            y: act.points[0].y,
            plantTime: worldT,
            endTime: worldT + SKILLS.chrono_field.activeDuration,
            radius: SKILLS.chrono_field.radius,
          });
          pushEvent(frameEvents, {
            time: worldT,
            kind: 'chrono_deploy',
            x: act.points[0].x,
            y: act.points[0].y,
            source: rt.state.side,
            damage: 0,
            label: 'CHRONO 0.5x',
          });
        } else if (act.skillId === 'gravity_well' && act.points.length >= 1) {
          gravityWells.push({
            id: `well_${act.id}`,
            owner: rt.state.side,
            x: act.points[0].x,
            y: act.points[0].y,
            plantTime: worldT,
            endTime: worldT + SKILLS.gravity_well.activeDuration,
            radius: SKILLS.gravity_well.radius,
            damage: SKILLS.gravity_well.damage,
            triggered: false,
          });
        } else if (act.skillId === 'ult_gravity_collapse' && act.points.length >= 1) {
          gravityWells.push({
            id: `ult_well_${act.id}`,
            owner: rt.state.side,
            x: act.points[0].x,
            y: act.points[0].y,
            plantTime: worldT,
            endTime: Math.min(RESOLUTION_DURATION - 0.02, worldT + SKILLS.ult_gravity_collapse.activeDuration),
            radius: SKILLS.ult_gravity_collapse.radius,
            damage: SKILLS.ult_gravity_collapse.damage,
            triggered: false,
            isUlt: true,
            firstPulseAt: Math.min(RESOLUTION_DURATION - 0.15, worldT + 0.4),
            firstPulseDone: false,
            secondPulseAt: Math.min(RESOLUTION_DURATION - 0.03, worldT + SKILLS.ult_gravity_collapse.activeDuration),
            secondPulseDone: false,
          });
        } else if (act.skillId === 'ult_arc_nova' && act.points.length >= 1) {
          traps.push({
            id: `ult_trap_${act.id}`,
            owner: rt.state.side,
            x: act.points[0].x,
            y: act.points[0].y,
            plantTime: worldT,
            detonateTime: worldT + SKILLS.ult_arc_nova.activeDuration,
            radius: SKILLS.ult_arc_nova.radius,
            damage: SKILLS.ult_arc_nova.damage,
            detonated: false,
            isUlt: true,
          });
        } else if (
          act.skillId === 'ult_cross_slash' &&
          act.points.length >= 2
        ) {
          const endT = act.points[act.points.length - 1].t;
          rifts.push({
            id: `rift_${act.id}`,
            owner: rt.state.side,
            points: [{ x: rt.state.x, y: rt.state.y, t: worldT }],
            plantTime: worldT,
            detonateTime: Math.min(
              RESOLUTION_DURATION - 0.05,
              endT + SKILLS.ult_cross_slash.activeDuration
            ),
            radius: SKILLS.ult_cross_slash.radius,
            damage: 20, // delayed rift burst (+16 dash hit = 36 total)
            detonated: false,
          });
        } else if (
          act.skillId === 'ult_twin_phantom' &&
          act.points.length >= 2
        ) {
          const delay = SKILLS.ult_twin_phantom.activeDuration;
          const timeShift = worldT - act.startTime;
          const mirrorBase = buildTwinPhantomMirrorPoints(act.points, delay);
          const shiftedMirror = mirrorBase.map((p) => ({
            ...p,
            t: Math.round((p.t + timeShift) * 1000) / 1000,
          }));
          if (shiftedMirror.length >= 2) {
            phantoms.push({
              id: `phantom_${act.id}`,
              owner: rt.state.side,
              actionId: act.id,
              points: shiftedMirror,
              startTime: shiftedMirror[0].t,
              endTime: shiftedMirror[shiftedMirror.length - 1].t,
              x: shiftedMirror[0].x,
              y: shiftedMirror[0].y,
              angle: Math.atan2(
                shiftedMirror[1].y - shiftedMirror[0].y,
                shiftedMirror[1].x - shiftedMirror[0].x
              ),
              radius: SKILLS.ult_twin_phantom.radius,
              damage: 22,
              hitDealt: false,
              finished: false,
            });
          }
        }
      }
    }
  };

  const advanceUnitMotion = (rt: UnitRuntime, effT: number, worldT: number) => {
    const moveAct = getActiveMoveAction(rt, effT, worldT);
    if (moveAct) {
      const basePos = evaluateTrajectoryAtTime(moveAct.points, effT);
      const nextPos = clampToArena(
        { x: basePos.x + rt.driftX, y: basePos.y + rt.driftY },
        UNIT_RADIUS
      );
      const dx = nextPos.x - rt.state.x;
      const dy = nextPos.y - rt.state.y;
      if (Math.hypot(dx, dy) > 0.2) {
        rt.state.angle = Math.atan2(dy, dx);
      }
      rt.state.x = nextPos.x;
      rt.state.y = nextPos.y;
      rt.activeMoveId = moveAct.id;
    } else {
      rt.activeMoveId = null;
    }

    if (Math.hypot(rt.state.knockbackVx, rt.state.knockbackVy) > 2) {
      const clamped = clampToArena(
        {
          x: rt.state.x + rt.state.knockbackVx * SIM_DT,
          y: rt.state.y + rt.state.knockbackVy * SIM_DT,
        },
        UNIT_RADIUS
      );
      if (moveAct) {
        rt.driftX += clamped.x - rt.state.x;
        rt.driftY += clamped.y - rt.state.y;
      }
      rt.state.x = clamped.x;
      rt.state.y = clamped.y;
      rt.state.knockbackVx *= 0.84;
      rt.state.knockbackVy *= 0.84;
    } else {
      rt.state.knockbackVx = 0;
      rt.state.knockbackVy = 0;
    }
  };

  for (let step = 0; step <= totalSteps; step++) {
    const t = Math.round(step * SIM_DT * 1000) / 1000;
    const frameEvents: CombatEvent[] = [];

    const activeChronoFields = chronoFields.filter(
      (cf) => t >= cf.plantTime && t <= cf.endTime
    );

    const isSlowedByChrono = (rt: UnitRuntime): boolean =>
      activeChronoFields.some(
        (cf) =>
          cf.owner !== rt.state.side &&
          distance(cf, rt.state) <= cf.radius + UNIT_RADIUS * 0.25
      );

    const pSlowed = isSlowedByChrono(playerRt);
    const eSlowed = isSlowedByChrono(enemyRt);
    playerRt.state.slowed = pSlowed;
    enemyRt.state.slowed = eSlowed;

    if (step > 0) {
      playerRt.halfTicks += pSlowed ? 1 : 2;
      enemyRt.halfTicks += eSlowed ? 1 : 2;
      playerRt.actionClock = Math.round(playerRt.halfTicks * 0.5 * SIM_DT * 1000) / 1000;
      enemyRt.actionClock = Math.round(enemyRt.halfTicks * 0.5 * SIM_DT * 1000) / 1000;
    }

    processActionStarts(playerRt, enemyRt, playerRt.actionClock, t, frameEvents);
    processActionStarts(enemyRt, playerRt, enemyRt.actionClock, t, frameEvents);

    advanceUnitMotion(playerRt, playerRt.actionClock, t);
    advanceUnitMotion(enemyRt, enemyRt.actionClock, t);

    // Track actually traveled points for ult_cross_slash rifts
    for (const rift of rifts) {
      if (rift.detonated) continue;
      const actId = rift.id.startsWith('rift_') ? rift.id.slice(5) : rift.id;
      const ownerRt = rift.owner === 'player' ? playerRt : enemyRt;
      if (ownerRt.interruptedActionIds.has(actId)) continue;
      const act = ownerRt.actions.find((a) => a.id === actId);
      if (!act || act.points.length < 2) continue;
      if (ownerRt.activeMoveId === actId) {
        recordRiftPoint(rift, ownerRt.state.x, ownerRt.state.y, t);
      } else if (
        ownerRt.startedActionIds.has(actId) &&
        !ownerRt.resolvedAttackIds.has(rift.id) &&
        ownerRt.actionClock >= act.points[act.points.length - 1].t
      ) {
        ownerRt.resolvedAttackIds.add(rift.id);
        recordRiftPoint(rift, ownerRt.state.x, ownerRt.state.y, t, true);
        rift.detonateTime = Math.min(
          RESOLUTION_DURATION - 0.05,
          t + SKILLS.ult_cross_slash.activeDuration
        );
      }
    }

    // Check Dash Cross destination X-slash burst upon completing trajectory
    for (const [attackerRt, targetRt] of [
      [playerRt, enemyRt],
      [enemyRt, playerRt],
    ] as [UnitRuntime, UnitRuntime][]) {
      for (const act of attackerRt.actions) {
        if (act.skillId !== 'dash_cross') continue;
        if (!attackerRt.startedActionIds.has(act.id)) continue;
        if (
          attackerRt.interruptedActionIds.has(act.id) ||
          attackerRt.resolvedAttackIds.has(act.id) ||
          act.points.length < 2
        ) {
          continue;
        }
        const endT = act.points[act.points.length - 1].t;
        if (attackerRt.actionClock >= endT && t >= attackerRt.state.stunnedUntil) {
          attackerRt.resolvedAttackIds.add(act.id);
          const cx = attackerRt.state.x;
          const cy = attackerRt.state.y;
          pushEvent(frameEvents, {
            time: t,
            kind: 'cross_slash_burst',
            x: cx,
            y: cy,
            source: attackerRt.state.side,
            damage: 0,
            label: 'CROSS SLASH!',
          });

          if (distance({ x: cx, y: cy }, targetRt.state) <= UNIT_RADIUS + SKILLS.dash_cross.radius) {
            if (t < targetRt.state.invulnUntil) {
              targetRt.state.empowered = true;
              pushEvent(frameEvents, {
                time: t,
                kind: 'dodge',
                x: targetRt.state.x,
                y: targetRt.state.y,
                target: targetRt.state.side,
                damage: 0,
                label: 'DODGE! +8強化',
              });
            } else if (t < targetRt.state.parryingUntil) {
              attackerRt.state.stunnedUntil = t + 0.5;
              const counterDmg = SKILLS.parry_stance.damage;
              damageUnit(attackerRt, counterDmg, t);
              applyKnockback(attackerRt.state, targetRt.state.x, targetRt.state.y, 260);
              pushEvent(frameEvents, {
                time: t,
                kind: 'parry',
                x: targetRt.state.x,
                y: targetRt.state.y,
                source: targetRt.state.side,
                target: attackerRt.state.side,
                damage: counterDmg,
                label: `PARRY! -${counterDmg}`,
              });
            } else {
              const bonus = consumeEmpoweredBonus(attackerRt);
              const totalDmg = SKILLS.dash_cross.damage + bonus;
              damageUnit(targetRt, totalDmg, t);
              applyKnockback(targetRt.state, cx, cy, 190);
              pushEvent(frameEvents, {
                time: t,
                kind: 'hit',
                x: targetRt.state.x,
                y: targetRt.state.y,
                source: attackerRt.state.side,
                target: targetRt.state.side,
                damage: totalDmg,
                label: bonus > 0 ? `-${totalDmg}!` : `-${totalDmg}`,
              });
            }
          }
        }
      }
    }

    // Gravity Well & ULT Gravity Collapse pull + bursts (bypasses parry_stance, dodged by invuln)
    const activeGravityWells = gravityWells.filter(
      (w) => t >= w.plantTime && t <= w.endTime
    );
    for (const well of activeGravityWells) {
      const targetRt = well.owner === 'player' ? enemyRt : playerRt;
      const ownerRt = well.owner === 'player' ? playerRt : enemyRt;
      const dist = distance(well, targetRt.state);
      const inRadius = dist <= well.radius + UNIT_RADIUS * 0.35;

      if (inRadius) {
        if (t < targetRt.state.invulnUntil) {
          if (!ownerRt.resolvedAttackIds.has(well.id)) {
            ownerRt.resolvedAttackIds.add(well.id);
            targetRt.state.empowered = true;
            pushEvent(frameEvents, {
              time: t,
              kind: 'dodge',
              x: targetRt.state.x,
              y: targetRt.state.y,
              target: targetRt.state.side,
              damage: 0,
              label: 'DODGE! +8強化',
            });
          }
        } else {
          if (!well.isUlt && !well.triggered) {
            well.triggered = true;
            ownerRt.resolvedAttackIds.add(well.id);
            const bonus = consumeEmpoweredBonus(ownerRt);
            const totalDmg = well.damage + bonus;
            damageUnit(targetRt, totalDmg, t);
            pushEvent(frameEvents, {
              time: t,
              kind: 'gravity_pull',
              x: targetRt.state.x,
              y: targetRt.state.y,
              source: well.owner,
              target: targetRt.state.side,
              damage: totalDmg,
              label: bonus > 0 ? `PULL -${totalDmg}!` : `PULL -${totalDmg}`,
            });
          }
          if (dist > 8) {
            const pullSpeed = well.isUlt ? 195 : 128;
            const pullStep = Math.min(dist - 6, pullSpeed * SIM_DT);
            const dx = ((well.x - targetRt.state.x) / dist) * pullStep;
            const dy = ((well.y - targetRt.state.y) / dist) * pullStep;
            const pulled = clampToArena(
              { x: targetRt.state.x + dx, y: targetRt.state.y + dy },
              UNIT_RADIUS
            );
            targetRt.driftX += pulled.x - targetRt.state.x;
            targetRt.driftY += pulled.y - targetRt.state.y;
            targetRt.state.x = pulled.x;
            targetRt.state.y = pulled.y;
          }
        }
      }

      if (well.isUlt) {
        if (!well.firstPulseDone && well.firstPulseAt !== undefined && t >= well.firstPulseAt) {
          well.firstPulseDone = true;
          pushEvent(frameEvents, {
            time: t,
            kind: 'gravity_pull',
            x: well.x,
            y: well.y,
            source: well.owner,
            damage: 0,
            label: 'GRAVITY I',
          });
          if (inRadius && t >= targetRt.state.invulnUntil) {
            const bonus = consumeEmpoweredBonus(ownerRt);
            const dmg1 = 14 + bonus;
            damageUnit(targetRt, dmg1, t);
            pushEvent(frameEvents, {
              time: t,
              kind: 'hit',
              x: targetRt.state.x,
              y: targetRt.state.y,
              source: well.owner,
              target: targetRt.state.side,
              damage: dmg1,
              label: bonus > 0 ? `-${dmg1}!` : `-${dmg1}`,
            });
          }
        }
        if (!well.secondPulseDone && well.secondPulseAt !== undefined && t >= well.secondPulseAt) {
          well.secondPulseDone = true;
          pushEvent(frameEvents, {
            time: t,
            kind: 'ult_explode',
            x: well.x,
            y: well.y,
            source: well.owner,
            damage: 0,
            label: 'COLLAPSE!',
          });
          if (inRadius && t >= targetRt.state.invulnUntil) {
            const bonus = consumeEmpoweredBonus(ownerRt);
            const dmg2 = 28 + bonus;
            damageUnit(targetRt, dmg2, t);
            applyKnockback(targetRt.state, well.x, well.y, 260);
            pushEvent(frameEvents, {
              time: t,
              kind: 'hit',
              x: targetRt.state.x,
              y: targetRt.state.y,
              source: well.owner,
              target: targetRt.state.side,
              damage: dmg2,
              label: bonus > 0 ? `-${dmg2}!` : `-${dmg2}`,
            });
          }
        }
      }
    }

    // Advance projectiles (honoring chrono_field 0.5x slowdown & boomerang return trajectory)
    for (const proj of projectiles) {
      if (proj.destroyed) continue;
      proj.prevX = proj.x;
      proj.prevY = proj.y;

      const projSlowed = activeChronoFields.some(
        (cf) =>
          cf.owner !== proj.owner &&
          distance(cf, proj) <= cf.radius + proj.radius * 0.5
      );
      const dtFactor = projSlowed ? 0.5 : 1.0;

      if (proj.kind === 'boomerang' && proj.returning) {
        const ownerRt = proj.owner === 'player' ? playerRt : enemyRt;
        const dx = ownerRt.state.x - proj.x;
        const dy = ownerRt.state.y - proj.y;
        const d = Math.hypot(dx, dy);
        const stepDist = SKILLS.boomerang_blade.speed * dtFactor * SIM_DT;
        if (d <= Math.max(14, stepDist + 4) || (proj.returnStartedAt !== undefined && t - proj.returnStartedAt > 1.25)) {
          proj.destroyed = true;
        } else {
          proj.x += (dx / (d || 1)) * stepDist;
          proj.y += (dy / (d || 1)) * stepDist;
        }
      } else {
        proj.localTime = (proj.localTime ?? proj.startTime) + dtFactor * SIM_DT;
        const pos = evaluateTrajectoryAtTime(proj.points, proj.localTime);
        proj.x = pos.x;
        proj.y = pos.y;
        if (proj.localTime >= proj.endTime) {
          if (proj.kind === 'boomerang') {
            proj.returning = true;
            proj.returnStartedAt = t;
            proj.returnOrigin = { x: proj.x, y: proj.y };
            proj.damage = 14;
          } else if (proj.localTime > proj.endTime + 0.04) {
            proj.destroyed = true;
          }
        }
      }
    }

    const activeShields = shields.filter(
      (s) => !s.broken && t >= s.startTime && t <= s.endTime
    );
    const activeDecoys = decoys.filter(
      (d) => !d.triggered && t >= d.plantTime && t <= d.endTime
    );

    // Projectile vs Shield
    for (const proj of projectiles) {
      if (proj.destroyed) continue;
      for (const sh of activeShields) {
        if (sh.owner === proj.owner) continue;
        const d = distPointToPolyline({ x: proj.x, y: proj.y }, sh.points);
        if (d <= proj.radius + 10) {
          proj.destroyed = true;
          pushEvent(frameEvents, {
            time: t,
            kind: 'shield_block',
            x: proj.x,
            y: proj.y,
            source: sh.owner,
            target: proj.owner,
            damage: 0,
            label: 'SHIELD BLOCK!',
          });
          break;
        }
      }
    }

    // Projectile vs Decoy (Smoke Decoy / Mirage Step)
    for (const proj of projectiles) {
      if (proj.destroyed) continue;
      for (const dec of activeDecoys) {
        if (dec.triggered || dec.owner === proj.owner) continue;
        if (distance(dec, proj) <= dec.radius + proj.radius) {
          dec.triggered = true;
          proj.destroyed = true;
          if (dec.kind === 'smoke_decoy') {
            pushEvent(frameEvents, {
              time: t,
              kind: 'decoy_trigger',
              x: dec.x,
              y: dec.y,
              source: dec.owner,
              target: proj.owner,
              damage: 0,
              label: 'SMOKE BLOCK!',
            });
          } else {
            mirageUltBonus[dec.owner] += 15;
            pushEvent(frameEvents, {
              time: t,
              kind: 'shield_block',
              x: dec.x,
              y: dec.y,
              source: dec.owner,
              target: proj.owner,
              damage: 0,
              label: 'MIRAGE! +15%',
            });
          }
          break;
        }
      }
    }

    // Projectile vs Projectile
    for (let i = 0; i < projectiles.length; i++) {
      const a = projectiles[i];
      if (a.destroyed) continue;
      for (let j = i + 1; j < projectiles.length; j++) {
        const b = projectiles[j];
        if (b.destroyed || a.owner === b.owner) continue;
        if (distance(a, b) <= a.radius + b.radius + 4) {
          a.destroyed = true;
          b.destroyed = true;
          pushEvent(frameEvents, {
            time: t,
            kind: 'clash',
            x: (a.x + b.x) / 2,
            y: (a.y + b.y) / 2,
            damage: 0,
            label: 'CLASH!',
          });
        }
      }
    }

    // Projectile vs Unit (parry_stance cannot block ranged projectiles)
    for (const proj of projectiles) {
      if (proj.destroyed) continue;
      const targetRt = proj.owner === 'player' ? enemyRt : playerRt;
      const attackerRt = proj.owner === 'player' ? playerRt : enemyRt;
      const dist = distance(proj, targetRt.state);
      if (dist <= UNIT_RADIUS + proj.radius) {
        if (proj.kind === 'boomerang') {
          const alreadyHitThisLeg = proj.returning ? proj.hitReturn : proj.hitOut;
          if (alreadyHitThisLeg) continue;
          if (t < targetRt.state.invulnUntil) {
            if (proj.returning) proj.hitReturn = true;
            else proj.hitOut = true;
            targetRt.state.empowered = true;
            pushEvent(frameEvents, {
              time: t,
              kind: 'dodge',
              x: targetRt.state.x,
              y: targetRt.state.y,
              target: targetRt.state.side,
              damage: 0,
              label: 'DODGE! +8強化',
            });
          } else {
            if (proj.returning) proj.hitReturn = true;
            else proj.hitOut = true;
            const bonus = consumeEmpoweredBonus(attackerRt);
            const totalDmg = proj.damage + bonus;
            damageUnit(targetRt, totalDmg, t);
            applyKnockback(targetRt.state, proj.prevX, proj.prevY, 95);
            pushEvent(frameEvents, {
              time: t,
              kind: 'hit',
              x: targetRt.state.x,
              y: targetRt.state.y,
              source: attackerRt.state.side,
              target: targetRt.state.side,
              damage: totalDmg,
              label: bonus > 0 ? `-${totalDmg}!` : `-${totalDmg}`,
            });
            if (proj.returning) {
              proj.destroyed = true;
            }
          }
          continue;
        }

        if (t < targetRt.state.invulnUntil) {
          if (!attackerRt.resolvedAttackIds.has(proj.actionId)) {
            attackerRt.resolvedAttackIds.add(proj.actionId);
            targetRt.state.empowered = true;
            pushEvent(frameEvents, {
              time: t,
              kind: 'dodge',
              x: targetRt.state.x,
              y: targetRt.state.y,
              target: targetRt.state.side,
              damage: 0,
              label: 'DODGE! +8強化',
            });
          }
        } else if (!attackerRt.resolvedAttackIds.has(proj.actionId)) {
          proj.destroyed = true;
          attackerRt.resolvedAttackIds.add(proj.actionId);
          const bonus = consumeEmpoweredBonus(attackerRt);
          const totalDmg = proj.damage + bonus;
          damageUnit(targetRt, totalDmg, t);

          if (proj.kind === 'hook') {
            const dx = attackerRt.state.x - targetRt.state.x;
            const dy = attackerRt.state.y - targetRt.state.y;
            const d = Math.hypot(dx, dy) || 1;
            const maxPull = Math.max(0, d - (UNIT_RADIUS * 2 + 12));
            const pullDist = Math.min(maxPull, d * 0.58);
            const pulled = clampToArena(
              {
                x: targetRt.state.x + (dx / d) * pullDist,
                y: targetRt.state.y + (dy / d) * pullDist,
              },
              UNIT_RADIUS
            );
            targetRt.driftX += pulled.x - targetRt.state.x;
            targetRt.driftY += pulled.y - targetRt.state.y;
            targetRt.state.x = pulled.x;
            targetRt.state.y = pulled.y;
            pushEvent(frameEvents, {
              time: t,
              kind: 'hook_pull',
              x: targetRt.state.x,
              y: targetRt.state.y,
              source: attackerRt.state.side,
              target: targetRt.state.side,
              damage: totalDmg,
              label: bonus > 0 ? `HOOK -${totalDmg}!` : `HOOK -${totalDmg}`,
            });
          } else {
            applyKnockback(targetRt.state, proj.prevX, proj.prevY, 130);
            pushEvent(frameEvents, {
              time: t,
              kind: 'hit',
              x: targetRt.state.x,
              y: targetRt.state.y,
              source: attackerRt.state.side,
              target: targetRt.state.side,
              damage: totalDmg,
              label: bonus > 0 ? `-${totalDmg}!` : `-${totalDmg}`,
            });
          }
        }
      }
    }

    // Decoys vs Opposing Unit / Dash
    for (const dec of activeDecoys) {
      if (dec.triggered) continue;
      const targetRt = dec.owner === 'player' ? enemyRt : playerRt;
      const ownerRt = dec.owner === 'player' ? playerRt : enemyRt;
      if (distance(dec, targetRt.state) <= dec.radius + UNIT_RADIUS) {
        const oppDash = getActiveShieldBlockableDash(targetRt, targetRt.actionClock);
        if (dec.kind === 'smoke_decoy') {
          dec.triggered = true;
          if (t < targetRt.state.invulnUntil) {
            targetRt.state.empowered = true;
            pushEvent(frameEvents, {
              time: t,
              kind: 'dodge',
              x: targetRt.state.x,
              y: targetRt.state.y,
              target: targetRt.state.side,
              damage: 0,
              label: 'DODGE! +8強化',
            });
          } else {
            if (oppDash) {
              targetRt.resolvedAttackIds.add(oppDash.id);
              interruptFutureMoves(targetRt, oppDash.id, t);
            }
            targetRt.state.stunnedUntil = Math.max(targetRt.state.stunnedUntil, t + 0.45);
            const bonus = consumeEmpoweredBonus(ownerRt);
            const dmg = dec.damage + bonus;
            damageUnit(targetRt, dmg, t);
            applyKnockback(targetRt.state, dec.x, dec.y, 180);
            pushEvent(frameEvents, {
              time: t,
              kind: 'decoy_trigger',
              x: dec.x,
              y: dec.y,
              source: dec.owner,
              target: targetRt.state.side,
              damage: dmg,
              label: `SMOKE -${dmg}`,
            });
          }
        } else if (dec.kind === 'mirage_step' && oppDash && !targetRt.resolvedAttackIds.has(oppDash.id)) {
          dec.triggered = true;
          targetRt.resolvedAttackIds.add(oppDash.id);
          interruptFutureMoves(targetRt, oppDash.id, t);
          targetRt.state.stunnedUntil = Math.max(targetRt.state.stunnedUntil, t + 0.45);
          applyKnockback(targetRt.state, dec.x, dec.y, 200);
          mirageUltBonus[dec.owner] += 15;
          pushEvent(frameEvents, {
            time: t,
            kind: 'shield_block',
            x: dec.x,
            y: dec.y,
            source: dec.owner,
            target: targetRt.state.side,
            damage: 0,
            label: 'MIRAGE! +15%',
          });
        }
      }
    }

    // Dash / Cross / ULT Slash vs Shield
    for (const rt of [playerRt, enemyRt]) {
      const dash = getActiveShieldBlockableDash(rt, rt.actionClock);
      if (!dash || rt.resolvedAttackIds.has(dash.id)) continue;
      for (const sh of activeShields) {
        if (sh.owner === rt.state.side) continue;
        const d = distPointToPolyline(rt.state, sh.points);
        if (d <= UNIT_RADIUS + 10) {
          if (dash.skillId === 'ult_cross_slash' || dash.skillId === 'ult_twin_phantom') {
            // ULT dashes shatter shields and continue!
            sh.broken = true;
            pushEvent(frameEvents, {
              time: t,
              kind: 'shield_break',
              x: rt.state.x,
              y: rt.state.y,
              source: rt.state.side,
              target: sh.owner,
              damage: 0,
              label: 'SHIELD BREAK!',
            });
          } else {
            rt.resolvedAttackIds.add(dash.id);
            interruptFutureMoves(rt, dash.id, t);
            rt.state.stunnedUntil = t + 0.65;
            const midPt = sh.points[Math.floor(sh.points.length / 2)];
            applyKnockback(rt.state, midPt.x, midPt.y, 260);
            pushEvent(frameEvents, {
              time: t,
              kind: 'shield_block',
              x: rt.state.x,
              y: rt.state.y,
              source: sh.owner,
              target: rt.state.side,
              damage: 0,
              label: 'SHIELD STUN!',
            });
            break;
          }
        }
      }
    }

    // Dash vs Dash Clash
    const pDash = getActiveDashAction(playerRt, playerRt.actionClock);
    const eDash = getActiveDashAction(enemyRt, enemyRt.actionClock);
    if (
      pDash &&
      eDash &&
      !playerRt.resolvedAttackIds.has(pDash.id) &&
      !enemyRt.resolvedAttackIds.has(eDash.id) &&
      distance(playerRt.state, enemyRt.state) <= UNIT_RADIUS * 2 + 10
    ) {
      playerRt.resolvedAttackIds.add(pDash.id);
      enemyRt.resolvedAttackIds.add(eDash.id);
      interruptFutureMoves(playerRt, pDash.id, t);
      interruptFutureMoves(enemyRt, eDash.id, t);
      playerRt.state.stunnedUntil = t + 0.28;
      enemyRt.state.stunnedUntil = t + 0.28;
      const px = playerRt.state.x;
      const py = playerRt.state.y;
      const ex = enemyRt.state.x;
      const ey = enemyRt.state.y;
      applyKnockback(playerRt.state, ex, ey, 220);
      applyKnockback(enemyRt.state, px, py, 220);
      pushEvent(frameEvents, {
        time: t,
        kind: 'clash',
        x: (px + ex) / 2,
        y: (py + ey) / 2,
        damage: 0,
        label: 'CLASH!',
      });
    }

    // Dash / ULT Slash vs Unit
    for (const [attackerRt, targetRt] of [
      [playerRt, enemyRt],
      [enemyRt, playerRt],
    ] as [UnitRuntime, UnitRuntime][]) {
      const dash = getActiveDashAction(attackerRt, attackerRt.actionClock);
      if (!dash || attackerRt.resolvedAttackIds.has(dash.id)) continue;
      const hitRadius =
        dash.skillId === 'ult_cross_slash'
          ? SKILLS.ult_cross_slash.radius
          : dash.skillId === 'ult_twin_phantom'
            ? SKILLS.ult_twin_phantom.radius
            : SKILLS.dash_slash.radius;
      if (distance(attackerRt.state, targetRt.state) <= UNIT_RADIUS + hitRadius) {
        attackerRt.resolvedAttackIds.add(dash.id);
        if (t < targetRt.state.invulnUntil) {
          targetRt.state.empowered = true;
          pushEvent(frameEvents, {
            time: t,
            kind: 'dodge',
            x: targetRt.state.x,
            y: targetRt.state.y,
            target: targetRt.state.side,
            damage: 0,
            label: 'DODGE! +8強化',
          });
        } else if (
          t < targetRt.state.parryingUntil &&
          dash.skillId !== 'ult_cross_slash' &&
          dash.skillId !== 'ult_twin_phantom'
        ) {
          interruptFutureMoves(attackerRt, dash.id, t);
          attackerRt.state.stunnedUntil = t + 0.5;
          const counterDmg = SKILLS.parry_stance.damage;
          damageUnit(attackerRt, counterDmg, t);
          applyKnockback(
            attackerRt.state,
            targetRt.state.x,
            targetRt.state.y,
            280
          );
          pushEvent(frameEvents, {
            time: t,
            kind: 'parry',
            x: targetRt.state.x,
            y: targetRt.state.y,
            source: targetRt.state.side,
            target: attackerRt.state.side,
            damage: counterDmg,
            label: `PARRY! -${counterDmg}`,
          });
        } else {
          const baseDmg =
            dash.skillId === 'ult_cross_slash'
              ? 16
              : dash.skillId === 'ult_twin_phantom'
                ? 20
                : SKILLS.dash_slash.damage;
          const bonus = consumeEmpoweredBonus(attackerRt);
          const dmg = baseDmg + bonus;
          damageUnit(targetRt, dmg, t);
          applyKnockback(
            targetRt.state,
            attackerRt.state.x,
            attackerRt.state.y,
            170
          );
          pushEvent(frameEvents, {
            time: t,
            kind: 'hit',
            x: targetRt.state.x,
            y: targetRt.state.y,
            source: attackerRt.state.side,
            target: targetRt.state.side,
            damage: dmg,
            label: bonus > 0 ? `-${dmg}!` : `-${dmg}`,
          });
        }
      }
    }

    // ULT Twin Phantom mirrored slasher update & collisions
    for (const ph of phantoms) {
      if (ph.finished || t < ph.startTime) continue;
      const prevX = ph.x;
      const prevY = ph.y;
      const nextPos = evaluateTrajectoryAtTime(ph.points, t);
      ph.x = nextPos.x;
      ph.y = nextPos.y;
      if (Math.hypot(ph.x - prevX, ph.y - prevY) > 0.2) {
        ph.angle = Math.atan2(ph.y - prevY, ph.x - prevX);
      }

      for (const sh of activeShields) {
        if (sh.owner === ph.owner) continue;
        if (distPointToPolyline(ph, sh.points) <= UNIT_RADIUS + 10) {
          sh.broken = true;
          pushEvent(frameEvents, {
            time: t,
            kind: 'shield_break',
            x: ph.x,
            y: ph.y,
            source: ph.owner,
            target: sh.owner,
            damage: 0,
            label: 'PHANTOM BREAK!',
          });
        }
      }

      if (!ph.hitDealt) {
        const targetRt = ph.owner === 'player' ? enemyRt : playerRt;
        const ownerRt = ph.owner === 'player' ? playerRt : enemyRt;
        if (distance(ph, targetRt.state) <= UNIT_RADIUS + ph.radius) {
          ph.hitDealt = true;
          if (t < targetRt.state.invulnUntil) {
            targetRt.state.empowered = true;
            pushEvent(frameEvents, {
              time: t,
              kind: 'dodge',
              x: targetRt.state.x,
              y: targetRt.state.y,
              target: targetRt.state.side,
              damage: 0,
              label: 'DODGE! +8強化',
            });
          } else {
            const bonus = consumeEmpoweredBonus(ownerRt);
            const totalDmg = ph.damage + bonus;
            damageUnit(targetRt, totalDmg, t);
            applyKnockback(targetRt.state, ph.x, ph.y, 185);
            pushEvent(frameEvents, {
              time: t,
              kind: 'ult_explode',
              x: targetRt.state.x,
              y: targetRt.state.y,
              source: ph.owner,
              target: targetRt.state.side,
              damage: totalDmg,
              label: bonus > 0 ? `幻影 -${totalDmg}!` : `幻影 -${totalDmg}`,
            });
          }
        }
      }

      if (t >= ph.endTime) {
        ph.finished = true;
      }
    }

    // Delayed ULT Cross Slash Rift Explosion
    for (const rift of rifts) {
      if (rift.detonated) continue;
      if (t >= rift.detonateTime) {
        rift.detonated = true;
        const mid = rift.points[Math.floor(rift.points.length / 2)];
        pushEvent(frameEvents, {
          time: t,
          kind: 'ult_explode',
          x: mid.x,
          y: mid.y,
          source: rift.owner,
          damage: 0,
          label: '空間断絶!',
        });

        const targetRt = rift.owner === 'player' ? enemyRt : playerRt;
        const ownerRt = rift.owner === 'player' ? playerRt : enemyRt;
        const d = distPointToPolyline(targetRt.state, rift.points);
        if (d <= rift.radius + UNIT_RADIUS * 0.6) {
          if (t < targetRt.state.invulnUntil) {
            targetRt.state.empowered = true;
            pushEvent(frameEvents, {
              time: t,
              kind: 'dodge',
              x: targetRt.state.x,
              y: targetRt.state.y,
              target: targetRt.state.side,
              damage: 0,
              label: 'DODGE! +8強化',
            });
          } else {
            const bonus = consumeEmpoweredBonus(ownerRt);
            const totalDmg = rift.damage + bonus;
            damageUnit(targetRt, totalDmg, t);
            applyKnockback(targetRt.state, mid.x, mid.y, 240);
            pushEvent(frameEvents, {
              time: t,
              kind: 'hit',
              x: targetRt.state.x,
              y: targetRt.state.y,
              source: rift.owner,
              target: targetRt.state.side,
              damage: totalDmg,
              label: bonus > 0 ? `-${totalDmg}!` : `-${totalDmg}`,
            });
          }
        }
      }
    }

    // Meteor Trap & ULT Arc Nova Detonation
    for (const trap of traps) {
      if (trap.detonated) continue;
      if (t >= trap.detonateTime) {
        trap.detonated = true;
        pushEvent(frameEvents, {
          time: t,
          kind: trap.isUlt ? 'ult_explode' : 'trap_explode',
          x: trap.x,
          y: trap.y,
          source: trap.owner,
          damage: 0,
          label: trap.isUlt ? 'ARC NOVA!' : 'METEOR!',
        });

        const targetRt = trap.owner === 'player' ? enemyRt : playerRt;
        const ownerRt = trap.owner === 'player' ? playerRt : enemyRt;
        const d = distance(trap, targetRt.state);
        if (d <= trap.radius + UNIT_RADIUS * 0.5) {
          if (t < targetRt.state.invulnUntil) {
            targetRt.state.empowered = true;
            pushEvent(frameEvents, {
              time: t,
              kind: 'dodge',
              x: targetRt.state.x,
              y: targetRt.state.y,
              target: targetRt.state.side,
              damage: 0,
              label: 'DODGE! +8強化',
            });
          } else {
            const bonus = consumeEmpoweredBonus(ownerRt);
            const totalDmg = trap.damage + bonus;
            damageUnit(targetRt, totalDmg, t);
            applyKnockback(
              targetRt.state,
              trap.x,
              trap.y,
              trap.isUlt ? 280 : 200
            );
            pushEvent(frameEvents, {
              time: t,
              kind: 'hit',
              x: targetRt.state.x,
              y: targetRt.state.y,
              source: trap.owner,
              target: targetRt.state.side,
              damage: totalDmg,
              label: bonus > 0 ? `-${totalDmg}!` : `-${totalDmg}`,
            });
          }
        }
      }
    }

    frames.push({
      time: t,
      player: cloneUnit(playerRt.state),
      enemy: cloneUnit(enemyRt.state),
      projectiles: projectiles
        .filter((p) => !p.destroyed)
        .map((p) => ({ ...p })),
      traps: traps.map((tr) => ({ ...tr })),
      gravityWells: activeGravityWells.map((w) => ({ ...w })),
      rifts: rifts.map((rf) => ({ ...rf })),
      shields: activeShields.map((s) => ({ ...s })),
      decoys: activeDecoys.filter((d) => !d.triggered).map((d) => ({ ...d })),
      chronoFields: activeChronoFields.map((c) => ({ ...c })),
      phantoms: phantoms
        .filter((ph) => !ph.finished && t >= ph.startTime)
        .map((ph) => ({ ...ph })),
      events: frameEvents,
    });
  }

  // End-of-turn Safe Zone Ring Check
  let playerRingBurn = 0;
  let enemyRingBurn = 0;

  const checkRingBurn = (rt: UnitRuntime): number => {
    const distFromCenter = distance(rt.state, ARENA_CENTER);
    if (distFromCenter > safeRadius) {
      rt.state.hp = Math.max(0, rt.state.hp - RING_BURN_DAMAGE);
      const dx = rt.state.x - ARENA_CENTER.x;
      const dy = rt.state.y - ARENA_CENTER.y;
      const ratio = (safeRadius - UNIT_RADIUS - 4) / (distFromCenter || 1);
      rt.state.x = ARENA_CENTER.x + dx * ratio;
      rt.state.y = ARENA_CENTER.y + dy * ratio;
      allEvents.push({
        id: `ev_${eventSeq++}`,
        time: RESOLUTION_DURATION,
        kind: 'ring_burn',
        x: rt.state.x,
        y: rt.state.y,
        target: rt.state.side,
        damage: RING_BURN_DAMAGE,
        label: `RING -${RING_BURN_DAMAGE}`,
      });
      return RING_BURN_DAMAGE;
    }
    return 0;
  };

  playerRingBurn = checkRingBurn(playerRt);
  enemyRingBurn = checkRingBurn(enemyRt);

  const playerReserveBonus = computeReserveUltBonus(params.playerActions);
  const enemyReserveBonus = computeReserveUltBonus(params.enemyActions);

  // Calculate ULT charge gains for each side
  const calcUltGain = (side: ActorSide): number => {
    const actions = side === 'player' ? params.playerActions : params.enemyActions;
    const usedUlt = actions.some((a) => SKILLS[a.skillId]?.isUlt);
    if (usedUlt) return 0; // turn that casts ULT doesn't refill immediately

    let gain =
      18 +
      (side === 'player' ? playerReserveBonus : enemyReserveBonus) +
      mirageUltBonus[side];
    for (const ev of allEvents) {
      if (ev.source === side && ev.damage > 0) {
        gain += Math.round(ev.damage * 1.1);
      }
      if (ev.target === side && ev.damage > 0) {
        gain += Math.round(ev.damage * 1.35);
      }
      if (
        (ev.kind === 'parry' && ev.source === side) ||
        (ev.kind === 'shield_block' && ev.source === side) ||
        (ev.kind === 'decoy_trigger' && ev.source === side) ||
        ev.kind === 'clash'
      ) {
        gain += 18;
      }
      if (ev.kind === 'dodge' && ev.target === side) {
        gain += 30;
      }
    }
    return Math.min(MAX_ULT_CHARGE, gain);
  };

  let winner: ActorSide | 'draw' | null = null;
  if (playerRt.state.hp <= 0 && enemyRt.state.hp <= 0) {
    winner = 'draw';
  } else if (enemyRt.state.hp <= 0) {
    winner = 'player';
  } else if (playerRt.state.hp <= 0) {
    winner = 'enemy';
  }

  const clearTurnStatus = (u: UnitState): UnitState => ({
    ...u,
    stunnedUntil: -1,
    invulnUntil: -1,
    parryingUntil: -1,
    recoveringUntil: -1,
    hitFlashUntil: -1,
    knockbackVx: 0,
    knockbackVy: 0,
    slowed: false,
  });

  return {
    frames,
    events: allEvents,
    finalPlayer: clearTurnStatus(playerRt.state),
    finalEnemy: clearTurnStatus(enemyRt.state),
    playerRingBurn,
    enemyRingBurn,
    playerReserveBonus,
    enemyReserveBonus,
    playerUltGain: calcUltGain('player'),
    enemyUltGain: calcUltGain('enemy'),
    winner,
  };
}

export function createInitialUnits(): { player: UnitState; enemy: UnitState } {
  return {
    player: {
      side: 'player',
      x: ARENA_CENTER.x,
      y: ARENA_CENTER.y + 135,
      hp: MAX_HP,
      maxHp: MAX_HP,
      angle: -Math.PI / 2,
      stunnedUntil: -1,
      invulnUntil: -1,
      parryingUntil: -1,
      recoveringUntil: -1,
      empowered: false,
      hitFlashUntil: -1,
      knockbackVx: 0,
      knockbackVy: 0,
    },
    enemy: {
      side: 'enemy',
      x: ARENA_CENTER.x,
      y: ARENA_CENTER.y - 135,
      hp: MAX_HP,
      maxHp: MAX_HP,
      angle: Math.PI / 2,
      stunnedUntil: -1,
      invulnUntil: -1,
      parryingUntil: -1,
      recoveringUntil: -1,
      empowered: false,
      hitFlashUntil: -1,
      knockbackVx: 0,
      knockbackVy: 0,
    },
  };
}
