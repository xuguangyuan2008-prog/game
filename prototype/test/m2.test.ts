// M2 世界/剧情/商店/多槽存档/大地图法术道具 单元测试
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveDialogNode, visibleChoices } from '../src/core/dialog.ts';
import { buyGoods, castFieldSkill, sellGoods, useFieldItem, type Wallet } from '../src/core/world.ts';
import {
  hasAnySave, LEGACY_SAVE_KEY, listSaveMetas, migrateV1IfNeeded, readSaveSlot, writeSaveSlot,
  type StorageLike,
} from '../src/core/save.ts';
import { Battle } from '../src/core/battle.ts';
import { makeRNG } from '../src/core/rng.ts';
import { learnInitialSkills, makeEnemyUnit, makePartyUnit } from '../src/core/progression.ts';
import { characters, dialogTrees, enemyDefs, equips, items, maps, shops, skills } from '../src/game/data.ts';
import type { Inventory } from '../src/core/types.ts';

function memStore(): StorageLike {
  const m = new Map<string, string>();
  return {
    storageGet: (k) => m.get(k) ?? null,
    storageSet: (k, v) => { m.set(k, v); },
  };
}

test('地图数据完整性：尺寸匹配、warp 目标可通行且不形成死循环、引用均存在', () => {
  const blocked = new Set(['#', '~', '=']);
  for (const [id, m] of Object.entries(maps)) {
    assert.equal(m.rows.length, m.h, `${id} rows height mismatch`);
    m.rows.forEach((row, y) => assert.equal(row.length, m.w, `${id} row ${y} width mismatch`));
    for (const [key, w] of Object.entries(m.warps)) {
      const [x, y] = key.split(',').map(Number);
      assert.ok(!blocked.has(m.rows[y][x]), `${id} warp ${key} blocked`);
      const dest = maps[w.toMap];
      assert.ok(dest, `${id} warp dest map ${w.toMap} missing`);
      assert.ok(!blocked.has(dest.rows[w.toY][w.toX]), `${id} warp dest ${w.toMap}(${w.toX},${w.toY}) blocked`);
      assert.ok(!dest.warps[`${w.toX},${w.toY}`], `${id} warp dest overlaps another warp`);
      if (w.lockedDialog) assert.ok(dialogTrees[w.lockedDialog], `${w.lockedDialog} missing`);
    }
    for (const [key, ev] of Object.entries(m.events)) {
      const [x, y] = key.split(',').map(Number);
      assert.ok(!blocked.has(m.rows[y][x]), `${id} event ${key} blocked`);
      if (ev.dialogId) assert.ok(dialogTrees[ev.dialogId], `${id} dialogId ${ev.dialogId} missing`);
      if (ev.afterWinDialog) assert.ok(dialogTrees[ev.afterWinDialog], `${ev.afterWinDialog} missing`);
      if (ev.lockedDialog) assert.ok(dialogTrees[ev.lockedDialog], `${ev.lockedDialog} missing`);
      if (ev.shopId) assert.ok(shops[ev.shopId], `${ev.shopId} missing`);
      if (ev.enemy) assert.ok(enemyDefs[ev.enemy], `${ev.enemy} missing`);
      if (ev.item) assert.ok(items[ev.item] || equips[ev.item], `${ev.item} missing`);
    }
  }
});

test('对话树条件分支与选项过滤', () => {
  const r0 = resolveDialogNode(dialogTrees, 'elder_root', {});
  assert.equal(r0?.id, 'elder_first');

  const r1 = resolveDialogNode(dialogTrees, 'elder_root', { elderGift: true });
  assert.equal(r1?.id, 'elder_repeat');

  const r2 = resolveDialogNode(dialogTrees, 'elder_root', { elderGift: true, aobingDefeated: true });
  assert.equal(r2?.id, 'elder_mid');

  const r3 = resolveDialogNode(dialogTrees, 'elder_root', { bossDefeated: true });
  assert.equal(r3?.id, 'elder_after');

  const ch = visibleChoices({
    text: 't',
    choices: [
      { label: 'a', flag: 'f1' },
      { label: 'b', flag: 'f1', negate: true },
      { label: 'c' },
    ],
  }, { f1: true });
  assert.deepEqual(ch.map((x) => x.label), ['a', 'c']);
});

