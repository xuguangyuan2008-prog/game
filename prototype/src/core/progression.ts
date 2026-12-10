// 角色工厂与自动成长（原版无手动加点，见调研·七.1）

import type { BattleEvent, CharacterDef, EnemyDef, SkillDef, Unit } from './types.ts';
import { expNeed } from './formulas.ts';

let uidSeq = 0;
export const resetUid = () => { uidSeq = 0; };

export function makePartyUnit(def: CharacterDef, level = def.joinLevel): Unit {
  const lv = level - def.joinLevel;
  const stats = {
    hp: def.base.hp + def.growth.hp * lv,
    mp: def.base.mp + def.growth.mp * lv,
    strength: def.base.strength + def.growth.strength * lv,
    agility: def.base.agility + def.growth.agility * lv,
    constitution: def.base.constitution + def.growth.constitution * lv,
    spirit: def.base.spirit + def.growth.spirit * lv,
  };
  return {
    uid: `p${++uidSeq}_${def.id}`,
    defId: def.id,
    name: def.name,
    side: 'party',
    level,
    exp: 0,
    base: stats,
    hp: stats.hp,
    mp: stats.mp,
    atkBonus: def.weapon.atk,
    defBonus: def.armor.def,
    status: 'none',
    skills: [],
    defending: false,
    growth: def.growth,
    skillSet: def.skillSet,
    color: def.color,
  };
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
