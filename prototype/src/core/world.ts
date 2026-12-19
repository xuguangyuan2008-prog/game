// 世界地图、商店交易、大地图物品/法术逻辑（纯 TS，可单测）

import type { Dir, EquipDef, Inventory, ItemDef, SkillDef, Status, Unit } from './types.ts';

export type MapTheme = 'town' | 'coast' | 'palace';

export interface WarpDef {
  toMap: string;
  toX: number;
  toY: number;
  toDir?: Dir;
  /** 可选前置条件 flag */
  requires?: string;
  lockedDialog?: string;
  /** 视觉标记类型 */
  style?: 'gate' | 'vortex' | 'door';
}

export interface MapEvent {
  type: 'inn' | 'shop' | 'npc' | 'chest' | 'boss' | 'exit';
  sprite?: string;
  cost?: number;
  dialogId?: string;
  dialog?: string;
  altDialog?: string;
  altFlag?: string;
  once?: boolean;
  join?: string;
  item?: string;
  qty?: number;
  shopId?: string;
  enemy?: string;
  flag?: string;
  requires?: string;
  lockedDialog?: string;
  afterWinDialog?: string;
}

export interface EncounterZone {
  rate: number;
  groups: string[][];
}

export interface WorldMap {
  id: string;
  name: string;
  theme: MapTheme;
  w: number;
  h: number;
  rows: string[];
  start?: { x: number; y: number };
  warps: Record<string, WarpDef>;
  events: Record<string, MapEvent>;
  encounters?: EncounterZone;
}

export interface ShopDef {
  id: string;
  name: string;
  keeper?: string;
  kind: 'item' | 'equip';
  goods: string[];
}

export interface Wallet {
  gold: number;
  inventory: Inventory;
  equipBag: Inventory;
}

export interface TxResult {
  ok: boolean;
  msg: string;
}

export function sellPrice(price?: number): number {
  return Math.floor((price ?? 0) * 0.5);
}

export function buyGoods(
  wallet: Wallet,
  kind: 'item' | 'equip',
  id: string,
  itemsTable: Record<string, ItemDef>,
  equipsTable: Record<string, EquipDef>,
): TxResult {
  if (kind === 'item') {
    const it = itemsTable[id];
    if (!it) return { ok: false, msg: '商品不存在' };
    const price = it.price ?? 0;
    if (price <= 0) return { ok: false, msg: '此物非卖品' };
    if (wallet.gold < price) return { ok: false, msg: '银两不足！' };
    wallet.gold -= price;
    wallet.inventory[id] = (wallet.inventory[id] ?? 0) + 1;
    return { ok: true, msg: `购得【${it.name}】！` };
  }
  const eq = equipsTable[id];
  if (!eq) return { ok: false, msg: '装备不存在' };
  const price = eq.price ?? 0;
  if (price <= 0) return { ok: false, msg: '此物非卖品' };
  if (wallet.gold < price) return { ok: false, msg: '银两不足！' };
  wallet.gold -= price;
  wallet.equipBag[id] = (wallet.equipBag[id] ?? 0) + 1;
  return { ok: true, msg: `购得【${eq.name}】！` };
}

export function sellGoods(
  wallet: Wallet,
  kind: 'item' | 'equip',
  id: string,
  itemsTable: Record<string, ItemDef>,
  equipsTable: Record<string, EquipDef>,
): TxResult {
  if (kind === 'item') {
    const it = itemsTable[id];
    if (!it) return { ok: false, msg: '物品不存在' };
    if (it.keyItem) return { ok: false, msg: '秘宝不可出售' };
    if ((wallet.inventory[id] ?? 0) <= 0) return { ok: false, msg: '背包里没有' };
    const gain = sellPrice(it.price);
    wallet.inventory[id] -= 1;
    if (wallet.inventory[id] <= 0) delete wallet.inventory[id];
    wallet.gold += gain;
    return { ok: true, msg: `售出【${it.name}】，得 ${gain} 两。` };
  }
  const eq = equipsTable[id];
  if (!eq) return { ok: false, msg: '装备不存在' };
  if ((wallet.equipBag[id] ?? 0) <= 0) return { ok: false, msg: '背包里没有' };
  const gain = sellPrice(eq.price);
  wallet.equipBag[id] -= 1;
  if (wallet.equipBag[id] <= 0) delete wallet.equipBag[id];
  wallet.gold += gain;
  return { ok: true, msg: `售出【${eq.name}】，得 ${gain} 两。` };
}

