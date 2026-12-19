// M1 战斗核心全量接入测试：装备三槽 / 复活 / 驱妖结界 / Boss 掉落 / 敏捷含鞋具
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Battle } from '../src/core/battle.ts';
import { makeRNG } from '../src/core/rng.ts';
import { canEquip, learnInitialSkills, makeEnemyUnit, makePartyUnit, recomputeEquips } from '../src/core/progression.ts';
import { agilityOf, atkOf, defOf } from '../src/core/formulas.ts';
import { characters, enemyDefs, equips, items, skills } from '../src/game/data.ts';
import type { Inventory } from '../src/core/types.ts';

test('装备三槽面板重算：攻/防/敏全部来自装备', () => {
  const u = makePartyUnit(characters.nezha, 12, equips);
  assert.equal(atkOf(u), 58 + 25);
  assert.equal(defOf(u), 40 + 10);
  u.equips = { weapon: 'huojianqiang', armor: 'huntianling', shoes: 'fenghuolun' };
  recomputeEquips(u, equips);
  assert.equal(atkOf(u), 58 + 60);
  assert.equal(defOf(u), 40 + 45);
  assert.equal(agilityOf(u), 30 + 18);
  // 卸下武器
  u.equips = { armor: 'huntianling', shoes: 'fenghuolun' };
  recomputeEquips(u, equips);
  assert.equal(atkOf(u), 58);
});

test('装备角色/槽位限制：小龙女不能用火尖枪，风火轮不能放武器槽', () => {
  assert.equal(canEquip(equips.huojianqiang, 'nezha', 'weapon'), true);
  assert.equal(canEquip(equips.huojianqiang, 'longnv', 'weapon'), false);
  assert.equal(canEquip(equips.fenghuolun, 'nezha', 'weapon'), false);
  assert.equal(canEquip(equips.fenghuolun, 'nezha', 'shoes'), true);
});

test('鞋具敏捷计入出手顺序：风火轮哪吒(48)先于夜叉(32)', () => {
  const nezha = makePartyUnit(characters.nezha, 12, equips);
  nezha.equips = { ...nezha.equips, shoes: 'fenghuolun' };
  recomputeEquips(nezha, equips);
  const yecha = makeEnemyUnit(enemyDefs.yecha);
  const battle = new Battle([nezha], [yecha], makeRNG(1), { skills, items, enemyDefs, inventory: {} });
  const step = battle.advance();
  assert.equal(step.actor?.uid, nezha.uid);
  assert.ok(!step.events.some((e) => e.t === 'msg' && e.text.includes('巡海夜叉发起攻击')));
});

test('复活术：死亡同伴以半数体力复活', () => {
  const longnv = makePartyUnit(characters.longnv, 57, equips);
  learnInitialSkills(longnv, skills);
  assert.ok(longnv.skills.includes('fuhuo'));
  const nezha = makePartyUnit(characters.nezha, 15, equips);
  nezha.status = 'dead';
  nezha.hp = 0;
  const battle = new Battle([nezha, longnv], [makeEnemyUnit(enemyDefs.haizu)], makeRNG(5), {
    skills, items, enemyDefs, inventory: {},
  });
  let s = battle.advance();
  while (!s.actor || s.actor.uid !== longnv.uid) {
    if (s.done) break;
    if (s.actor) battle.playerAct(s.actor.uid, { type: 'defend' });
    s = battle.advance();
  }
  const r = battle.playerAct(longnv.uid, { type: 'skill', skillId: 'fuhuo', targetUid: nezha.uid });
  assert.ok(r.events.some((e) => e.t === 'cure' && e.uid === nezha.uid));
  assert.equal(nezha.status, 'none');
  assert.equal(nezha.hp, Math.floor(nezha.base.hp / 2));
});

test('驱妖术：发出 ward 事件（大地图不遇敌由主控消费）', () => {
  const longnv = makePartyUnit(characters.longnv, 30, equips);
  learnInitialSkills(longnv, skills);
  const battle = new Battle([longnv], [makeEnemyUnit(enemyDefs.haizu)], makeRNG(5), {
    skills, items, enemyDefs, inventory: {},
  });
  let s = battle.advance();
  while (!s.actor) s = battle.advance();
  const r = battle.playerAct(s.actor!.uid, { type: 'skill', skillId: 'quyao' });
  assert.ok(r.events.some((e) => e.t === 'ward'));
});

test('Boss 掉落：胜利事件含混天绫/洛神衫', () => {
  const party = [makePartyUnit(characters.nezha, 20, equips), makePartyUnit(characters.longnv, 20, equips)];
  party.forEach((u) => learnInitialSkills(u, skills));
  const boss = makeEnemyUnit(enemyDefs.donghai_longwang);
  const inventory: Inventory = { dinghaizhu: 1, jinchuangyao: 9 };
  const battle = new Battle(party, [boss], makeRNG(42), { skills, items, enemyDefs, inventory });
  const drops: string[] = [];
  let guard = 0;
  for (;;) {
    const s = battle.advance();
    for (const e of s.events) if (e.t === 'drop') drops.push(e.itemId);
    if (s.done) { assert.equal(s.done, 'won'); break; }
    if (s.actor) {
      const target = battle.alive('enemy')[0];
      const act = target.shieldItem && inventory.dinghaizhu
        ? { type: 'item' as const, itemId: 'dinghaizhu', targetUid: target.uid }
        : { type: 'attack' as const, targetUid: target.uid };
      const r = battle.playerAct(s.actor.uid, act);
      for (const e of r.events) if (e.t === 'drop') drops.push(e.itemId);
      if (r.done) { assert.equal(r.done, 'won'); break; }
    }
    if (++guard > 300) throw new Error('too long');
  }
  assert.deepEqual(drops.sort(), ['huntianling', 'luoshenshan']);
});
