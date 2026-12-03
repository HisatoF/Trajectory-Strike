export type CoreSkillId =
  | 'dash_slash'
  | 'slash_wave'
  | 'dash_cross'
  | 'boomerang_blade'
  | 'anchor_hook'
  | 'step_evade'
  | 'mirage_step'
  | 'energy_shield'
  | 'meteor_trap'
  | 'parry_stance'
  | 'gravity_well'
  | 'shockwave'
  | 'smoke_decoy'
  | 'chrono_field';

export type UltSkillId =
  | 'ult_cross_slash'
  | 'ult_arc_nova'
  | 'ult_gravity_collapse'
  | 'ult_twin_phantom';

export type SkillId = CoreSkillId | UltSkillId;

export type SkillInputType = 'swipe' | 'tap';

export type SkillCategory = 'attack' | 'defense' | 'ult';

export type OpponentMode =
  | 'tactical'
  | 'counter_shield'
  | 'rush_trap'
  | 'dummy'
  | 'local_pvp';

export type CpuDifficulty = 'easy' | 'normal' | 'hard';

export type LocalPlotStage = 'p1_plot' | 'handoff' | 'p2_plot';

export type GameScreenState = 'title' | 'playing' | 'paused' | 'gameover';

export type TurnPhase = 'plot' | 'resolving';

export interface Vec2 {
  x: number;
  y: number;
}

export interface TrajectoryPoint {
  x: number;
  y: number;
  t: number; // absolute time within 0.0 .. 3.0 resolution window
}

export interface SkillDef {
  id: SkillId;
  name: string;
  shortName: string;
  inputType: SkillInputType;
  category: SkillCategory;
  gestureHint: string;
  apCost: number;
  inkPerPx: number; // 0 for tap or ULT skills
  minLength: number;
  maxLength: number;
  speed: number; // logical px per second
  damage: number;
  windup: number; // startup delay before active hitbox (seconds)
  activeDuration: number; // fixed duration for traps, shields, parries, rifts
  timelineAdvance: number; // minimum time added before next sequential skill
  radius: number;
  description: string;
  tacticalRole: string;
  accentColor: string;
  isUlt?: boolean;
}

export interface PlottedAction {
  id: string;
  skillId: SkillId;
  type: SkillInputType;
  points: TrajectoryPoint[];
  startTime: number;
  waitBefore: number; // intentional delay inserted before this action starts
  duration: number;
  timelineAdvance: number;
  inkCost: number;
  pathLength: number;
}

export type ActorSide = 'player' | 'enemy';

export interface UnitState {
  side: ActorSide;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  angle: number;
  stunnedUntil: number;
  invulnUntil: number;
  parryingUntil: number;
  recoveringUntil: number;
  empowered: boolean;
  hitFlashUntil: number;
  knockbackVx: number;
  knockbackVy: number;
  slowed?: boolean;
}

export type ProjectileKind = 'slash_wave' | 'boomerang' | 'hook';

export interface ActiveProjectile {
  id: string;
  kind?: ProjectileKind;
  owner: ActorSide;
  actionId: string;
  points: TrajectoryPoint[];
  startTime: number;
  endTime: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  radius: number;
  damage: number;
  destroyed: boolean;
  localTime?: number;
  returning?: boolean;
  returnStartedAt?: number;
  returnOrigin?: Vec2;
  hitOut?: boolean;
  hitReturn?: boolean;
}

export interface ActiveTrap {
  id: string;
  owner: ActorSide;
  x: number;
  y: number;
  plantTime: number;
  detonateTime: number;
  radius: number;
  damage: number;
  detonated: boolean;
  isUlt?: boolean;
}

export interface ActiveGravityWell {
  id: string;
  owner: ActorSide;
  x: number;
  y: number;
  plantTime: number;
  endTime: number;
  radius: number;
  damage: number;
  triggered: boolean;
  isUlt?: boolean;
  firstPulseAt?: number;
  firstPulseDone?: boolean;
  secondPulseAt?: number;
  secondPulseDone?: boolean;
}

export interface ActiveRift {
  id: string;
  owner: ActorSide;
  points: TrajectoryPoint[];
  plantTime: number;
  detonateTime: number;
  radius: number;
  damage: number;
  detonated: boolean;
}

export interface ActiveShield {
  id: string;
  owner: ActorSide;
  points: TrajectoryPoint[];
  startTime: number;
  endTime: number;
  broken?: boolean;
}

export interface ActiveDecoy {
  id: string;
  kind: 'smoke_decoy' | 'mirage_step';
  owner: ActorSide;
  x: number;
  y: number;
  plantTime: number;
  endTime: number;
  radius: number;
  damage: number;
  triggered: boolean;
}

export interface ActiveChronoField {
  id: string;
  owner: ActorSide;
  x: number;
  y: number;
  plantTime: number;
  endTime: number;
  radius: number;
}

export interface ActivePhantomSlasher {
  id: string;
  owner: ActorSide;
  actionId: string;
  points: TrajectoryPoint[];
  startTime: number;
  endTime: number;
  x: number;
  y: number;
  angle: number;
  radius: number;
  damage: number;
  hitDealt: boolean;
  finished: boolean;
}

export type CombatEventKind =
  | 'hit'
  | 'clash'
  | 'parry'
  | 'shield_block'
  | 'shield_break'
  | 'dodge'
  | 'trap_explode'
  | 'gravity_pull'
  | 'shockwave_burst'
  | 'cross_slash_burst'
  | 'decoy_trigger'
  | 'chrono_deploy'
  | 'hook_pull'
  | 'ult_explode'
  | 'ring_burn';

export interface CombatEvent {
  id: string;
  time: number;
  kind: CombatEventKind;
  x: number;
  y: number;
  target?: ActorSide;
  source?: ActorSide;
  damage: number;
  label: string;
}

export interface SimulationFrame {
  time: number;
  player: UnitState;
  enemy: UnitState;
  projectiles: ActiveProjectile[];
  traps: ActiveTrap[];
  gravityWells: ActiveGravityWell[];
  rifts: ActiveRift[];
  shields: ActiveShield[];
  decoys: ActiveDecoy[];
  chronoFields: ActiveChronoField[];
  phantoms: ActivePhantomSlasher[];
  events: CombatEvent[];
}

export interface TurnResult {
  frames: SimulationFrame[];
  events: CombatEvent[];
  finalPlayer: UnitState;
  finalEnemy: UnitState;
  playerRingBurn: number;
  enemyRingBurn: number;
  playerReserveBonus: number;
  enemyReserveBonus: number;
  playerUltGain: number;
  enemyUltGain: number;
  winner: ActorSide | 'draw' | null;
}

export interface MatchStats {
  turnsPlayed: number;
  damageDealt: number;
  damageTaken: number;
  clashes: number;
  parries: number;
  dodges: number;
  ultsUsed: number;
  winner: ActorSide | 'draw';
  badges?: string[];
  gauntletStage?: number;
  gauntletTotal?: number;
}

export interface PuzzleDef {
  id: string;
  title: string;
  badge: string;
  goalSummary: string;
  hint: string;
  playerLoadout: CoreSkillId[];
  playerUltId: UltSkillId;
  playerUltCharge: number;
  playerStart: UnitState;
  enemyStart: UnitState;
  enemyActions: PlottedAction[];
}

