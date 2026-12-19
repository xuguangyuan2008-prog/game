// 伤害/治疗公式 —— 集中管理、纯函数、可单测
// 依据：docs/nes-fengshenbang-research.md · 六/七
//   力量→攻击 1:1，体能→防御 1:1
//   错乱：输出减半、承伤翻倍；防御：承伤减半；护盾：伤害×1%（保底1）
//   法术效果 = base + perLevel × 施法者等级

import type { RNG } from './rng.ts';
import type { SkillDef, Unit } from './types.ts';

export const atkOf = (u: Unit): number => u.base.strength + u.atkBonus;
export const defOf = (u: Unit): number => u.base.constitution + u.defBonus;
export const agilityOf = (u: Unit): number => u.base.agility + u.agiBonus;

/** 物理基础伤害：(攻-防)×随机(0.9~1.1)，攻防倒挂时保底削韧伤害 */
export function physicalBase(attacker: Unit, target: Unit, rng: RNG): number {
  const atk = atkOf(attacker);
  const def = defOf(target);
  const raw = atk - def > 0 ? (atk - def) * (0.9 + rng.next() * 0.2) : atk * 0.05;
  return Math.max(1, Math.round(raw));
}

/** 法术效果值：base + perLevel × Lv，再乘随机波动 */
export function skillPower(def: SkillDef, level: number, rng: RNG): number {
  if (!def.power) return 0;
  return Math.max(1, Math.round((def.power.base + def.power.perLevel * level) * (0.9 + rng.next() * 0.2)));
}

/** 敌方技能伤害（不受防御减免，与调研中法术口径一致） */
export function enemySkillPower(power: { base: number; perLevel: number }, level: number, rng: RNG): number {
  return Math.max(1, Math.round((power.base + power.perLevel * level) * (0.9 + rng.next() * 0.2)));
}

/** 统一伤害修正：错乱(攻方×0.5 / 守方×2)、防御×0.5、护盾×0.01 */
export function applyDamageMods(amount: number, attacker: Unit | null, target: Unit): number {
  let v = amount;
  if (attacker && attacker.status === 'confusion') v *= 0.5;
  if (target.status === 'confusion') v *= 2;
  if (target.defending) v *= 0.5;
  if (target.shieldItem) v *= 0.01;
  return Math.max(1, Math.round(v));
}

/** 升级所需经验（M0 占位曲线，M1 再按原版手感调平衡） */
export const expNeed = (level: number): number => 40 + 12 * level;

/** 逃跑成功率：基础50%，按双方平均敏捷差修正，Boss 战禁逃 */
export function fleeChance(party: Unit[], enemies: Unit[]): number {
  const avg = (us: Unit[]) => us.reduce((s, u) => s + agilityOf(u), 0) / Math.max(1, us.length);
  const c = 0.5 + (avg(party) - avg(enemies)) * 0.01;
  return Math.min(0.9, Math.max(0.25, c));
}
