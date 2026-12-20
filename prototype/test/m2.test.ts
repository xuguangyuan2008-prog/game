// M2 世界/剧情/商店/多槽存档/大地图法术道具 单元测试
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveDialogNode, visibleChoices } from '../src/core/dialog.ts';
import { buyGoods, castFieldSkill, currentObjective, sellGoods, useFieldItem, type Wallet } from '../src/core/world.ts';
import {
  hasAnySave, LEGACY_SAVE_KEY, listSaveMetas, migrateV1IfNeeded, readSaveSlot, writeSaveSlot,
  type StorageLike,
} from '../src/core/save.ts';
import { Battle } from '../src/core/battle.ts';
import { makeRNG } from '../src/core/rng.ts';
import { learnInitialSkills, makeEnemyUnit, makePartyUnit } from '../src/core/progression.ts';
import { characters, dialogTrees, enemyDefs, equips, items, maps, shops, skills } from '../src/game/data.ts';
import { Fx } from '../src/game/fx.ts';
import { SpriteAtlas } from '../src/game/sprites.ts';
import { DEFAULT_RENDER_SCALE, type Platform } from '../src/platform/platform.ts';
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

test('currentObjective 覆盖全部 6 个主线阶段', () => {
  assert.equal(currentObjective({}, {}), '与陈塘关长老交谈了解海患');
  assert.equal(currentObjective({ elderGift: true }, {}), '从东门前往东海之滨寻找小龙女');
  assert.equal(currentObjective({ elderGift: true, longnvJoined: true }, {}), '前往东海之滨东侧漩涡击败敖丙');
  assert.equal(currentObjective({ elderGift: true, longnvJoined: true, aobingDefeated: true }, {}), '潜入龙宫外殿寻得【定海珠】');
  assert.equal(
    currentObjective({ elderGift: true, longnvJoined: true, aobingDefeated: true }, { dinghaizhu: 1 }),
    '深入龙宫内殿挑战东海龙王',
  );
  assert.equal(
    currentObjective({ bossDefeated: true }, { dinghaizhu: 1 }),
    '前往东海之滨东南渡口启程',
  );
});

test('Battle.upcomingOrder 按敏捷排序且跳过死亡单位', () => {
  const nezha = makePartyUnit(characters.nezha, 12, equips);
  const longnv = makePartyUnit(characters.longnv, 12, equips);
  nezha.base.agility = 30;
  longnv.base.agility = 50;
  const e1 = makeEnemyUnit(enemyDefs.haizu, 0);
  const e2 = makeEnemyUnit(enemyDefs.xiejiang, 1);
  e1.base.agility = 40;
  e2.base.agility = 20;
  const battle = new Battle([nezha, longnv], [e1, e2], makeRNG(1), { skills, items, enemyDefs, inventory: {} });

  const s1 = battle.advance();
  assert.equal(s1.actor?.uid, longnv.uid);
  const order1 = battle.upcomingOrder(s1.actor?.uid, 5);
  assert.equal(order1.length, 5);
  assert.deepEqual(
    order1.map((u) => u.uid),
    [longnv.uid, e1.uid, nezha.uid, e2.uid, longnv.uid],
  );

  // 击杀 e1 后，upcomingOrder 应跳过死亡单位
  e1.status = 'dead';
  const order2 = battle.upcomingOrder(s1.actor?.uid, 4);
  assert.ok(!order2.some((u) => u.uid === e1.uid));
  assert.deepEqual(
    order2.map((u) => u.uid),
    [longnv.uid, nezha.uid, e2.uid, longnv.uid],
  );
});