test('商店买卖：扣款入包、银两不足、半价卖出、秘宝禁卖', () => {
  const wallet: Wallet = { gold: 100, inventory: { dinghaizhu: 1 }, equipBag: {} };
  const buy1 = buyGoods(wallet, 'item', 'jinchuangyao', items, equips);
  assert.equal(buy1.ok, true);
  assert.equal(wallet.gold, 70);
  assert.equal(wallet.inventory.jinchuangyao, 1);

  const buyPoor = buyGoods(wallet, 'equip', 'huojianqiang', items, equips);
  assert.equal(buyPoor.ok, false);
  assert.equal(wallet.gold, 70);

  const sellKey = sellGoods(wallet, 'item', 'dinghaizhu', items, equips);
  assert.equal(sellKey.ok, false);
  assert.equal(wallet.inventory.dinghaizhu, 1);

  const sellPotion = sellGoods(wallet, 'item', 'jinchuangyao', items, equips);
  assert.equal(sellPotion.ok, true);
  assert.equal(wallet.gold, 85); // 70 + floor(30 * 0.5)
  assert.equal(wallet.inventory.jinchuangyao, undefined);

  wallet.equipBag.tiejiayi = 1;
  const sellEq = sellGoods(wallet, 'equip', 'tiejiayi', items, equips);
  assert.equal(sellEq.ok, true);
  assert.equal(wallet.gold, 175); // 85 + 90
});

test('大地图道具与法术：回血/回蓝/解错乱/提神术/驱妖结界', () => {
  const nezha = makePartyUnit(characters.nezha, 12, equips);
  const longnv = makePartyUnit(characters.longnv, 30, equips);
  learnInitialSkills(longnv, skills);

  nezha.hp = 100;
  nezha.status = 'confusion';
  const inv: Inventory = { jinchuangyao: 1, xingnao: 1, lingshui: 1 };
  assert.equal(useFieldItem(inv, 'jinchuangyao', nezha, items).ok, true);
  assert.equal(nezha.hp, 220);
  assert.equal(useFieldItem(inv, 'xingnao', nezha, items).ok, true);
  assert.equal(nezha.status, 'none');

  longnv.mp = 20;
  assert.equal(useFieldItem(inv, 'lingshui', longnv, items).ok, true);
  assert.equal(longnv.mp, 50);

  const healRes = castFieldSkill(longnv, 'tishen', nezha, [nezha, longnv], skills);
  assert.equal(healRes.ok, true);
  assert.ok(nezha.hp > 220);

  const wardRes = castFieldSkill(longnv, 'quyao', longnv, [nezha, longnv], skills);
  assert.equal(wardRes.ok, true);
  assert.equal(wardRes.wardSteps, 100);
});

test('多槽存档读写与 v1 旧存档迁移', () => {
  const store = memStore();
  assert.equal(hasAnySave(store), false);
  writeSaveSlot(store, 1, {
    mapId: 'chentang', mapName: '陈塘关', leaderName: '哪吒', leaderLevel: 13, partyCount: 2, gold: 180,
  }, { mapId: 'chentang', gold: 180 });
  assert.equal(hasAnySave(store), true);
  const loaded = readSaveSlot<{ mapId: string; gold: number }>(store, 1);
  assert.equal(loaded?.state.gold, 180);
  const metas = listSaveMetas(store);
  assert.equal(metas[0], null);
  assert.equal(metas[1]?.mapName, '陈塘关');

  // v1 迁移
  const legacy = memStore();
  legacy.storageSet(LEGACY_SAVE_KEY, JSON.stringify({
    v: 1, state: { party: [{ name: '哪吒', level: 14 }], gold: 99 },
  }));
  assert.equal(migrateV1IfNeeded(legacy, 'coast', '东海之滨'), true);
  const m0 = readSaveSlot<{ mapId: string; equipBag: Record<string, number> }>(legacy, 0);
  assert.equal(m0?.state.mapId, 'coast');
  assert.deepEqual(m0?.state.equipBag, {});
  assert.equal(migrateV1IfNeeded(legacy, 'coast', '东海之滨'), false);
});

test('中 Boss 敖丙可击败且掉落龙筋鞭（多种子模拟）', () => {
  for (const seed of [3, 11, 29]) {
    const nezha = makePartyUnit(characters.nezha, 14, equips);
    const longnv = makePartyUnit(characters.longnv, 14, equips);
    learnInitialSkills(longnv, skills);
    const aobing = makeEnemyUnit(enemyDefs.aobing);
    const inv: Inventory = { jinchuangyao: 6, xingnao: 2 };
    const battle = new Battle([nezha, longnv], [aobing], makeRNG(seed), { skills, items, enemyDefs, inventory: inv });
    let drops: string[] = [];
    for (let i = 0; i < 200; i++) {
      const s = battle.advance();
      for (const e of s.events) if (e.t === 'drop') drops.push(e.itemId);
      if (s.done) { assert.equal(s.done, 'won'); break; }
      if (s.actor) {
        const allyLow = battle.alive('party').find((u) => u.hp < u.base.hp * 0.45);
        const act = allyLow && inv.jinchuangyao
          ? { type: 'item' as const, itemId: 'jinchuangyao', targetUid: allyLow.uid }
          : { type: 'attack' as const, targetUid: aobing.uid };
        const r = battle.playerAct(s.actor.uid, act);
        for (const e of r.events) if (e.t === 'drop') drops.push(e.itemId);
        if (r.done) { assert.equal(r.done, 'won'); break; }
      }
    }
    assert.deepEqual(drops, ['longjinbian']);
  }
});
