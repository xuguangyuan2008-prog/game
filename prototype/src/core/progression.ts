// 角色工厂与自动成长（原版无手动加点，见调研·七.1）

import type { BattleEvent, CharacterDef, EnemyDef, EquipDef, EquipSlot, SkillDef, Unit } from './types.ts';
import { expNeed } from './formulas.ts';

let uidSeq = 0;
export const resetUid = () => { uidSeq = 0; };

/** 装备面板重算：攻/防/敏加成全部来自三槽装备 */
export function recomputeEquips(u: Unit, table: Record<string, EquipDef>): void {
  let atk = 0, def = 0, agi = 0;
  for (const id of Object.values(u.equips ?? {})) {
    const e = id ? table[id] : undefined;
    if (!e) continue;
    atk += e.atk ?? 0;
    def += e.def ?? 0;
    agi += e.agi ?? 0;
  }
  u.atkBonus = atk;
  u.defBonus = def;
  u.agiBonus = agi;
}

/** 角色/槽位限制校验 */
export function canEquip(e: EquipDef, charId: string, slot: EquipSlot): boolean {
  return e.slot === slot && (!e.forChar || e.forChar.includes(charId));
}

export function makePartyUnit(def: CharacterDef, level = def.joinLevel, equips: Record<string, EquipDef> = {}): Unit {
  const lv = level - def.joinLevel;
  const stats = {
    hp: def.base.hp + def.growth.hp * lv,
    mp: def.base.mp + def.growth.mp * lv,
    strength: def.base.strength + def.growth.strength * lv,
    agility: def.base.agility + def.growth.agility * lv,
    constitution: def.base.constitution + def.growth.constitution * lv,
    spirit: def.base.spirit + def.growth.spirit * lv,
  };
  const u: Unit = {
    uid: `p${++uidSeq}_${def.id}`,
    defId: def.id,
    name: def.name,
    side: 'party',
    level,
    exp: 0,
    base: stats,
    hp: stats.hp,
    mp: stats.mp,
    atkBonus: 0,
    defBonus: 0,
    agiBonus: 0,
    equips: { ...def.initialEquips },
    status: 'none',
    skills: [],
    defending: false,
    growth: def.growth,
    skillSet: def.skillSet,
    color: def.color,
  };
  recomputeEquips(u, equips);
  return u;
}

export function makeEnemyUnit(def: EnemyDef, index = 0): Unit {
  return {
    uid: `e${++uidSeq}_${def.id}_${index}`,
    defId: def.id,
    name: def.name,
    side: 'enemy',
    level: def.level,
    exp: 0,
    base: { ...def.stats },
    hp: def.stats.hp,
    mp: def.stats.mp,
    atkBonus: 0,
    defBonus: 0,
    agiBonus: 0,
    status: 'none',
    skills: [],
    shieldItem: def.shieldItem,
    isBoss: def.isBoss,
    defending: false,
    color: def.color,
  };
}

/** 获得经验并自动升级：属性按 growth 成长、按等级习得法术。石化/死亡者不获得经验（调研·六.3） */
export function gainExp(u: Unit, amount: number, skillDefs: Record<string, SkillDef>): BattleEvent[] {
  const events: BattleEvent[] = [];
  if (u.status === 'dead' || u.status === 'stone' || !u.growth) return events;
  u.exp += amount;
  events.push({ t: 'exp', uid: u.uid, amount });
  while (u.level < 80 && u.exp >= expNeed(u.level)) {
    u.exp -= expNeed(u.level);
    u.level += 1;
    const g = u.growth;
    const oldMaxHp = u.base.hp;
    const oldMaxMp = u.base.mp;
    u.base.hp += g.hp;
    u.base.mp += g.mp;
    u.base.strength += g.strength;
    u.base.agility += g.agility;
    u.base.constitution += g.constitution;
    u.base.spirit += g.spirit;
    // 升级回复增量部分（经典手感）
    u.hp = Math.min(u.base.hp, u.hp + (u.base.hp - oldMaxHp));
    u.mp = Math.min(u.base.mp, u.mp + (u.base.mp - oldMaxMp));
    const learned: string[] = [];
    for (const sid of u.skillSet ?? []) {
      const sd = skillDefs[sid];
      if (sd && sd.learnLevel <= u.level && !u.skills.includes(sid)) {
        u.skills.push(sid);
        learned.push(sd.name);
      }
    }
    events.push({ t: 'levelUp', uid: u.uid, level: u.level, learned });
  }
  return events;
}

/** 初始习得（入队时按当前等级补齐） */
export function learnInitialSkills(u: Unit, skillDefs: Record<string, SkillDef>): void {
  for (const sid of u.skillSet ?? []) {
    const sd = skillDefs[sid];
    if (sd && sd.learnLevel <= u.level && !u.skills.includes(sid)) u.skills.push(sid);
  }
}