export function useFieldItem(
  inventory: Inventory,
  itemId: string,
  target: Unit,
  itemsTable: Record<string, ItemDef>,
): TxResult {
  const it = itemsTable[itemId];
  if (!it || (inventory[itemId] ?? 0) <= 0) return { ok: false, msg: '没有该物品' };
  if (it.kind === 'treasure') return { ok: false, msg: `${it.name}需在战斗中使用` };
  if (target.status === 'dead') return { ok: false, msg: `${target.name}已倒下` };
  if (it.kind === 'heal') {
    if (target.hp >= target.base.hp) return { ok: false, msg: `${target.name}体力已满` };
    const gain = Math.min(it.power ?? 0, target.base.hp - target.hp);
    target.hp += gain;
    consumeItem(inventory, itemId);
    return { ok: true, msg: `${target.name}回复 ${gain} 点体力` };
  }
  if (it.kind === 'mp') {
    if (target.mp >= target.base.mp) return { ok: false, msg: `${target.name}法力已满` };
    const gain = Math.min(it.mpPower ?? 0, target.base.mp - target.mp);
    target.mp += gain;
    consumeItem(inventory, itemId);
    return { ok: true, msg: `${target.name}回复 ${gain} 点法力` };
  }
  if (it.kind === 'cure') {
    const list: Status[] = it.curesAll ?? (it.cures ? [it.cures] : []);
    if (!list.includes(target.status)) return { ok: false, msg: '没有需要解除的异常' };
    target.status = 'none';
    consumeItem(inventory, itemId);
    return { ok: true, msg: `${target.name}的异常解除了` };
  }
  return { ok: false, msg: '无法使用' };
}

function consumeItem(inventory: Inventory, itemId: string): void {
  inventory[itemId] = (inventory[itemId] ?? 1) - 1;
  if (inventory[itemId] <= 0) delete inventory[itemId];
}

export interface FieldSkillResult extends TxResult {
  wardSteps?: number;
}

export function canCastInField(sd: SkillDef): boolean {
  return sd.kind === 'heal' || sd.kind === 'cure' || (sd.kind === 'buff' && sd.effect === 'ward');
}

export function castFieldSkill(
  caster: Unit,
  skillId: string,
  target: Unit,
  party: Unit[],
  skillsTable: Record<string, SkillDef>,
): FieldSkillResult {
  const sd = skillsTable[skillId];
  if (!sd || !caster.skills.includes(skillId)) return { ok: false, msg: '未习得该法术' };
  if (!canCastInField(sd)) return { ok: false, msg: '仅战斗中可施展' };
  if (caster.status === 'dead') return { ok: false, msg: `${caster.name}已倒下` };
  if (caster.mp < sd.mp) return { ok: false, msg: '法力不足！' };

  if (sd.kind === 'buff' && sd.effect === 'ward') {
    caster.mp -= sd.mp;
    return { ok: true, msg: '布下驱妖结界（100步）', wardSteps: 100 };
  }
  if (sd.kind === 'heal' && sd.power) {
    const amount = Math.round(sd.power.base + sd.power.perLevel * caster.level);
    const targets = sd.target === 'allAllies' ? party.filter((u) => u.status !== 'dead') : [target];
    if (targets.length === 0 || targets.every((u) => u.status === 'dead' || u.hp >= u.base.hp)) {
      return { ok: false, msg: '无需治疗' };
    }
    caster.mp -= sd.mp;
    for (const u of targets) {
      if (u.status === 'dead') continue;
      u.hp = Math.min(u.base.hp, u.hp + amount);
    }
    return { ok: true, msg: sd.target === 'allAllies' ? `全队回复 ${amount} 体力` : `${target.name}回复 ${amount} 体力` };
  }
  if (sd.kind === 'cure' && sd.cures) {
    if (sd.cures === 'dead') {
      if (target.status !== 'dead') return { ok: false, msg: `${target.name}未倒下` };
      caster.mp -= sd.mp;
      target.status = 'none';
      target.hp = Math.max(1, Math.floor(target.base.hp / 2));
      return { ok: true, msg: `${target.name}已复活` };
    }
    if (target.status !== sd.cures) return { ok: false, msg: '没有对应异常状态' };
    caster.mp -= sd.mp;
    target.status = 'none';
    return { ok: true, msg: `${target.name}异常已解除` };
  }
  return { ok: false, msg: '无法施展' };
}

/** 按主线进度返回当前目标提示 */
export function currentObjective(flags: Record<string, boolean>, inventory: Inventory): string {
  if (flags.bossDefeated) return '前往东海之滨东南渡口启程';
  if ((inventory.dinghaizhu ?? 0) > 0) return '深入龙宫内殿挑战东海龙王';
  if (flags.aobingDefeated) return '潜入龙宫外殿寻得【定海珠】';
  if (flags.longnvJoined) return '前往东海之滨东侧漩涡击败敖丙';
  if (flags.elderGift) return '从东门前往东海之滨寻找小龙女';
  return '与陈塘关长老交谈了解海患';
}
