// 自动战斗模拟：验证 M0 核心循环可通关、秘宝机制不可绕过
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Battle } from '../src/core/battle.ts';
import { makeRNG } from '../src/core/rng.ts';
import { learnInitialSkills, makeEnemyUnit, makePartyUnit } from '../src/core/progression.ts';
import { characters, enemyDefs, equips, items, skills } from '../src/game/data.ts';
import type { Inventory, PlayerAction, Unit } from '../src/core/types.ts';

function policy(battle: Battle, actor: Unit, inventory: Inventory): PlayerAction {
  const boss = battle.alive('enemy').find((e) => e.isBoss) ?? battle.alive('enemy')[0];
  // 1) 有护盾先破盾
  if (boss?.shieldItem && (inventory[boss.shieldItem] ?? 0) > 0) {
    return { type: 'item', itemId: boss.shieldItem, targetUid: boss.uid };
  }
  // 2) 队友血量告急 → 奶
  const hurt = battle.alive('party').filter((u) => u.hp < u.base.hp * 0.45).sort((a, b) => a.hp / a.base.hp - b.hp / b.base.hp)[0];
  if (hurt && actor.skills.includes('tishen') && actor.mp >= 3) {
    return { type: 'skill', skillId: 'tishen', targetUid: hurt.uid };
  }
  if (hurt && (inventory.jinchuangyao ?? 0) > 0) {
    return { type: 'item', itemId: 'jinchuangyao', targetUid: hurt.uid };
  }
  // 3) 输出
  return { type: 'attack', targetUid: boss.uid };
}

function runBoss(seed: number, inventory: Inventory, maxRounds = 80) {
  const party = [makePartyUnit(characters.nezha, 15, equips), makePartyUnit(characters.longnv, 15, equips)];
  party.forEach((u) => learnInitialSkills(u, skills));
  const boss = makeEnemyUnit(enemyDefs.donghai_longwang);
  const battle = new Battle(party, [boss], makeRNG(seed), { skills, items, enemyDefs, inventory });
  let guard = 0;
  for (;;) {
    const s = battle.advance();
    if (s.done) return { phase: s.done, rounds: battle.round, party, boss };
    if (s.actor) {
      const r = battle.playerAct(s.actor.uid, policy(battle, s.actor, inventory));
      if (r.done) return { phase: r.done, rounds: battle.round, party, boss };
    }
    if (battle.round > maxRounds) return { phase: 'timeout' as const, rounds: battle.round, party, boss };
    if (++guard > 5000) throw new Error('runaway');
  }
}

test('带定海珠：多种子下均可在 80 回合内击败东海龙王', () => {
  for (const seed of [1, 7, 42, 99, 2024]) {
    const r = runBoss(seed, { dinghaizhu: 1, jinchuangyao: 6, jieducao: 2 });
    assert.equal(r.phase, 'won', `seed=${seed} phase=${r.phase} rounds=${r.rounds} bossHp=${r.boss.hp}`);
    assert.ok(r.party.some((u) => u.exp > 0), '应获得经验');
  }
});

test('无定海珠：护盾不可绕过（80 回合内无法取胜）', () => {
  for (const seed of [1, 7, 42]) {
    const r = runBoss(seed, { jinchuangyao: 6, jieducao: 2 });
    assert.notEqual(r.phase, 'won', `seed=${seed} 竟然破盾取胜了？`);
  }
});
