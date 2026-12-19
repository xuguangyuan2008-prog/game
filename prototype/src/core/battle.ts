// 回合制战斗状态机 —— 复刻调研·六 的规则：
//   敏捷决定出手顺序；异常状态互斥；石化不获得经验；
//   Boss 秘宝破盾（未破盾伤害×1%）；防御减伤；错乱攻半受倍；
//   中毒回合末扣血；昏睡跳过行动可自愈；Boss 战禁逃。

import type {
  BattleEvent, BattlePhase, EnemyDef, Inventory, ItemDef,
  PlayerAction, SkillDef, StepResult, Unit,
} from './types.ts';
import type { RNG } from './rng.ts';
import {
  agilityOf, applyDamageMods, enemySkillPower, fleeChance, physicalBase, skillPower,
} from './formulas.ts';
import { gainExp } from './progression.ts';

export interface BattleDeps {
  skills: Record<string, SkillDef>;
  items: Record<string, ItemDef>;
  enemyDefs: Record<string, EnemyDef>;
  inventory: Inventory;
}

export class Battle {
  units: Unit[];
  round = 0;
  phase: BattlePhase = 'running';
  canFlee: boolean;
  private queue: string[] = [];
  private rng: RNG;
  private deps: BattleDeps;

  constructor(
    party: Unit[],
    enemies: Unit[],
    rng: RNG,
    deps: BattleDeps,
    opts: { canFlee?: boolean } = {},
  ) {
    this.rng = rng;
    this.deps = deps;
    this.units = [...party, ...enemies];
    this.canFlee = opts.canFlee ?? !enemies.some((e) => e.isBoss);
  }

  unit(uid: string): Unit | undefined {
    return this.units.find((u) => u.uid === uid);
  }

  alive(side: 'party' | 'enemy'): Unit[] {
    return this.units.filter((u) => u.side === side && u.status !== 'dead');
  }

  /** 只读查询接下来的行动顺位（含当前行动者 + 本回合余队 + 下一回合按敏捷排序） */
  upcomingOrder(activeUid?: string | null, limit = 5): Unit[] {
    if (limit <= 0) return [];
    const out: Unit[] = [];
    if (activeUid) {
      const active = this.unit(activeUid);
      if (active && active.status !== 'dead') out.push(active);
    }
    for (const uid of this.queue) {
      if (out.length >= limit) return out;
      const u = this.unit(uid);
      if (u && u.status !== 'dead') out.push(u);
    }
    const nextRound = this.units
      .filter((u) => u.status !== 'dead')
      .sort((a, b) => agilityOf(b) - agilityOf(a) || (a.side === 'party' ? -1 : 1));
    if (nextRound.length === 0) return out;
    let idx = 0;
    while (out.length < limit) {
      out.push(nextRound[idx % nextRound.length]);
      idx += 1;
    }
    return out;
  }

  /** 推进到下一个需要玩家输入的我方单位；敌方自动行动；回合末结算异常状态 */
  advance(): StepResult {
    const events: BattleEvent[] = [];
    if (this.phase !== 'running') return { events, done: this.phase };
    for (;;) {
      if (this.queue.length === 0) {
        if (this.round > 0) {
          events.push(...this.roundEndTicks());
          const done = this.checkOutcome(events);
          if (done) return { events, done };
        }
        this.round += 1;
        this.queue = this.units
          .filter((u) => u.status !== 'dead')
          .sort((a, b) => agilityOf(b) - agilityOf(a) || (a.side === 'party' ? -1 : 1))
          .map((u) => u.uid);
      }
      const uid = this.queue.shift()!;
      const u = this.unit(uid);
      if (!u || u.status === 'dead') continue;
      u.defending = false;
      if (u.status === 'stone') {
        events.push({ t: 'msg', text: `${u.name}石化中，无法行动！` });
        continue;
      }
      if (u.status === 'sleep') {
        if (this.rng.chance(0.35)) {
          u.status = 'none';
          events.push({ t: 'cure', uid: u.uid }, { t: 'msg', text: `${u.name}醒来了！` });
        } else {
          events.push({ t: 'msg', text: `${u.name}昏昏沉睡……` });
          continue;
        }
      }
      if (u.side === 'enemy') {
        events.push(...this.enemyAct(u));
        const done = this.checkOutcome(events);
        if (done) return { events, done };
        continue;
      }
      return { events, actor: u };
    }
  }

