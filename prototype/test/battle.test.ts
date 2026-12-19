import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Battle } from '../src/core/battle.ts';
import { makeRNG } from '../src/core/rng.ts';
import { gainExp, learnInitialSkills, makeEnemyUnit, makePartyUnit } from '../src/core/progression.ts';
import { characters, enemyDefs, equips, items, skills } from '../src/game/data.ts';
import type { Inventory, Unit } from '../src/core/types.ts';

function setup(opts: { boss?: boolean; inventory?: Inventory; seed?: number } = {}) {
  const nezha = makePartyUnit(characters.nezha, 15, equips);
  const longnv = makePartyUnit(characters.longnv, 15, equips);
  learnInitialSkills(nezha, skills);
  learnInitialSkills(longnv, skills);
  const party = [nezha, longnv];
  const enemies = opts.boss
    ? [makeEnemyUnit(enemyDefs.donghai_longwang)]
    : [makeEnemyUnit(enemyDefs.haizu)];
  const inventory: Inventory = opts.inventory ?? { jinchuangyao: 4, jieducao: 2 };
  const battle = new Battle(party, enemies, makeRNG(opts.seed ?? 42), {
    skills, items, enemyDefs, inventory,
  });
  return { battle, party, enemies, inventory };
}

test('敏捷决定出手顺序：夜叉(32)先于哪吒(30)', () => {
  const nezha = makePartyUnit(characters.nezha, characters.nezha.joinLevel, equips); // agi 30
  const yecha = makeEnemyUnit(enemyDefs.yecha); // agi 32
  const battle = new Battle([nezha], [yecha], makeRNG(1), { skills, items, enemyDefs, inventory: {} });
  const step = battle.advance();
  // 敌方先自动行动，随后才轮到我方输入
  assert.ok(step.events.some((e) => e.t === 'msg' && e.text.includes('巡海夜叉发起攻击')));
  assert.equal(step.actor?.uid, nezha.uid);
});

test('Boss 护盾：未破盾伤害×1%，使用定海珠后正常', () => {
  const { battle, party, enemies } = setup({ boss: true, inventory: { dinghaizhu: 1 } });
  const boss = enemies[0];
  // 推进到我方行动
  let step = battle.advance();
  while (!step.actor) step = battle.advance();
  const actor = step.actor;
  const before = boss.hp;
  const r1 = battle.playerAct(actor.uid, { type: 'attack', targetUid: boss.uid });
  const dmg1 = r1.events.find((e) => e.t === 'damage');
  assert.ok(dmg1 && dmg1.t === 'damage' && dmg1.amount <= 2, `shielded dmg=${dmg1?.amount}`);
  assert.ok(boss.shieldItem === 'dinghaizhu');
  // 使用秘宝
  const r2 = battle.playerAct(actor.uid, { type: 'item', itemId: 'dinghaizhu', targetUid: boss.uid });
  assert.ok(r2.events.some((e) => e.t === 'shieldBreak'));
  assert.equal(boss.shieldItem, undefined);
  // 推进到下一个我方行动者再攻击
  let s = battle.advance();
  while (!s.actor) s = battle.advance();
  const r3 = battle.playerAct(s.actor!.uid, { type: 'attack', targetUid: boss.uid });
  const dmg3 = r3.events.find((e) => e.t === 'damage');
  assert.ok(dmg3 && dmg3.t === 'damage' && dmg3.amount > 5, `unshielded dmg=${dmg3?.amount}`);
  assert.ok(boss.hp < before);
  assert.equal(party.length, 2);
});

test('秘宝为关键道具：使用后不消耗', () => {
  const { battle, inventory } = setup({ boss: true, inventory: { dinghaizhu: 1 } });
  let step = battle.advance();
  while (!step.actor) step = battle.advance();
  const boss = battle.units.find((u) => u.side === 'enemy')!;
  battle.playerAct(step.actor!.uid, { type: 'item', itemId: 'dinghaizhu', targetUid: boss.uid });
  assert.equal(inventory.dinghaizhu, 1);
});

