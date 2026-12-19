// 核心类型定义 —— 与 docs/nes-fengshenbang-research.md 的调研字段一一对应

export type Side = 'party' | 'enemy';
export type Dir = 'up' | 'down' | 'left' | 'right';

/** 异常状态：除死亡外互相免疫（互斥），见调研·六.3 */
export type Status = 'none' | 'poison' | 'confusion' | 'sleep' | 'stone' | 'dead';

/** 六维属性：体力/法力/力量/敏捷/体能/精神 */
export interface BaseStats {
  hp: number;
  mp: number;
  strength: number;
  agility: number;
  constitution: number;
  spirit: number;
}

export type SkillTarget = 'enemy' | 'allEnemies' | 'ally' | 'allAllies' | 'self';
export type SkillKind = 'damage' | 'heal' | 'cure' | 'buff';

export interface SkillDef {
  id: string;
  name: string;
  learnLevel: number;
  mp: number;
  target: SkillTarget;
  kind: SkillKind;
  /** 效果公式：base + perLevel × 施法者等级（调研·六.4） */
  power?: { base: number; perLevel: number };
  cures?: Status;
  /** buff 类效果：ward=大地图不遇敌步数 */
  effect?: 'ward';
  desc: string;
}

export type ItemKind = 'heal' | 'mp' | 'cure' | 'treasure';

/** 装备三槽：武器/防具/鞋具坐骑（调研·七.3） */
export type EquipSlot = 'weapon' | 'armor' | 'shoes';

export interface EquipDef {
  id: string;
  name: string;
  slot: EquipSlot;
  atk?: number;
  def?: number;
  agi?: number;
  /** 限定角色 id；空为通用 */
  forChar?: string[];
  price?: number;
  desc: string;
}

export interface ItemDef {
  id: string;
  name: string;
  kind: ItemKind;
  power?: number;
  mpPower?: number;
  cures?: Status;
  curesAll?: Status[];
  battleUse: boolean;
  /** 秘宝为关键道具，使用后不消耗 */
  keyItem?: boolean;
  price?: number;
  desc: string;
}

export interface EnemySkill {
  name: string;
  /** 每 N 回合使用一次（从第 N 回合起） */
  everyNRounds: number;
  target: 'party' | 'allParty';
  power: { base: number; perLevel: number };
  inflicts?: { status: Status; chance: number };
}

export interface EnemyDef {
  id: string;
  name: string;
  level: number;
  stats: BaseStats;
  exp: number;
  gold: number;
  /** 护盾：战斗中必须使用对应秘宝才能造成有效伤害（调研·六.2） */
  shieldItem?: string;
  isBoss?: boolean;
  skill?: EnemySkill;
  attackInflicts?: { status: Status; chance: number };
  /** 胜利掉落装备 id */
  drops?: string[];
  color: string;
}

export interface CharacterDef {
  id: string;
  name: string;
  joinLevel: number;
  base: BaseStats;
  /** 每级自动成长值（原版为自动成长，无手动加点，见调研·七.1） */
  growth: BaseStats;
  skillSet: string[];
  /** 初始装备 id（三槽） */
  initialEquips: Partial<Record<EquipSlot, string>>;
  color: string;
}

/** 战斗/地图共用的单位运行时状态 */
export interface Unit {
  uid: string;
  defId: string;
  name: string;
  side: Side;
  level: number;
  exp: number;
  /** 当前等级下的面板上限 */
  base: BaseStats;
  hp: number;
  mp: number;
  atkBonus: number;
  defBonus: number;
  agiBonus: number;
  /** 仅我方：三槽装备 id */
  equips?: Partial<Record<EquipSlot, string>>;
  status: Status;
  skills: string[];
  /** 仅敌方 Boss：未破除的护盾秘宝 id */
  shieldItem?: string;
  isBoss?: boolean;
  defending: boolean;
  /** 仅我方：升级成长与法术习得表 */
  growth?: BaseStats;
  skillSet?: string[];
  color: string;
}

export type Inventory = Record<string, number>;

export type BattleEvent =
  | { t: 'msg'; text: string }
  | { t: 'damage'; uid: string; amount: number }
  | { t: 'heal'; uid: string; amount: number }
  | { t: 'mp'; uid: string; amount: number }
  | { t: 'status'; uid: string; status: Status }
  | { t: 'cure'; uid: string }
  | { t: 'death'; uid: string }
  | { t: 'shieldBreak'; uid: string }
  | { t: 'ward' }
  | { t: 'drop'; itemId: string }
  | { t: 'exp'; uid: string; amount: number }
  | { t: 'levelUp'; uid: string; level: number; learned: string[] }
  | { t: 'win'; gold: number }
  | { t: 'lose' }
  | { t: 'fled' };

export interface PlayerAction {
  type: 'attack' | 'skill' | 'item' | 'defend' | 'flee';
  skillId?: string;
  itemId?: string;
  targetUid?: string;
}

export type BattlePhase = 'running' | 'won' | 'lost' | 'fled';

export interface StepResult {
  events: BattleEvent[];
  /** 需要玩家输入的我方单位 */
  actor?: Unit;
  done?: BattlePhase;
}