  /** 玩家提交指令 */
  playerAct(uid: string, action: PlayerAction): StepResult {
    const events: BattleEvent[] = [];
    const u = this.unit(uid);
    if (!u || this.phase !== 'running') return { events, done: this.phase };

    switch (action.type) {
      case 'attack': {
        const target = action.targetUid ? this.unit(action.targetUid) : undefined;
        if (!target || target.side !== 'enemy' || target.status === 'dead') break;
        events.push({ t: 'msg', text: `${u.name}发起攻击！` });
        const raw = physicalBase(u, target, this.rng);
        this.dealDamage(events, u, target, raw);
        break;
      }
      case 'skill': {
        const sd = action.skillId ? this.deps.skills[action.skillId] : undefined;
        if (!sd || !u.skills.includes(sd.id) || u.mp < sd.mp) {
          events.push({ t: 'msg', text: '法力不足！' });
          break;
        }
        u.mp -= sd.mp;
        events.push({ t: 'mp', uid: u.uid, amount: -sd.mp }, { t: 'msg', text: `${u.name}施展【${sd.name}】！` });
        if (sd.kind === 'damage') {
          const targets = sd.target === 'allEnemies' ? this.alive('enemy') : [this.unit(action.targetUid!)].filter((x): x is Unit => !!x && x.status !== 'dead');
          const power = skillPower(sd, u.level, this.rng);
          for (const t of targets) this.dealDamage(events, u, t, power);
        } else if (sd.kind === 'heal') {
          const targets = sd.target === 'allAllies' ? this.alive('party') : [this.unit(action.targetUid ?? u.uid)].filter((x): x is Unit => !!x && x.status !== 'dead');
          const power = skillPower(sd, u.level, this.rng);
          for (const t of targets) this.heal(events, t, power);
        } else if (sd.kind === 'cure' && sd.cures) {
          const t = this.unit(action.targetUid ?? u.uid);
          if (sd.cures === 'dead') {
            if (t && t.status === 'dead') {
              t.status = 'none';
              t.hp = Math.max(1, Math.floor(t.base.hp / 2));
              events.push({ t: 'cure', uid: t.uid }, { t: 'heal', uid: t.uid, amount: t.hp }, { t: 'msg', text: `${t.name}被复活了！` });
            } else events.push({ t: 'msg', text: '没有效果。' });
          } else if (t && t.status === sd.cures) {
            t.status = 'none';
            events.push({ t: 'cure', uid: t.uid }, { t: 'msg', text: `${t.name}的${statusName(sd.cures)}解除了！` });
          } else {
            events.push({ t: 'msg', text: '没有效果。' });
          }
        } else if (sd.kind === 'buff' && sd.effect === 'ward') {
          events.push({ t: 'ward' }, { t: 'msg', text: `${u.name}布下驱妖结界，短期内妖魔不敢靠近！` });
        }
        break;
      }
      case 'item': {
        const it = action.itemId ? this.deps.items[action.itemId] : undefined;
        if (!it || !it.battleUse || (this.deps.inventory[it.id] ?? 0) <= 0) {
          events.push({ t: 'msg', text: '没有该物品！' });
          break;
        }
        events.push({ t: 'msg', text: `${u.name}使用了【${it.name}】！` });
        if (it.kind === 'treasure') {
          const t = action.targetUid ? this.unit(action.targetUid) : undefined;
          if (t && t.shieldItem === it.id) {
            t.shieldItem = undefined;
            events.push({ t: 'shieldBreak', uid: t.uid }, { t: 'msg', text: `【${it.name}】神光迸发，${t.name}的护罩破碎了！` });
          } else {
            events.push({ t: 'msg', text: '似乎没有效果……' });
          }
        } else if (it.kind === 'heal') {
          const t = this.unit(action.targetUid ?? u.uid);
          if (t && t.status !== 'dead') this.heal(events, t, it.power ?? 0);
        } else if (it.kind === 'mp') {
          const t = this.unit(action.targetUid ?? u.uid);
          if (t && t.status !== 'dead') {
            const real = Math.min(it.mpPower ?? 0, t.base.mp - t.mp);
            t.mp += real;
            events.push({ t: 'mp', uid: t.uid, amount: real }, { t: 'msg', text: `${t.name}回复了 ${real} 点法力！` });
          }
        } else if (it.kind === 'cure' && (it.cures || it.curesAll)) {
          const t = this.unit(action.targetUid ?? u.uid);
          const list = it.curesAll ?? (it.cures ? [it.cures] : []);
          if (t && list.includes(t.status)) {
            const old = t.status;
            t.status = 'none';
            events.push({ t: 'cure', uid: t.uid }, { t: 'msg', text: `${t.name}的${statusName(old)}解除了！` });
          } else {
            events.push({ t: 'msg', text: '没有效果。' });
          }
        }
        if (!it.keyItem) {
          this.deps.inventory[it.id] = (this.deps.inventory[it.id] ?? 1) - 1;
        }
        break;
      }
      case 'defend': {
        u.defending = true;
        events.push({ t: 'msg', text: `${u.name}摆出防御架势。` });
        break;
      }
      case 'flee': {
        if (!this.canFlee) {
          events.push({ t: 'msg', text: '无法从这场战斗中逃脱！' });
          break;
        }
        if (this.rng.chance(fleeChance(this.alive('party'), this.alive('enemy')))) {
          this.phase = 'fled';
          events.push({ t: 'msg', text: '成功脱离了战斗！' }, { t: 'fled' });
          return { events, done: this.phase };
        }
        events.push({ t: 'msg', text: '逃跑失败！' });
        break;
      }
    }
    const done = this.checkOutcome(events);
    return done ? { events, done } : { events };
  }