test('Fx 特效生命周期：damage/shieldBreak/heal/death/lunge 更新与归零', () => {
  const fx = new Fx();
  const rectOf = (uid: string) => (uid === 'enemy_1' ? { x: 92, y: 16, w: 72, h: 72 } : { x: 6, y: 118, w: 120, h: 36 });

  fx.push(
    [
      { t: 'damage', uid: 'enemy_1', amount: 68 },
      { t: 'shieldBreak', uid: 'enemy_1' },
      { t: 'heal', uid: 'party_1', amount: 120 },
      { t: 'death', uid: 'enemy_1' },
    ],
    rectOf,
  );
  fx.lunge('enemy_1', 1);

  assert.equal(fx.dissolveProgress('enemy_1'), 0);
  fx.update(0.05);
  const off = fx.unitOffset('enemy_1');
  assert.ok(off.x !== 0 || off.y !== 0, 'expected recoil/lunge offset while active');
  const dpMid = fx.dissolveProgress('enemy_1');
  assert.ok(dpMid > 0 && dpMid < 1, 'expected mid dissolve progress');
  assert.ok(fx.offset().x !== 0 || fx.offset().y !== 0, 'expected screen shake while active');

  fx.update(0.6);
  assert.deepEqual(fx.unitOffset('enemy_1'), { x: 0, y: 0 });
  assert.equal(fx.dissolveProgress('enemy_1'), 1);
  assert.deepEqual(fx.offset(), { x: 0, y: 0 });
});

test('HD 分辨率与 SpriteAtlas 离屏缓存尺寸验证', () => {
  assert.ok(DEFAULT_RENDER_SCALE >= 4);
  const created: { w: number; h: number }[] = [];
  const noop = () => {};
  const grad = { addColorStop: noop };
  const fakeCtx = new Proxy(
    {
      createLinearGradient: () => grad,
      createRadialGradient: () => grad,
      measureText: (s: string) => ({ width: s.length * 8 }),
    },
    {
      get(target, prop) {
        if (prop in target) return (target as Record<PropertyKey, unknown>)[prop];
        return noop;
      },
      set() {
        return true;
      },
    },
  ) as unknown as CanvasRenderingContext2D;

  const mockPlatform: Platform = {
    renderScale: DEFAULT_RENDER_SCALE,
    getContext: () => fakeCtx,
    createOffscreenCanvas: (w, h) => {
      created.push({ w, h });
      return { canvas: { width: w, height: h } as unknown as CanvasImageSource, ctx: fakeCtx };
    },
    storageGet: () => null,
    storageSet: noop,
    onInput: noop,
    raf: noop,
    createAudio: () => null,
  };

  const atlas = new SpriteAtlas(mockPlatform);
  const tile1 = atlas.tile('town', '#', 0);
  const tile2 = atlas.tile('town', '#', 0);
  assert.equal(tile1, tile2, '相同精灵应命中离屏缓存');
  assert.deepEqual(tile1, { width: 64, height: 64 });

  const port = atlas.portrait('nezha');
  assert.deepEqual(port, { width: 128, height: 128 });
  assert.deepEqual(atlas.icon('weapon'), { width: 32, height: 32 });
  assert.deepEqual(atlas.enemy('haizu'), { width: 192, height: 192 });
  assert.deepEqual(atlas.enemy('aobing'), { width: 256, height: 256 });
  assert.deepEqual(atlas.enemy('donghai_longwang'), { width: 256, height: 256 });
  assert.equal(created.length, 6, '缓存命中后不应重复创建离屏画布');

  // 星露谷变体与自动拼接边缘精灵缓存尺寸验证
  assert.deepEqual(atlas.tile('coast', '.', 0, 1), { width: 64, height: 64 });
  assert.deepEqual(atlas.grassEdge('n'), { width: 64, height: 64 });
  assert.deepEqual(atlas.shoreEdge('w', 0), { width: 64, height: 64 });
  assert.deepEqual(atlas.castShadow(), { width: 64, height: 64 });
  assert.deepEqual(atlas.player('down', 0), { width: 64, height: 80 });
  assert.equal(atlas.grassEdge('n'), atlas.grassEdge('n'), '边缘精灵应命中离屏缓存');
});
