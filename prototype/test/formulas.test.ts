import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyDamageMods, expNeed, fleeChance, physicalBase, skillPower } from '../src/core/formulas.ts';
import { makeRNG } from '../src/core/rng.ts';
import { makeEnemyUnit, makePartyUnit } from '../src/core/progression.ts';
import { characters, enemyDefs, equips, skills } from '../src/game/data.ts';

test('法术公式与调研表一致：提神术 17+3×Lv', () => {
  const rng = makeRNG(42);
  const def = skills.tishen;
  // 波动区间 ±10%
  for (let i = 0; i < 50; i++) {
    const v = skillPower(def, 15, rng);
    assert.ok(v >= Math.round(62 * 0.9) && v <= Math.round(62 * 1.1), `got ${v}`);
  }
});

test('摄魂术 680+20×Lv（Lv43 基准 1540）', () => {
  const rng = makeRNG(1);
  const v = skillPower(skills.shehun, 43, rng);
  assert.ok(v >= 1386 && v <= 1694);
});

test('物理伤害 = (攻-防)×波动，力量1:1攻击 体能1:1防御', () => {
  const rng = makeRNG(7);
  const a = makePartyUnit(characters.nezha, characters.nezha.joinLevel, equips); // str58+25=83
  const e = makeEnemyUnit(enemyDefs.haizu); // con22
  const v = physicalBase(a, e, rng);
  assert.ok(v >= Math.round(61 * 0.9) && v <= Math.round(61 * 1.1));
});

test('错乱：输出减半、承伤翻倍；防御减半；护盾×1%保底1', () => {
  const a = makePartyUnit(characters.nezha, characters.nezha.joinLevel, equips);
  const t = makeEnemyUnit(enemyDefs.donghai_longwang);
  assert.equal(applyDamageMods(100, a, t), 1); // 护盾
  t.shieldItem = undefined;
  assert.equal(applyDamageMods(100, a, t), 100);
  t.defending = true;
  assert.equal(applyDamageMods(100, a, t), 50);
  t.defending = false;
  t.status = 'confusion';
  assert.equal(applyDamageMods(100, a, t), 200);
  a.status = 'confusion';
  assert.equal(applyDamageMods(100, a, t), 100); // 0.5×2
});

test('经验曲线与逃跑率边界', () => {
  assert.equal(expNeed(12), 184);
  const p = [makePartyUnit(characters.nezha, characters.nezha.joinLevel, equips)];
  const e = [makeEnemyUnit(enemyDefs.donghai_longwang)];
  const c = fleeChance(p, e);
  assert.ok(c >= 0.25 && c <= 0.9);
});