  // ---- 内部 ----

  private dealDamage(events: BattleEvent[], attacker: Unit | null, target: Unit, raw: number): void {
    const dmg = applyDamageMods(raw, attacker, target);
    target.hp = Math.max(0, target.hp - dmg);
    events.push({ t: 'damage', uid: target.uid, amount: dmg });
    if (target.shieldItem) {
      events.push({ t: 'msg', text: `${target.name}的护罩抵消了绝大部分伤害！` });
    }
    if (target.hp <= 0 && target.status !== 'dead') {
      target.status = 'dead';
      events.push({ t: 'death', uid: target.uid }, { t: 'msg', text: `${target.name}倒下了！` });
    }
  }

  private heal(events: BattleEvent[], target: Unit, amount: number): void {
    const real = Math.min(amount, target.base.hp - target.hp);
    target.hp += real;
    events.push({ t: 'heal', uid: target.uid, amount: real });
  }

  /** 异常状态互斥：已有异常（或死亡）时免疫新异常 */
  private inflict(events: BattleEvent[], target: Unit, status: Unit['status']): void {
    if (target.status !== 'none') return;
    target.status = status;
    events.push({ t: 'status', uid: target.uid, status }, { t: 'msg', text: `${target.name}陷入${statusName(status)}状态！` });
  }

  private enemyAct(u: Unit): BattleEvent[] {
    const events: BattleEvent[] = [];
    const def = this.deps.enemyDefs[u.defId];
    const party = this.alive('party');
    if (party.length === 0) return events;
    const skill = def?.skill;
    if (skill && this.round > 0 && this.round % skill.everyNRounds === 0) {
      events.push({ t: 'msg', text: `${u.name}施展【${skill.name}】！` });
      const power = enemySkillPower(skill.power, u.level, this.rng);
      const targets = skill.target === 'allParty' ? party : [party[this.rng.int(0, party.length - 1)]];
      for (const t of targets) {
        this.dealDamage(events, u, t, power);
        if (skill.inflicts && this.rng.chance(skill.inflicts.chance)) this.inflict(events, t, skill.inflicts.status);
      }
      return events;
    }
    const target = party[this.rng.int(0, party.length - 1)];
    events.push({ t: 'msg', text: `${u.name}发起攻击！` });
    this.dealDamage(events, u, target, physicalBase(u, target, this.rng));
    if (def?.attackInflicts && this.rng.chance(def.attackInflicts.chance)) {
      this.inflict(events, target, def.attackInflicts.status);
    }
    return events;
  }

  private roundEndTicks(): BattleEvent[] {
    const events: BattleEvent[] = [];
    for (const u of this.units) {
      if (u.status === 'poison') {
        const dmg = Math.max(1, Math.floor(u.base.hp * 0.05));
        u.hp = Math.max(0, u.hp - dmg);
        events.push({ t: 'damage', uid: u.uid, amount: dmg }, { t: 'msg', text: `${u.name}受到毒素侵蚀！` });
        if (u.hp <= 0) {
          u.status = 'dead';
          events.push({ t: 'death', uid: u.uid }, { t: 'msg', text: `${u.name}倒下了！` });
        }
      } else if (u.status === 'confusion' && this.rng.chance(0.25)) {
        u.status = 'none';
        events.push({ t: 'cure', uid: u.uid }, { t: 'msg', text: `${u.name}恢复了神智！` });
      }
    }
    return events;
  }

  private checkOutcome(events: BattleEvent[]): BattlePhase | null {
    if (this.alive('enemy').length === 0) {
      this.phase = 'won';
      const enemies = this.units.filter((u) => u.side === 'enemy');
      const exp = enemies.reduce((s, e) => s + (this.deps.enemyDefs[e.defId]?.exp ?? 0), 0);
      const gold = enemies.reduce((s, e) => s + (this.deps.enemyDefs[e.defId]?.gold ?? 0), 0);
      events.push({ t: 'msg', text: '战斗胜利！' });
      for (const e of enemies) {
        for (const d of this.deps.enemyDefs[e.defId]?.drops ?? []) events.push({ t: 'drop', itemId: d });
      }
      for (const p of this.units.filter((u) => u.side === 'party')) {
        events.push(...gainExp(p, exp, this.deps.skills));
      }
      events.push({ t: 'win', gold });
      return this.phase;
    }
    const party = this.alive('party');
    // 全员死亡或石化 → 战败（石化无法行动且不可恢复于战斗中）
    if (party.length === 0 || party.every((u) => u.status === 'stone')) {
      this.phase = 'lost';
      events.push({ t: 'msg', text: '全军覆没……' }, { t: 'lose' });
      return this.phase;
    }
    return null;
  }
}

export function statusName(s: string): string {
  return ({ poison: '中毒', confusion: '错乱', sleep: '昏睡', stone: '石化', dead: '死亡' } as Record<string, string>)[s] ?? s;
}