test('异常状态互斥：已中毒者免疫昏睡', () => {
  const { battle, party } = setup();
  party[0].status = 'poison';
  // 强制敌方攻击必附加昏睡
  const deps = {
    skills, items,
    enemyDefs: { haizu: { ...enemyDefs.haizu, attackInflicts: { status: 'sleep' as const, chance: 1 } } },
    inventory: {},
  };
  const b2 = new Battle(party, [makeEnemyUnit(enemyDefs.haizu)], makeRNG(3), deps);
  // 让夜叉卒多打几回合
  for (let i = 0; i < 6; i++) {
    const s = b2.advance();
    if (s.done) break;
    if (s.actor) b2.playerAct(s.actor.uid, { type: 'defend' });
  }
  assert.equal(party[0].status === 'poison' || party[0].status === 'dead', true);
});

test('石化单位跳过行动，且战后不获得经验', () => {
  const { battle, party } = setup();
  party[1].status = 'stone';
  const expBefore = party[1].exp;
  let guard = 0;
  for (;;) {
    const s = battle.advance();
    if (s.done) {
      assert.equal(s.done, 'won');
      break;
    }
    if (s.actor) {
      assert.notEqual(s.actor.uid, party[1].uid, '石化者不应获得行动权');
      const enemy = battle.alive('enemy')[0];
      battle.playerAct(s.actor.uid, { type: 'attack', targetUid: enemy.uid });
    }
    if (++guard > 100) throw new Error('battle too long');
  }
  assert.equal(party[1].exp, expBefore);
  assert.ok(party[0].exp > 0);
});

test('中毒在回合末扣血（最大体力5%）', () => {
  const { battle, party } = setup();
  const u = party[0];
  u.status = 'poison';
  const hpBefore = u.hp;
  // 双方都防御，推进到第2回合触发结算
  for (let i = 0; i < 4; i++) {
    const s = battle.advance();
    if (s.done) break;
    if (s.actor) battle.playerAct(s.actor.uid, { type: 'defend' });
    if (u.hp < hpBefore) break;
  }
  assert.ok(u.hp <= hpBefore - Math.max(1, Math.floor(u.base.hp * 0.05)));
});

test('Boss 战禁止逃跑', () => {
  const { battle } = setup({ boss: true });
  assert.equal(battle.canFlee, false);
  let s = battle.advance();
  while (!s.actor) s = battle.advance();
  const r = battle.playerAct(s.actor!.uid, { type: 'flee' });
  assert.ok(r.events.some((e) => e.t === 'msg' && e.text.includes('无法')));
  assert.equal(battle.phase, 'running');
});

test('升级自动成长并按等级习得法术（小龙女 Lv15 会还原术）', () => {
  const u = makePartyUnit(characters.longnv, 12, equips);
  learnInitialSkills(u, skills);
  assert.ok(u.skills.includes('tishen'));
  assert.ok(!u.skills.includes('huanyuan'));
  const oldStr = u.base.strength;
  gainExp(u, 10000, skills); // 连升多级
  assert.ok(u.level > 15);
  assert.ok(u.base.strength > oldStr);
  assert.ok(u.skills.includes('huanyuan'));
  assert.ok(u.skills.includes('raohun'));
});

test('普通战斗胜利结算经验与银两', () => {
  const { battle } = setup();
  let gold = 0;
  let guard = 0;
  const scan = (evs: import('../src/core/types.ts').BattleEvent[]) => {
    const win = evs.find((e) => e.t === 'win');
    if (win && win.t === 'win') gold = win.gold;
  };
  for (;;) {
    const s = battle.advance();
    scan(s.events);
    if (s.done) { assert.equal(s.done, 'won'); break; }
    if (s.actor) {
      const r = battle.playerAct(s.actor.uid, { type: 'attack', targetUid: battle.alive('enemy')[0].uid });
      scan(r.events);
      if (r.done) { assert.equal(r.done, 'won'); break; }
    }
    if (++guard > 100) throw new Error('too long');
  }
  assert.equal(gold, enemyDefs.haizu.gold);
});
