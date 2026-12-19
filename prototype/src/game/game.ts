// 游戏主控：M2 完整世界/剧情/商店/多槽存档 + M3 原创像素美术/复古 UI/多曲目音效
// 场景：title → map ⇄ dialog / shop / save / battle / menu → ending / gameover

import { Battle, statusName } from '../core/battle.ts';
import type { BattleEvent, Dir, EquipSlot, PlayerAction, Unit } from '../core/types.ts';
import { makeRNG, type RNG } from '../core/rng.ts';
import { canEquip, makeEnemyUnit, makePartyUnit, learnInitialSkills, recomputeEquips } from '../core/progression.ts';
import { agilityOf, atkOf, defOf, expNeed } from '../core/formulas.ts';
import {
  resolveDialogNode, visibleChoices,
  type DialogAction, type DialogChoice, type DialogNode,
} from '../core/dialog.ts';
import {
  buyGoods, canCastInField, castFieldSkill, sellGoods, sellPrice, useFieldItem,
  type MapEvent, type ShopDef, type WorldMap,
} from '../core/world.ts';
import {
  hasAnySave, listSaveMetas, migrateV1IfNeeded, readSaveSlot, SAVE_SLOTS, writeSaveSlot,
} from '../core/save.ts';
import { characters, dialogTrees, enemyDefs, equips, items, maps, shops, skills } from './data.ts';
import { Fx, type Rect } from './fx.ts';
import { AudioBus, type MusicTrack } from './audio.ts';
import { SpriteAtlas } from './sprites.ts';
import { drawBar, drawBattleBg, drawControls, drawFullOceanBg, drawPanel } from './ui.ts';
import { GAME_H, VIEW_H, VIEW_W, type InputAction, type Platform } from '../platform/platform.ts';

type Scene = 'title' | 'map' | 'dialog' | 'shop' | 'save' | 'battle' | 'menu' | 'gameover' | 'ending';

interface GameState {
  mapId: string;
  party: Unit[];
  inventory: Record<string, number>;
  equipBag: Record<string, number>;
  gold: number;
  flags: Record<string, boolean>;
  opened: string[];
  pos: { x: number; y: number };
  dir: Dir;
  wardSteps: number;
  sound: boolean;
}

const TILE = 16;
const SLOTS: EquipSlot[] = ['weapon', 'armor', 'shoes'];
const SLOT_NAMES = ['武器', '防具', '鞋具'];

export class Game {
  private scene: Scene = 'title';
  private state: GameState;
  private rng: RNG = makeRNG((Date.now() % 100000) + 7);
  private titleSel = 0;
  private hasSave = false;

  // 动画/转场
  private elapsed = 0;
  private lastTs = 0;
  private walkStep = 0;
  private fadeAlpha = 0;
  private activeBtn: InputAction | null = null;
  private activeBtnTtl = 0;

  // 对话（简单提示 + 对话树统一）
  private dlgNode: DialogNode | null = null;
  private dlgChoices: DialogChoice[] = [];
  private dlgChoiceSel = 0;
  private dlgContextKey: string | null = null;
  private dlgSimplePages: string[] | null = null;
  private dlgSimpleIdx = 0;
  private dlgSimpleAfter: (() => void) | null = null;
  private dlgReturnScene: Scene = 'map';

  // 商店
  private activeShop: ShopDef | null = null;
  private shopTab: 'buy' | 'sell' = 'buy';
  private shopSel = 0;
  private shopMsg = '';
  private shopMsgTtl = 0;

  // 多槽存档
  private saveMode: 'save' | 'load' = 'save';
  private saveSel = 1;
  private saveReturnScene: Scene = 'map';

  // 战斗 UI
  private battle: Battle | null = null;
  private bPages: string[] = [];
  private bPage = 0;
  private bAfter: 'command' | 'pump' | 'end' = 'pump';
  private bDone: 'won' | 'lost' | 'fled' | null = null;
  private bGold = 0;
  private bIsBoss = false;
  private bActor: Unit | null = null;
  private bMode: 'msg' | 'command' | 'skill' | 'item' | 'target' = 'msg';
  private bSel = 0;
  private pending: Partial<PlayerAction> = {};
  private targets: Unit[] = [];
  private targetIdx = 0;
  private bossKey: string | null = null;
  private winFlag: string | null = null;
  private afterWinDialog: string | null = null;
  private markOpenedOnWin = false;
  private bAuto = false;
  private autoTimer = 0;

  // 菜单
  private menuSel = 0;
  private menuMode: 'main' | 'status' | 'item' | 'itemTarget' | 'skillChar' | 'skill' | 'skillTarget' | 'equip' | 'slot' | 'list' = 'main';
  private menuMsg = '';
  private menuMsgTtl = 0;
  private itemSel = 0;
  private pendingFieldItem = '';
  private targetSel = 0;
  private skillChar = 0;
  private skillSel = 0;
  private pendingFieldSkill = '';
  private equipChar = 0;
  private equipSlot = 0;
  private equipListSel = 0;

  // 表现层
  private fx = new Fx();
  private audio: AudioBus;
  private sprites: SpriteAtlas;
  private platform: Platform;

  constructor(platform: Platform) {
    this.platform = platform;
    this.sprites = new SpriteAtlas(platform);
    this.audio = new AudioBus(platform.createAudio());
    migrateV1IfNeeded(platform, 'coast', maps.coast.name);
    this.state = this.freshState();
    this.hasSave = hasAnySave(platform);
    platform.onInput((a) => this.input(a));
    const loop = (ts: number) => {
      const dt = Math.min(0.05, this.lastTs ? (ts - this.lastTs) / 1000 : 0.016);
      this.lastTs = ts;
      this.elapsed += dt;
      if (this.fadeAlpha > 0) this.fadeAlpha = Math.max(0, this.fadeAlpha - dt * 2.8);
      if (this.activeBtnTtl > 0) {
        this.activeBtnTtl -= dt;
        if (this.activeBtnTtl <= 0) this.activeBtn = null;
      }
      if (this.shopMsgTtl > 0) { this.shopMsgTtl -= dt; if (this.shopMsgTtl <= 0) this.shopMsg = ''; }
      if (this.menuMsgTtl > 0) { this.menuMsgTtl -= dt; if (this.menuMsgTtl <= 0) this.menuMsg = ''; }
      this.fx.update(dt);
      this.audio.enabled = this.state.sound;
      this.audio.update();
      this.audio.setMusic(this.currentTrack());
      if (this.bAuto && this.scene === 'battle' && this.bMode === 'msg') {
        this.autoTimer += dt;
        if (this.autoTimer > 0.7) { this.autoTimer = 0; this.advancePage(); }
      }
      this.render(platform.getContext());
      platform.raf(loop);
    };
    platform.raf(loop);
  }

  private currentMap(): WorldMap {
    return maps[this.state.mapId] ?? maps.chentang;
  }

  private currentTrack(): MusicTrack {
    if (this.scene === 'title') return 'title';
    if (this.scene === 'battle') return this.bIsBoss ? 'boss' : 'battle';
    if (this.scene === 'gameover' || this.scene === 'ending') return null;
    const t = this.currentMap().theme;
    return t === 'town' ? 'town' : t === 'palace' ? 'palace' : 'coast';
  }

  private freshState(): GameState {
    const startMap = maps.chentang;
    const nezha = makePartyUnit(characters.nezha, characters.nezha.joinLevel, equips);
    learnInitialSkills(nezha, skills);
    return {
      mapId: startMap.id,
      party: [nezha],
      inventory: { jinchuangyao: 4, jieducao: 2 },
      equipBag: {},
      gold: 100,
      flags: {},
      opened: [],
      pos: { ...(startMap.start ?? { x: 3, y: 5 }) },
      dir: 'down',
      wardSteps: 0,
      sound: true,
    };
  }

  // ================= 输入 =================

  input(a: InputAction): void {
    this.audio.resume();
    this.activeBtn = a;
    this.activeBtnTtl = 0.14;
    if (a === 'a') this.audio.sfx('confirm');
    else if (a === 'b') this.audio.sfx('cancel');
    else if (a !== 'start') this.audio.sfx('cursor');
    switch (this.scene) {
      case 'title': return this.inputTitle(a);
      case 'map': return this.inputMap(a);
      case 'dialog': return this.inputDialog(a);
      case 'shop': return this.inputShop(a);
      case 'save': return this.inputSave(a);
      case 'battle': return this.inputBattle(a);
      case 'menu': return this.inputMenu(a);
      case 'gameover':
        if (a === 'a') {
          if (!this.loadLatest()) this.state = this.freshState();
          this.scene = 'map';
          this.fadeAlpha = 0.8;
        }
        return;
      case 'ending':
        if (a === 'a') {
          this.scene = 'title';
          this.hasSave = hasAnySave(this.platform);
          this.titleSel = 0;
        }
        return;
    }
  }

  private inputTitle(a: InputAction): void {
    const options = this.hasSave ? 2 : 1;
    if (a === 'up' || a === 'down') this.titleSel = (this.titleSel + 1) % options;
    if (a === 'a') {
      if (this.hasSave && this.titleSel === 1) {
        this.openSaveMenu('load', 'title');
      } else {
        this.state = this.freshState();
        this.scene = 'map';
        this.fadeAlpha = 0.9;
        this.openDialog([
          '陈塘关外，东海风浪渐起。',
          '（方向键移动，A或撞击互动，START打开菜单）',
        ]);
      }
    }
  }

  private inputMap(a: InputAction): void {
    if (a === 'start') {
      this.scene = 'menu';
      this.menuMode = 'main';
      this.menuSel = 0;
      this.menuMsg = '';
      return;
    }
    const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as const;
    if (a in d) {
      const [dx, dy] = d[a as keyof typeof d];
      this.state.dir = a as Dir;
      this.tryMove(dx, dy);
      return;
    }
    if (a === 'a') {
      const [dx, dy] = d[this.state.dir];
      const fx = this.state.pos.x + dx;
      const fy = this.state.pos.y + dy;
      const key = `${fx},${fy}`;
      const ev = this.currentMap().events[key];
      if (ev && !this.isEventClosed(key, ev)) {
        this.triggerEvent(key, ev);
      }
    }
  }

  // ================= 对话（对话树 + 简短提示） =================

  private openDialog(pages: string[], after?: () => void, returnScene: Scene = 'map'): void {
    this.dlgNode = null;
    this.dlgChoices = [];
    this.dlgSimplePages = pages;
    this.dlgSimpleIdx = 0;
    this.dlgSimpleAfter = after ?? null;
    this.dlgReturnScene = returnScene;
    this.scene = 'dialog';
  }

  private openDialogTree(startId: string, contextKey?: string, returnScene: Scene = 'map'): void {
    this.dlgSimplePages = null;
    this.dlgSimpleAfter = null;
    this.dlgContextKey = contextKey ?? null;
    this.dlgReturnScene = returnScene;
    this.enterDialogNode(startId);
  }

  private enterDialogNode(nodeId: string): void {
    const res = resolveDialogNode(dialogTrees, nodeId, this.state.flags);
    if (!res) {
      this.scene = this.dlgReturnScene;
      return;
    }
    this.dlgNode = res.node;
    this.dlgChoices = visibleChoices(res.node, this.state.flags);
    this.dlgChoiceSel = 0;
    this.scene = 'dialog';
  }

  private inputDialog(a: InputAction): void {
    // 简单多页提示
    if (this.dlgSimplePages) {
      if (a !== 'a' && a !== 'b') return;
      this.dlgSimpleIdx += 1;
      if (this.dlgSimpleIdx >= this.dlgSimplePages.length) {
        const after = this.dlgSimpleAfter;
        this.dlgSimplePages = null;
        this.dlgSimpleAfter = null;
        this.scene = this.dlgReturnScene;
        after?.();
      }
      return;
    }
    const node = this.dlgNode;
    if (!node) { this.scene = this.dlgReturnScene; return; }

    // 有选项时用上下选择，A 执行
    if (this.dlgChoices.length > 0) {
      if (a === 'up') { this.dlgChoiceSel = (this.dlgChoiceSel + this.dlgChoices.length - 1) % this.dlgChoices.length; return; }
      if (a === 'down') { this.dlgChoiceSel = (this.dlgChoiceSel + 1) % this.dlgChoices.length; return; }
      if (a !== 'a') return;
      const choice = this.dlgChoices[this.dlgChoiceSel];
      const stay = this.runActions(node.actions);
      if (stay) return;
      const stop = this.runActions(choice.actions);
      if (stop) return;
      if (choice.next) this.enterDialogNode(choice.next);
      else this.scene = this.dlgReturnScene;
      return;
    }

    if (a !== 'a' && a !== 'b') return;
    const stop = this.runActions(node.actions);
    if (stop) return;
    if (node.next) this.enterDialogNode(node.next);
    else this.scene = this.dlgReturnScene;
  }

  /** 执行对话节点动作；若触发切场景（战斗/商店/存档/传送/结局），返回 true 阻止继续走 next */
  private runActions(actions?: DialogAction[]): boolean {
    if (!actions || actions.length === 0) return false;
    const st = this.state;
    let sceneChanged = false;
    for (const act of actions) {
      switch (act.type) {
        case 'setFlag':
          st.flags[act.flag] = act.value ?? true;
          break;
        case 'giveItem':
          st.inventory[act.item] = (st.inventory[act.item] ?? 0) + (act.qty ?? 1);
          this.audio.sfx('chest');
          break;
        case 'giveEquip':
          st.equipBag[act.equip] = (st.equipBag[act.equip] ?? 0) + (act.qty ?? 1);
          this.audio.sfx('chest');
          break;
        case 'giveGold':
          st.gold += act.amount;
          this.audio.sfx('coin');
          break;
        case 'takeGold':
          if (st.gold < act.amount) {
            this.openDialog([`银两不足（需要 ${act.amount} 两）。`]);
            return true;
          }
          st.gold -= act.amount;
          break;
        case 'joinParty':
          if (!st.party.some((u) => u.defId === act.charId)) {
            const cd = characters[act.charId];
            if (cd) {
              const nu = makePartyUnit(cd, cd.joinLevel, equips);
              learnInitialSkills(nu, skills);
              st.party.push(nu);
              this.audio.sfx('levelup');
            }
          }
          break;
        case 'healParty':
          for (const u of st.party) {
            u.hp = u.base.hp;
            u.mp = u.base.mp;
            if (u.status === 'dead') u.hp = Math.floor(u.base.hp / 2);
            u.status = 'none';
          }
          this.audio.sfx('inn');
          break;
        case 'markOpened':
          if (this.dlgContextKey) {
            const fullKey = this.eventUid(this.dlgContextKey);
            if (!st.opened.includes(fullKey)) st.opened.push(fullKey);
          }
          break;
        case 'openShop': {
          const shop = shops[act.shopId];
          if (shop) {
            this.activeShop = shop;
            this.shopTab = 'buy';
            this.shopSel = 0;
            this.shopMsg = '';
            this.scene = 'shop';
            sceneChanged = true;
          }
          break;
        }
        case 'openSave':
          this.autoSave();
          this.openSaveMenu('save', 'map');
          sceneChanged = true;
          break;
        case 'warp':
          this.doWarp(act.mapId, act.x, act.y);
          sceneChanged = true;
          break;
        case 'startBattle':
          this.bossKey = act.markOpenedOnWin && this.dlgContextKey ? this.eventUid(this.dlgContextKey) : null;
          this.afterWinDialog = act.afterWinDialog ?? null;
          this.markOpenedOnWin = !!act.markOpenedOnWin;
          this.startBattle(act.enemies, act.canFlee ?? false, act.winFlag);
          sceneChanged = true;
          break;
        case 'ending':
          this.autoSave();
          this.scene = 'ending';
          sceneChanged = true;
          break;
      }
    }
    if (!sceneChanged) this.autoSave();
    return sceneChanged;
  }

  // ================= 商店 =================

  private sellList(): { kind: 'item' | 'equip'; id: string; qty: number; name: string; price: number }[] {
    const out: { kind: 'item' | 'equip'; id: string; qty: number; name: string; price: number }[] = [];
    for (const [id, qty] of Object.entries(this.state.inventory)) {
      const it = items[id];
      if (!it || qty <= 0 || it.keyItem) continue;
      out.push({ kind: 'item', id, qty, name: it.name, price: sellPrice(it.price) });
    }
    for (const [id, qty] of Object.entries(this.state.equipBag)) {
      const eq = equips[id];
      if (!eq || qty <= 0) continue;
      out.push({ kind: 'equip', id, qty, name: eq.name, price: sellPrice(eq.price) });
    }
    return out;
  }

  private inputShop(a: InputAction): void {
    const shop = this.activeShop;
    if (!shop) { this.scene = 'map'; return; }
    if (a === 'b') { this.autoSave(); this.scene = 'map'; return; }
    if (a === 'left' || a === 'right') {
      this.shopTab = this.shopTab === 'buy' ? 'sell' : 'buy';
      this.shopSel = 0;
      return;
    }
    const listLen = this.shopTab === 'buy' ? shop.goods.length : this.sellList().length;
    if (listLen === 0) return;
    if (a === 'up') this.shopSel = (this.shopSel + listLen - 1) % listLen;
    if (a === 'down') this.shopSel = (this.shopSel + 1) % listLen;
    if (a === 'a') {
      if (this.shopTab === 'buy') {
        const id = shop.goods[this.shopSel];
        const res = buyGoods(this.state, shop.kind, id, items, equips);
        this.shopMsg = res.msg;
        this.shopMsgTtl = 1.6;
        if (res.ok) this.audio.sfx('coin');
      } else {
        const row = this.sellList()[this.shopSel];
        if (!row) return;
        const res = sellGoods(this.state, row.kind, row.id, items, equips);
        this.shopMsg = res.msg;
        this.shopMsgTtl = 1.6;
        if (res.ok) {
          this.audio.sfx('coin');
          const newLen = this.sellList().length;
          if (this.shopSel >= newLen) this.shopSel = Math.max(0, newLen - 1);
        }
      }
      this.autoSave();
    }
  }

  // ================= 多槽存档 =================

  private openSaveMenu(mode: 'save' | 'load', returnScene: Scene): void {
    this.saveMode = mode;
    this.saveReturnScene = returnScene;
    this.saveSel = mode === 'save' ? 1 : 0;
    this.scene = 'save';
  }

  private inputSave(a: InputAction): void {
    if (a === 'b' || a === 'start') { this.scene = this.saveReturnScene; return; }
    const minSlot = this.saveMode === 'save' ? 1 : 0;
    const count = SAVE_SLOTS - minSlot;
    if (a === 'up') this.saveSel = minSlot + ((this.saveSel - minSlot + count - 1) % count);
    if (a === 'down') this.saveSel = minSlot + ((this.saveSel - minSlot + 1) % count);
    if (a === 'a') {
      if (this.saveMode === 'save') {
        this.saveToSlot(this.saveSel);
        this.hasSave = true;
        this.openDialog([`【已保存至存档位 ${this.saveSel}】`], undefined, 'map');
      } else {
        const ok = this.loadSlot(this.saveSel);
        if (ok) {
          this.fadeAlpha = 0.85;
          this.openDialog([`【已读取存档位 ${this.saveSel}】`], undefined, 'map');
        }
      }
    }
  }

  private saveToSlot(slot: number): void {
    const leader = this.state.party[0];
    writeSaveSlot(this.platform, slot, {
      mapId: this.state.mapId,
      mapName: this.currentMap().name,
      leaderName: leader?.name ?? '哪吒',
      leaderLevel: leader?.level ?? 12,
      partyCount: this.state.party.length,
      gold: this.state.gold,
    }, this.state);
    this.hasSave = true;
  }

  private autoSave(): void {
    this.saveToSlot(0);
  }

  private loadSlot(slot: number): boolean {
    const bundle = readSaveSlot<GameState>(this.platform, slot);
    if (!bundle) return false;
    const st = bundle.state;
    st.mapId = maps[st.mapId] ? st.mapId : 'chentang';
    st.equipBag ??= {};
    st.wardSteps ??= 0;
    st.sound ??= true;
    for (const u of st.party) { u.agiBonus ??= 0; u.equips ??= {}; }
    this.state = st;
    return true;
  }

  private loadLatest(): boolean {
    for (let i = 0; i < SAVE_SLOTS; i++) {
      if (this.loadSlot(i)) return true;
    }
    return false;
  }

  // ================= 菜单 =================

  private inputMenu(a: InputAction): void {
    const party = this.state.party;
    if (this.menuMode === 'main') {
      if (a === 'b' || a === 'start') { this.scene = 'map'; return; }
      if (a === 'up') this.menuSel = (this.menuSel + 6) % 8;
      if (a === 'down') this.menuSel = (this.menuSel + 2) % 8;
      if (a === 'left' || a === 'right') this.menuSel = this.menuSel ^ 1;
      if (a === 'a') {
        if (this.menuSel === 0) this.menuMode = 'status';
        else if (this.menuSel === 1) { this.menuMode = 'item'; this.itemSel = 0; }
        else if (this.menuSel === 2) { this.menuMode = 'skillChar'; this.skillChar = 0; }
        else if (this.menuSel === 3) { this.menuMode = 'equip'; this.equipChar = 0; }
        else if (this.menuSel === 4) this.openSaveMenu('save', 'menu');
        else if (this.menuSel === 5) this.openSaveMenu('load', 'menu');
        else if (this.menuSel === 6) this.state.sound = !this.state.sound;
        else this.scene = 'map';
      }
      return;
    }
    if (this.menuMode === 'status') {
      if (a === 'b' || a === 'a') this.menuMode = 'main';
      return;
    }
    if (this.menuMode === 'item') {
      const list = Object.keys(this.state.inventory).filter((id) => this.state.inventory[id] > 0 && items[id]);
      if (a === 'b') { this.menuMode = 'main'; return; }
      if (list.length === 0) return;
      if (a === 'up') this.itemSel = (this.itemSel + list.length - 1) % list.length;
      if (a === 'down') this.itemSel = (this.itemSel + 1) % list.length;
      if (a === 'a') {
        const id = list[this.itemSel];
        if (items[id].kind === 'treasure') {
          this.setMenuMsg(`${items[id].name}需在战斗中使用`);
          return;
        }
        this.pendingFieldItem = id;
        this.targetSel = 0;
        this.menuMode = 'itemTarget';
      }
      return;
    }
    if (this.menuMode === 'itemTarget') {
      if (a === 'b') { this.menuMode = 'item'; return; }
      if (a === 'up' || a === 'left') this.targetSel = (this.targetSel + party.length - 1) % party.length;
      if (a === 'down' || a === 'right') this.targetSel = (this.targetSel + 1) % party.length;
      if (a === 'a') {
        const res = useFieldItem(this.state.inventory, this.pendingFieldItem, party[this.targetSel], items);
        this.setMenuMsg(res.msg);
        if (res.ok) { this.audio.sfx('heal'); this.autoSave(); }
        this.menuMode = 'item';
        const newLen = Object.keys(this.state.inventory).filter((id) => this.state.inventory[id] > 0 && items[id]).length;
        if (this.itemSel >= newLen) this.itemSel = Math.max(0, newLen - 1);
      }
      return;
    }
    if (this.menuMode === 'skillChar') {
      if (a === 'b') { this.menuMode = 'main'; return; }
      if (a === 'up' || a === 'left') this.skillChar = (this.skillChar + party.length - 1) % party.length;
      if (a === 'down' || a === 'right') this.skillChar = (this.skillChar + 1) % party.length;
      if (a === 'a') { this.menuMode = 'skill'; this.skillSel = 0; }
      return;
    }
    if (this.menuMode === 'skill') {
      const caster = party[this.skillChar];
      const list = caster.skills.filter((sid) => skills[sid] && canCastInField(skills[sid]));
      if (a === 'b') { this.menuMode = 'skillChar'; return; }
      if (list.length === 0) return;
      if (a === 'up') this.skillSel = (this.skillSel + list.length - 1) % list.length;
      if (a === 'down') this.skillSel = (this.skillSel + 1) % list.length;
      if (a === 'a') {
        const sid = list[this.skillSel];
        const sd = skills[sid];
        if (sd.effect === 'ward' || sd.target === 'allAllies') {
          const res = castFieldSkill(caster, sid, caster, party, skills);
          this.setMenuMsg(res.msg);
          if (res.wardSteps) this.state.wardSteps = res.wardSteps;
          if (res.ok) { this.audio.sfx('heal'); this.autoSave(); }
        } else {
          this.pendingFieldSkill = sid;
          this.targetSel = 0;
          this.menuMode = 'skillTarget';
        }
      }
      return;
    }
    if (this.menuMode === 'skillTarget') {
      const caster = party[this.skillChar];
      if (a === 'b') { this.menuMode = 'skill'; return; }
      if (a === 'up' || a === 'left') this.targetSel = (this.targetSel + party.length - 1) % party.length;
      if (a === 'down' || a === 'right') this.targetSel = (this.targetSel + 1) % party.length;
      if (a === 'a') {
        const res = castFieldSkill(caster, this.pendingFieldSkill, party[this.targetSel], party, skills);
        this.setMenuMsg(res.msg);
        if (res.ok) { this.audio.sfx('heal'); this.autoSave(); }
        this.menuMode = 'skill';
      }
      return;
    }
    if (this.menuMode === 'equip') {
      if (a === 'b') { this.menuMode = 'main'; return; }
      if (a === 'up' || a === 'left') this.equipChar = (this.equipChar + party.length - 1) % party.length;
      if (a === 'down' || a === 'right') this.equipChar = (this.equipChar + 1) % party.length;
      if (a === 'a') { this.menuMode = 'slot'; this.equipSlot = 0; }
      return;
    }
    if (this.menuMode === 'slot') {
      if (a === 'b') { this.menuMode = 'equip'; return; }
      if (a === 'up') this.equipSlot = (this.equipSlot + 2) % 3;
      if (a === 'down') this.equipSlot = (this.equipSlot + 1) % 3;
      if (a === 'a') { this.menuMode = 'list'; this.equipListSel = 0; }
      return;
    }
    // list
    const list = this.equipCandidates();
    if (a === 'b') { this.menuMode = 'slot'; return; }
    if (a === 'up') this.equipListSel = (this.equipListSel + list.length - 1) % list.length;
    if (a === 'down') this.equipListSel = (this.equipListSel + 1) % list.length;
    if (a === 'a') {
      this.doEquip(party[this.equipChar], SLOTS[this.equipSlot], list[this.equipListSel]);
      this.menuMode = 'slot';
    }
  }

  private setMenuMsg(m: string): void {
    this.menuMsg = m;
    this.menuMsgTtl = 1.6;
  }

  private equipCandidates(): (string | null)[] {
    const u = this.state.party[this.equipChar];
    const slot = SLOTS[this.equipSlot];
    const bag = Object.keys(this.state.equipBag).filter((id) => this.state.equipBag[id] > 0 && canEquip(equips[id], u.defId, slot));
    return [null, ...bag];
  }

  private doEquip(u: Unit, slot: EquipSlot, id: string | null): void {
    const bag = this.state.equipBag;
    const old = u.equips?.[slot];
    if (old) bag[old] = (bag[old] ?? 0) + 1;
    const eq = { ...u.equips };
    if (id) {
      bag[id] = (bag[id] ?? 0) - 1;
      if (bag[id] <= 0) delete bag[id];
      eq[slot] = id;
    } else delete eq[slot];
    u.equips = eq;
    recomputeEquips(u, equips);
    this.autoSave();
  }

  // ================= 地图 =================

  private eventUid(key: string): string {
    return `${this.state.mapId}:${key}`;
  }

  private isEventClosed(key: string, ev: MapEvent): boolean {
    return !!ev.once && this.state.opened.includes(this.eventUid(key));
  }

  private tileAt(x: number, y: number): string {
    const m = this.currentMap();
    if (x < 0 || y < 0 || x >= m.w || y >= m.h) return '#';
    return m.rows[y][x];
  }

  private doWarp(mapId: string, x: number, y: number, dir?: Dir): void {
    if (!maps[mapId]) return;
    this.state.mapId = mapId;
    this.state.pos = { x, y };
    if (dir) this.state.dir = dir;
    this.fadeAlpha = 0.9;
    this.audio.sfx('warp');
    this.autoSave();
  }

  private tryMove(dx: number, dy: number): void {
    const m = this.currentMap();
    const nx = this.state.pos.x + dx;
    const ny = this.state.pos.y + dy;
    const key = `${nx},${ny}`;

    const warp = m.warps[key];
    if (warp) {
      if (warp.requires && !this.state.flags[warp.requires]) {
        if (warp.lockedDialog) this.openDialogTree(warp.lockedDialog, key);
        return;
      }
      this.doWarp(warp.toMap, warp.toX, warp.toY, warp.toDir);
      return;
    }

    const tile = this.tileAt(nx, ny);
    if (tile === '#' || tile === '~' || tile === '=') return;

    const ev = m.events[key];
    if (ev && !this.isEventClosed(key, ev)) {
      this.triggerEvent(key, ev);
      return;
    }

    this.state.pos = { x: nx, y: ny };
    this.walkStep += 1;
    if ((tile === '.' || (m.theme === 'palace' && tile === ',')) && m.encounters) {
      this.rollEncounter(m.encounters);
    }
  }

  private triggerEvent(key: string, ev: MapEvent): void {
    const st = this.state;
    const fullKey = this.eventUid(key);
    if (ev.type === 'chest') {
      const id = ev.item!;
      if (equips[id]) st.equipBag[id] = (st.equipBag[id] ?? 0) + (ev.qty ?? 1);
      else st.inventory[id] = (st.inventory[id] ?? 0) + (ev.qty ?? 1);
      st.opened.push(fullKey);
      this.audio.sfx('chest');
      this.autoSave();
      if (ev.dialogId) this.openDialogTree(ev.dialogId, key);
      else this.openDialog([`获得 ${equips[id]?.name ?? items[id]?.name ?? id}！`]);
      return;
    }
    if (ev.type === 'exit') {
      if (ev.requires && !st.flags[ev.requires]) {
        this.openDialogTree(ev.lockedDialog ?? 'exit_locked', key);
      } else if (ev.dialogId) {
        this.openDialogTree(ev.dialogId, key);
      } else {
        this.autoSave();
        this.scene = 'ending';
      }
      return;
    }
    if (ev.dialogId) {
      this.openDialogTree(ev.dialogId, key);
      return;
    }
    if (ev.type === 'boss' && ev.enemy) {
      this.bossKey = fullKey;
      this.afterWinDialog = ev.afterWinDialog ?? null;
      this.markOpenedOnWin = !!ev.once;
      this.startBattle([ev.enemy], false, ev.flag);
    }
  }

  private rollEncounter(zone: { rate: number; groups: string[][] }): void {
    if (this.state.wardSteps > 0) { this.state.wardSteps -= 1; return; }
    if (this.rng.chance(zone.rate)) {
      const group = zone.groups[this.rng.int(0, zone.groups.length - 1)];
      this.afterWinDialog = null;
      this.markOpenedOnWin = false;
      this.startBattle(group, true);
    }
  }

  // ================= 战斗 =================

  private startBattle(enemyIds: string[], canFlee: boolean, winFlag?: string): void {
    const enemies = enemyIds.map((id, i) => makeEnemyUnit(enemyDefs[id], i));
    this.bIsBoss = enemies.some((e) => e.isBoss);
    this.battle = new Battle(this.state.party, enemies, this.rng, {
      skills, items, enemyDefs, inventory: this.state.inventory,
    }, { canFlee });
    this.winFlag = winFlag ?? null;
    this.bDone = null;
    this.bGold = 0;
    this.bAuto = false;
    this.autoTimer = 0;
    this.fx.clear();
    this.fadeAlpha = 0.6;
    this.scene = 'battle';
    this.bMode = 'msg';
    this.pumpBattle();
  }

  private pumpBattle(): void {
    const step = this.battle!.advance();
    this.pushPages(step.events);
    if (step.done && step.done !== 'running') {
      this.bDone = step.done;
      this.bAfter = 'end';
    } else if (step.actor) {
      this.bActor = step.actor;
      this.bAfter = 'command';
    } else {
      this.bAfter = 'pump';
    }
    this.bMode = 'msg';
    if (this.bPages.length === 0) this.resolveMsg();
  }

  private pushPages(events: BattleEvent[]): void {
    this.fx.push(events, (uid) => this.unitRect(uid));
    const lines: string[] = [];
    for (const e of events) {
      if (e.t === 'msg') lines.push(e.text);
      else if (e.t === 'exp') lines.push(`${this.battle!.unit(e.uid)?.name} 获得 ${e.amount} 点经验。`);
      else if (e.t === 'levelUp') {
        const u = this.battle!.unit(e.uid);
        lines.push(`${u?.name} 升到了 Lv.${e.level}！`);
        if (e.learned.length) lines.push(`习得法术：${e.learned.join('、')}！`);
        this.audio.sfx('levelup');
      } else if (e.t === 'win') { this.bGold = e.gold; lines.push(`获得 ${e.gold} 两银子。`); this.audio.sfx('win'); }
      else if (e.t === 'lose') this.audio.sfx('lose');
      else if (e.t === 'drop') lines.push(`获得装备：${equips[e.itemId]?.name ?? e.itemId}！`);
      else if (e.t === 'ward') this.state.wardSteps = 100;
      else if (e.t === 'damage') this.audio.sfx('hit');
      else if (e.t === 'heal') this.audio.sfx('heal');
      else if (e.t === 'shieldBreak') this.audio.sfx('shield');
    }
    this.bPages = [];
    for (let i = 0; i < lines.length; i += 3) this.bPages.push(lines.slice(i, i + 3).join('\n'));
    this.bPage = 0;
  }

  /** 战斗单位屏幕矩形（动态居中，FX 飘字/闪白/光环严格对齐） */
  private unitRect(uid: string): Rect | null {
    const b = this.battle;
    if (!b) return null;
    const enemies = b.units.filter((u) => u.side === 'enemy');
    const ei = enemies.findIndex((u) => u.uid === uid);
    if (ei >= 0) {
      const e = enemies[ei];
      const size = e.defId === 'donghai_longwang' ? 72 : e.defId === 'aobing' ? 62 : 48;
      const gap = enemies.length === 1 ? 0 : enemies.length === 2 ? 92 : 76;
      const totalW = (enemies.length - 1) * gap + size;
      const startX = Math.round((VIEW_W - totalW) / 2);
      const ex = startX + ei * gap;
      const ey = Math.round(16 + (72 - size) / 2);
      return { x: ex, y: ey, w: size, h: size };
    }
    const party = b.units.filter((u) => u.side === 'party');
    const pi = party.findIndex((u) => u.uid === uid);
    if (pi >= 0) return { x: 6 + pi * 124, y: 118, w: 120, h: 36 };
    return null;
  }

  private resolveMsg(): void {
    if (this.bAfter === 'command') { this.bMode = 'command'; this.bSel = 0; }
    else if (this.bAfter === 'end') this.finalizeBattle();
    else this.pumpBattle();
  }

  private finalizeBattle(): void {
    const st = this.state;
    const postDlg = this.afterWinDialog;
    for (const u of st.party) {
      if (u.status === 'sleep' || u.status === 'confusion') u.status = 'none';
      u.defending = false;
    }
    if (this.bDone === 'won') {
      st.gold += this.bGold;
      for (const e of this.battle?.units.filter((u) => u.side === 'enemy') ?? []) {
        for (const d of enemyDefs[e.defId]?.drops ?? []) st.equipBag[d] = (st.equipBag[d] ?? 0) + 1;
      }
      if (this.winFlag) st.flags[this.winFlag] = true;
      if (this.markOpenedOnWin && this.bossKey && !st.opened.includes(this.bossKey)) {
        st.opened.push(this.bossKey);
      }
      this.autoSave();
      this.scene = 'map';
      this.fadeAlpha = 0.6;
      if (postDlg) this.openDialogTree(postDlg);
    } else if (this.bDone === 'fled') {
      this.scene = 'map';
      this.fadeAlpha = 0.4;
    } else {
      this.scene = 'gameover';
    }
    this.battle = null;
    this.bossKey = null;
    this.winFlag = null;
    this.afterWinDialog = null;
    this.markOpenedOnWin = false;
  }

  private inputBattle(a: InputAction): void {
    if (this.bMode === 'msg') {
      if (a === 'start') { this.bAuto = !this.bAuto; this.autoTimer = 0; return; }
      if (a === 'a' || a === 'b') this.advancePage();
      return;
    }
    if (this.bMode === 'command') {
      const cmds = ['战斗', '法术', '物品', '防御', '撤退'];
      if (a === 'up' || a === 'left') this.bSel = (this.bSel + cmds.length - 1) % cmds.length;
      if (a === 'down' || a === 'right') this.bSel = (this.bSel + 1) % cmds.length;
      if (a === 'a') {
        const actor = this.bActor!;
        if (this.bSel === 0) this.beginTarget({ type: 'attack' }, this.battle!.alive('enemy'));
        else if (this.bSel === 1) {
          if (actor.skills.length === 0) { this.pushPages([{ t: 'msg', text: `${actor.name}不会法术！` }]); this.bAfter = 'command'; this.bMode = 'msg'; }
          else { this.bMode = 'skill'; this.bSel = 0; }
        } else if (this.bSel === 2) {
          if (this.battleItems().length === 0) { this.pushPages([{ t: 'msg', text: '没有可在战斗中使用的物品！' }]); this.bAfter = 'command'; this.bMode = 'msg'; }
          else { this.bMode = 'item'; this.bSel = 0; }
        } else if (this.bSel === 3) this.submit({ type: 'defend' });
        else this.submit({ type: 'flee' });
      }
      return;
    }
    if (this.bMode === 'skill') {
      const list = this.bActor!.skills;
      if (a === 'b') { this.bMode = 'command'; this.bSel = 1; return; }
      if (a === 'up') this.bSel = (this.bSel + list.length - 1) % list.length;
      if (a === 'down') this.bSel = (this.bSel + 1) % list.length;
      if (a === 'a') {
        const sd = skills[list[this.bSel]];
        if (this.bActor!.mp < sd.mp) return;
        const pending = { type: 'skill' as const, skillId: sd.id };
        if (sd.cures === 'dead') {
          const dead = this.battle!.units.filter((u) => u.side === 'party' && u.status === 'dead');
          if (dead.length === 0) { this.pushPages([{ t: 'msg', text: '没有倒下的同伴。' }]); this.bAfter = 'command'; this.bMode = 'msg'; }
          else this.beginTarget(pending, dead);
        } else if (sd.target === 'enemy') this.beginTarget(pending, this.battle!.alive('enemy'));
        else if (sd.target === 'ally') this.beginTarget(pending, this.battle!.alive('party'));
        else this.submit(pending);
      }
      return;
    }
    if (this.bMode === 'item') {
      const list = this.battleItems();
      if (a === 'b') { this.bMode = 'command'; this.bSel = 2; return; }
      if (a === 'up') this.bSel = (this.bSel + list.length - 1) % list.length;
      if (a === 'down') this.bSel = (this.bSel + 1) % list.length;
      if (a === 'a') {
        const it = items[list[this.bSel]];
        const pending = { type: 'item' as const, itemId: it.id };
        if (it.kind === 'treasure') this.beginTarget(pending, this.battle!.alive('enemy'));
        else this.beginTarget(pending, this.battle!.alive('party'));
      }
      return;
    }
    if (this.bMode === 'target') {
      if (a === 'b') { this.bMode = 'command'; this.bSel = 0; return; }
      if (a === 'left' || a === 'up') this.targetIdx = (this.targetIdx + this.targets.length - 1) % this.targets.length;
      if (a === 'right' || a === 'down') this.targetIdx = (this.targetIdx + 1) % this.targets.length;
      if (a === 'a') this.submit({ ...this.pending, targetUid: this.targets[this.targetIdx].uid });
    }
  }

  private advancePage(): void {
    this.bPage += 1;
    if (this.bPage >= this.bPages.length) this.resolveMsg();
  }

  private battleItems(): string[] {
    return Object.keys(this.state.inventory).filter((id) => items[id]?.battleUse && this.state.inventory[id] > 0);
  }

  private beginTarget(pending: Partial<PlayerAction>, targets: Unit[]): void {
    if (targets.length === 0) return;
    this.pending = pending;
    this.targets = targets;
    this.targetIdx = 0;
    this.bMode = 'target';
  }

  private submit(action: Partial<PlayerAction>): void {
    if (action.type === 'attack') this.audio.sfx('attack');
    const step = this.battle!.playerAct(this.bActor!.uid, action as PlayerAction);
    this.pushPages(step.events);
    if (step.done && step.done !== 'running') {
      this.bDone = step.done;
      this.bAfter = 'end';
    } else this.bAfter = 'pump';
    this.bMode = 'msg';
    if (this.bPages.length === 0) this.resolveMsg();
  }

  // ================= 渲染 =================

  private render(ctx: CanvasRenderingContext2D): void {
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#090c18';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    switch (this.scene) {
      case 'title': this.drawTitle(ctx); break;
      case 'map': this.drawMap(ctx); break;
      case 'dialog': this.drawMap(ctx); this.drawDialog(ctx); break;
      case 'shop': this.drawMap(ctx); this.drawShop(ctx); break;
      case 'save':
        if (this.saveReturnScene === 'title') this.drawTitle(ctx);
        else this.drawMap(ctx);
        this.drawSaveMenu(ctx);
        break;
      case 'battle': this.drawBattle(ctx); break;
      case 'menu': this.drawMap(ctx); this.drawMenu(ctx); break;
      case 'gameover': this.drawGameOver(ctx); break;
      case 'ending': this.drawEnding(ctx); break;
    }
    if (this.fadeAlpha > 0) {
      ctx.fillStyle = `rgba(9,12,24,${this.fadeAlpha.toFixed(2)})`;
      ctx.fillRect(0, 0, VIEW_W, GAME_H);
    }
    drawControls(ctx, this.activeBtn);
  }

  private text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, color = '#f7f2e4', size = 10, bold = false): void {
    ctx.fillStyle = color;
    ctx.font = `${bold ? 'bold ' : ''}${size}px sans-serif`;
    ctx.textBaseline = 'top';
    ctx.fillText(s, x, y);
  }

  private textCenter(ctx: CanvasRenderingContext2D, s: string, y: number, color = '#f7f2e4', size = 10, bold = false): void {
    ctx.fillStyle = color;
    ctx.font = `${bold ? 'bold ' : ''}${size}px sans-serif`;
    ctx.textBaseline = 'top';
    const w = ctx.measureText(s).width;
    ctx.fillText(s, Math.round((VIEW_W - w) / 2), y);
  }

  private wrap(s: string, n: number): string[] {
    const out: string[] = [];
    for (const para of s.split('\n')) {
      for (let i = 0; i < para.length; i += n) out.push(para.slice(i, i + n));
      if (para.length === 0) out.push('');
    }
    return out;
  }

  private drawTitle(ctx: CanvasRenderingContext2D): void {
    // 像素全屏海天晚霞背景
    drawFullOceanBg(ctx, this.elapsed * 0.7);
    // 龙王远景剪影与哪吒肖像
    const lw = this.sprites.enemy('donghai_longwang');
    ctx.globalAlpha = 0.28;
    ctx.drawImage(lw, 174, 128, 76, 76);
    ctx.globalAlpha = 1;
    const nz = this.sprites.portrait('nezha');
    if (nz) ctx.drawImage(nz, 16, 134, 42, 42);

    // 标题匾额
    drawPanel(ctx, 28, 24, VIEW_W - 56, 62, '#f5c542');
    this.textCenter(ctx, '哪吒伏魔录', 36, '#1a0a00', 22, true);
    this.textCenter(ctx, '哪吒伏魔录', 34, '#f5c542', 22, true);
    this.textCenter(ctx, '第一章 · 哪吒闹海', 62, '#a8e6ff', 10);

    // 菜单框
    drawPanel(ctx, 72, 126, 112, this.hasSave ? 58 : 36);
    this.text(ctx, `${this.titleSel === 0 ? '▶ ' : '   '}新的旅程`, 88, 138, this.titleSel === 0 ? '#ffe794' : '#c0d0e0', 11, this.titleSel === 0);
    if (this.hasSave) {
      this.text(ctx, `${this.titleSel === 1 ? '▶ ' : '   '}继续旅程`, 88, 160, this.titleSel === 1 ? '#ffe794' : '#c0d0e0', 11, this.titleSel === 1);
    }
    this.textCenter(ctx, '方向键选择 · A / 点击 确认', 208, '#eef8ff', 9);
  }

  private drawMap(ctx: CanvasRenderingContext2D): void {
    const m = this.currentMap();
    const anim = Math.floor(this.elapsed * 2.2);
    const camX = Math.max(0, Math.min(this.state.pos.x * TILE - 120, Math.max(0, m.w * TILE - VIEW_W)));
    const camY = Math.max(0, Math.min(this.state.pos.y * TILE - 112, Math.max(0, m.h * TILE - GAME_H)));

    // 若地图小于视口，居中偏移
    const ox = m.w * TILE < VIEW_W ? Math.floor((VIEW_W - m.w * TILE) / 2) : -camX;
    const oy = m.h * TILE < GAME_H ? Math.floor((GAME_H - m.h * TILE) / 2) : -camY;

    ctx.fillStyle = m.theme === 'palace' ? '#0a1d3d' : '#122038';
    ctx.fillRect(0, 0, VIEW_W, GAME_H);

    for (let y = 0; y < m.h; y++) {
      for (let x = 0; x < m.w; x++) {
        const sx = x * TILE + ox;
        const sy = y * TILE + oy;
        if (sx < -TILE || sy < -TILE || sx > VIEW_W || sy > GAME_H) continue;
        const ch = m.rows[y][x];
        ctx.drawImage(this.sprites.tile(m.theme, ch, anim), sx, sy, TILE, TILE);
      }
    }

    // 传送点
    for (const [key, w] of Object.entries(m.warps)) {
      const [x, y] = key.split(',').map(Number);
      ctx.drawImage(this.sprites.warpTile(w.style, anim), x * TILE + ox, y * TILE + oy, TILE, TILE);
    }

    // 事件标记
    for (const [key, ev] of Object.entries(m.events)) {
      const [x, y] = key.split(',').map(Number);
      const sx = x * TILE + ox;
      const sy = y * TILE + oy;
      if (ev.type === 'chest') {
        ctx.drawImage(this.sprites.chest(this.isEventClosed(key, ev)), sx, sy, TILE, TILE);
        continue;
      }
      if (this.isEventClosed(key, ev)) continue;
      if (ev.type === 'exit') {
        ctx.drawImage(this.sprites.boat(), sx, sy, TILE, TILE);
      } else {
        const sp = ev.sprite ?? (ev.type === 'inn' ? 'innkeeper' : ev.type === 'shop' ? 'merchant' : ev.type === 'boss' ? 'longwang' : 'villager');
        ctx.drawImage(this.sprites.npc(sp), sx, sy, TILE, TILE);
        if (ev.type === 'inn') {
          ctx.fillStyle = '#a0261e';
          ctx.fillRect(sx - 3, sy - 11, 22, 10);
          ctx.strokeStyle = '#f5c542';
          ctx.lineWidth = 1;
          ctx.strokeRect(sx - 3 + 0.5, sy - 11 + 0.5, 21, 9);
          this.text(ctx, '客栈', sx, sy - 10, '#ffe794', 8);
        } else if (ev.type === 'shop') {
          const label = ev.shopId === 'item_shop' ? '药铺' : '铁匠';
          ctx.fillStyle = '#1b5a78';
          ctx.fillRect(sx - 3, sy - 11, 22, 10);
          ctx.strokeStyle = '#8ecbe8';
          ctx.lineWidth = 1;
          ctx.strokeRect(sx - 3 + 0.5, sy - 11 + 0.5, 21, 9);
          this.text(ctx, label, sx, sy - 10, '#fff', 8);
        }
      }
    }

    // 玩家哪吒
    const px = this.state.pos.x * TILE + ox;
    const py = this.state.pos.y * TILE + oy;
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(px + 3, py + 13, 10, 3);
    ctx.drawImage(this.sprites.player(this.state.dir, this.walkStep), px, py, TILE, TILE);

    // 顶部 HUD
    drawPanel(ctx, 2, 2, 134, 18);
    this.text(ctx, m.name, 7, 6, '#ffe794', 9, true);
    ctx.drawImage(this.sprites.icon('gold'), 62, 6, 8, 8);
    this.text(ctx, `${this.state.gold}`, 72, 6, '#fff', 9);
    this.text(ctx, 'START', 103, 7, '#9ab', 8);
    if (this.state.wardSteps > 0) {
      drawPanel(ctx, 140, 2, 64, 18, '#6fe4ff');
      this.text(ctx, `结界 ${this.state.wardSteps}步`, 146, 6, '#7fe7ff', 8);
    }
  }

  private drawDialog(ctx: CanvasRenderingContext2D): void {
    const simple = this.dlgSimplePages;
    if (simple) {
      drawPanel(ctx, 4, 162, VIEW_W - 8, 74);
      const lines = this.wrap(simple[this.dlgSimpleIdx] ?? '', 21);
      lines.slice(0, 4).forEach((l, i) => this.text(ctx, l, 12, 172 + i * 14, '#fff', 10));
      this.text(ctx, '▼', VIEW_W - 20, 220, '#f5c542', 10);
      return;
    }
    const node = this.dlgNode;
    if (!node) return;
    const port = node.portrait ? this.sprites.portrait(node.portrait) : null;

    // 选项悬浮窗（如有）
    if (this.dlgChoices.length > 0) {
      const h = 10 + this.dlgChoices.length * 16;
      const y = 160 - h - 2;
      drawPanel(ctx, 92, y, 160, h);
      this.dlgChoices.forEach((c, i) => {
        const active = this.dlgChoiceSel === i;
        this.text(ctx, `${active ? '▶' : ' '} ${c.label}`, 99, y + 6 + i * 16, active ? '#ffe794' : '#c0c8d8', 9, active);
      });
    }

    drawPanel(ctx, 4, 160, VIEW_W - 8, 76);
    if (node.speaker) {
      drawPanel(ctx, 8, 145, Math.min(96, 18 + node.speaker.length * 10), 17, '#f5c542');
      this.text(ctx, node.speaker, 14, 149, '#ffe794', 9, true);
    }
    let tx = 12;
    let wrapN = 21;
    if (port) {
      drawPanel(ctx, 10, 172, 42, 42, '#8899bb');
      ctx.drawImage(port, 15, 177, 32, 32);
      tx = 58;
      wrapN = 16;
    }
    const lines = this.wrap(node.text, wrapN);
    lines.slice(0, 4).forEach((l, i) => this.text(ctx, l, tx, 170 + i * 15, '#fff', 10));
    if (this.dlgChoices.length === 0) {
      this.text(ctx, '▼', VIEW_W - 20, 220, '#f5c542', 10);
    }
  }

  private drawShop(ctx: CanvasRenderingContext2D): void {
    const shop = this.activeShop;
    if (!shop) return;
    drawPanel(ctx, 8, 10, VIEW_W - 16, 222);
    this.text(ctx, shop.name, 18, 17, '#ffe794', 12, true);
    ctx.drawImage(this.sprites.icon('gold'), 164, 18, 8, 8);
    this.text(ctx, `${this.state.gold} 两`, 175, 18, '#fff', 10);

    // 购买 / 出售标签
    this.text(ctx, this.shopTab === 'buy' ? '【购买】' : '  购买  ', 18, 36, this.shopTab === 'buy' ? '#6fe4ff' : '#667', 10, this.shopTab === 'buy');
    this.text(ctx, this.shopTab === 'sell' ? '【出售】' : '  出售  ', 82, 36, this.shopTab === 'sell' ? '#6fe4ff' : '#667', 10, this.shopTab === 'sell');
    this.text(ctx, '←→切换', 182, 38, '#a8c0dd', 8);

    ctx.fillStyle = '#334870';
    ctx.fillRect(14, 52, VIEW_W - 28, 1);

    if (this.shopTab === 'buy') {
      const list = shop.goods;
      const start = Math.max(0, Math.min(this.shopSel - 2, list.length - 5));
      let desc = '';
      list.slice(start, start + 5).forEach((id, i) => {
        const idx = start + i;
        const active = this.shopSel === idx;
        const it = shop.kind === 'item' ? items[id] : undefined;
        const eq = shop.kind === 'equip' ? equips[id] : undefined;
        const name = it?.name ?? eq?.name ?? id;
        const price = it?.price ?? eq?.price ?? 0;
        const owned = shop.kind === 'item' ? (this.state.inventory[id] ?? 0) : (this.state.equipBag[id] ?? 0);
        const icoName = shop.kind === 'item' ? 'potion' : (eq?.slot ?? 'weapon');
        const y = 60 + i * 24;
        if (active) {
          ctx.fillStyle = '#253c70';
          ctx.fillRect(14, y - 2, VIEW_W - 28, 20);
          desc = `${it?.desc ?? eq?.desc ?? ''}  (持有:${owned})`;
        }
        ctx.drawImage(this.sprites.icon(icoName), 22, y + 3, 8, 8);
        this.text(ctx, name, 34, y + 2, active ? '#ffe794' : '#e0e6f0', 10, active);
        this.text(ctx, `${price}两`, 188, y + 2, this.state.gold >= price ? '#fff' : '#e74c3c', 10);
      });
      ctx.fillStyle = '#334870';
      ctx.fillRect(14, 184, VIEW_W - 28, 1);
      this.text(ctx, this.shopMsg || desc, 18, 192, this.shopMsg ? '#7ef2b8' : '#a8c0dd', 9);
    } else {
      const list = this.sellList();
      if (list.length === 0) {
        this.text(ctx, '（没有可出售的物品或闲置装备）', 24, 90, '#789', 10);
      } else {
        const start = Math.max(0, Math.min(this.shopSel - 2, list.length - 5));
        list.slice(start, start + 5).forEach((row, i) => {
          const idx = start + i;
          const active = this.shopSel === idx;
          const y = 60 + i * 24;
          if (active) {
            ctx.fillStyle = '#253c70';
            ctx.fillRect(14, y - 2, VIEW_W - 28, 20);
          }
          const icoName = row.kind === 'item' ? 'potion' : (equips[row.id]?.slot ?? 'weapon');
          ctx.drawImage(this.sprites.icon(icoName), 22, y + 3, 8, 8);
          this.text(ctx, `${row.name} ×${row.qty}`, 34, y + 2, active ? '#ffe794' : '#e0e6f0', 10, active);
          this.text(ctx, `+${row.price}两`, 182, y + 2, '#7ef2b8', 10);
        });
      }
      ctx.fillStyle = '#334870';
      ctx.fillRect(14, 184, VIEW_W - 28, 1);
      this.text(ctx, this.shopMsg || '出售价格为原价五折（秘宝不可出售）', 18, 192, this.shopMsg ? '#7ef2b8' : '#a8c0dd', 9);
    }
    this.text(ctx, 'A交易  B离开店铺', 80, 212, '#789', 9);
  }

  private drawSaveMenu(ctx: CanvasRenderingContext2D): void {
    const metas = listSaveMetas(this.platform);
    const minSlot = this.saveMode === 'save' ? 1 : 0;
    drawPanel(ctx, 12, 16, VIEW_W - 24, 208);
    this.textCenter(ctx, this.saveMode === 'save' ? '— 记录进度 —' : '— 读取进度 —', 24, '#ffe794', 12, true);

    for (let slot = minSlot; slot < SAVE_SLOTS; slot++) {
      const idx = slot - minSlot;
      const y = 50 + idx * 38;
      const active = this.saveSel === slot;
      const meta = metas[slot];
      drawPanel(ctx, 22, y, VIEW_W - 44, 32, active ? '#f5c542' : '#4a5f88');
      const slotLabel = slot === 0 ? '自动' : `槽${slot}`;
      this.text(ctx, `${active ? '▶' : ' '}${slotLabel}`, 28, y + 5, active ? '#ffe794' : '#9ab', 9, active);
      if (meta) {
        this.text(ctx, `${meta.mapName}  ${meta.leaderName} Lv.${meta.leaderLevel}`, 66, y + 4, '#fff', 9);
        this.text(ctx, `${meta.partyCount}人  ${meta.gold}两  ${meta.savedAt}`, 66, y + 17, '#a8c0dd', 8);
      } else {
        this.text(ctx, '— 空存档位 —', 86, y + 10, '#667', 9);
      }
    }
    this.textCenter(ctx, this.saveMode === 'save' ? 'A保存至选中槽位  B返回' : 'A读取选中存档  B返回', 204, '#8899bb', 9);
  }

  private drawMenu(ctx: CanvasRenderingContext2D): void {
    drawPanel(ctx, 10, 12, VIEW_W - 20, 216);
    if (this.menuMode === 'main') {
      this.textCenter(ctx, '— 菜单 —', 20, '#ffe794', 12, true);
      const opts = ['状态', '物品', '法术', '装备', '存档', '读档', `音效:${this.state.sound ? '开' : '关'}`, '返回'];
      opts.forEach((s, i) => {
        const x = 36 + (i % 2) * 102;
        const y = 50 + Math.floor(i / 2) * 32;
        const active = this.menuSel === i;
        this.text(ctx, `${active ? '▶' : ' '} ${s}`, x, y, active ? '#ffe794' : '#9ab', 11, active);
      });
      this.textCenter(ctx, `当前地点：${this.currentMap().name}   银两：${this.state.gold}`, 186, '#a8c0dd', 9);
      this.textCenter(ctx, 'A确认  B返回地图', 206, '#667', 9);
      return;
    }

    if (this.menuMode === 'status') {
      this.textCenter(ctx, '— 队伍状态 —', 20, '#ffe794', 12, true);
      this.state.party.forEach((u, i) => {
        const y = 42 + i * 82;
        const port = this.sprites.portrait(u.defId);
        if (port) {
          drawPanel(ctx, 20, y, 36, 36, '#789');
          ctx.drawImage(port, 24, y + 4, 28, 28);
        }
        this.text(ctx, `${u.name}  Lv.${u.level}`, 62, y + 1, u.color, 11, true);
        if (u.status !== 'none') this.text(ctx, statusName(u.status), 184, y + 2, '#e74c3c', 9);
        this.text(ctx, `体 ${u.hp}/${u.base.hp}`, 62, y + 16, '#fff', 9);
        drawBar(ctx, 118, y + 18, 52, 5, u.hp / u.base.hp, '#52d672');
        this.text(ctx, `法 ${u.mp}/${u.base.mp}`, 62, y + 28, '#9fdfff', 9);
        drawBar(ctx, 118, y + 30, 52, 5, u.base.mp > 0 ? u.mp / u.base.mp : 0, '#4ca6ff');
        this.text(ctx, `攻${atkOf(u)}  防${defOf(u)}  敏${agilityOf(u)}  经验${u.exp}/${expNeed(u.level)}`, 20, y + 44, '#c0d0e0', 9);
        const eq = SLOTS.map((s, k) => `${SLOT_NAMES[k]}:${equips[u.equips?.[s] ?? '']?.name ?? '无'}`).join(' ');
        this.text(ctx, eq, 20, y + 58, '#8ec9a4', 8);
      });
      this.textCenter(ctx, 'A / B 返回', 208, '#667', 9);
      return;
    }

    if (this.menuMode === 'item' || this.menuMode === 'itemTarget') {
      const list = Object.keys(this.state.inventory).filter((id) => this.state.inventory[id] > 0 && items[id]);
      this.textCenter(ctx, this.menuMode === 'item' ? '— 物品 —' : '— 选择使用对象 —', 20, '#ffe794', 12, true);
      if (this.menuMode === 'item') {
        if (list.length === 0) this.text(ctx, '（背包空空如也）', 72, 90, '#789', 10);
        else {
          const start = Math.max(0, Math.min(this.itemSel - 2, list.length - 5));
          let desc = '';
          list.slice(start, start + 5).forEach((id, i) => {
            const idx = start + i;
            const active = this.itemSel === idx;
            const it = items[id];
            const y = 46 + i * 24;
            if (active) { ctx.fillStyle = '#253c70'; ctx.fillRect(18, y - 2, VIEW_W - 36, 20); desc = it.desc; }
            ctx.drawImage(this.sprites.icon(it.kind === 'treasure' ? 'treasure' : 'potion'), 24, y + 3, 8, 8);
            this.text(ctx, `${it.name}  ×${this.state.inventory[id]}`, 38, y + 2, active ? '#ffe794' : '#e0e6f0', 10, active);
          });
          this.text(ctx, this.menuMsg || desc, 22, 180, this.menuMsg ? '#7ef2b8' : '#a8c0dd', 9);
        }
      } else {
        this.state.party.forEach((u, i) => {
          const y = 58 + i * 38;
          const active = this.targetSel === i;
          this.text(ctx, `${active ? '▶' : ' '} ${u.name}  体${u.hp}/${u.base.hp} 法${u.mp}/${u.base.mp}`, 28, y, active ? '#ffe794' : '#9ab', 10, active);
        });
      }
      this.textCenter(ctx, 'A使用  B返回', 206, '#667', 9);
      return;
    }

    if (this.menuMode === 'skillChar') {
      this.textCenter(ctx, '— 法术：选择施法者 —', 20, '#ffe794', 12, true);
      this.state.party.forEach((u, i) => {
        const y = 60 + i * 38;
        const active = this.skillChar === i;
        this.text(ctx, `${active ? '▶' : ' '} ${u.name}  法力 ${u.mp}/${u.base.mp}`, 40, y, active ? '#ffe794' : '#9ab', 11, active);
      });
      this.textCenter(ctx, 'A选择  B返回', 206, '#667', 9);
      return;
    }

    if (this.menuMode === 'skill' || this.menuMode === 'skillTarget') {
      const caster = this.state.party[this.skillChar];
      const list = caster.skills.filter((sid) => skills[sid] && canCastInField(skills[sid]));
      this.textCenter(ctx, this.menuMode === 'skill' ? `— ${caster.name} 的法术 —` : '— 选择目标 —', 20, '#ffe794', 12, true);
      if (this.menuMode === 'skill') {
        if (list.length === 0) this.text(ctx, '（没有可在大地图施展的法术）', 36, 90, '#789', 10);
        else {
          const start = Math.max(0, Math.min(this.skillSel - 2, list.length - 5));
          let desc = '';
          list.slice(start, start + 5).forEach((sid, i) => {
            const idx = start + i;
            const sd = skills[sid];
            const active = this.skillSel === idx;
            const ok = caster.mp >= sd.mp;
            const y = 46 + i * 24;
            if (active) { ctx.fillStyle = '#253c70'; ctx.fillRect(18, y - 2, VIEW_W - 36, 20); desc = sd.desc; }
            this.text(ctx, `${sd.name}   MP ${sd.mp}`, 28, y + 2, ok ? (active ? '#ffe794' : '#e0e6f0') : '#556', 10, active);
          });
          this.text(ctx, this.menuMsg || desc, 22, 180, this.menuMsg ? '#7ef2b8' : '#a8c0dd', 9);
        }
      } else {
        this.state.party.forEach((u, i) => {
          const y = 58 + i * 38;
          const active = this.targetSel === i;
          this.text(ctx, `${active ? '▶' : ' '} ${u.name}  体${u.hp}/${u.base.hp}`, 32, y, active ? '#ffe794' : '#9ab', 10, active);
        });
      }
      this.textCenter(ctx, 'A施展  B返回', 206, '#667', 9);
      return;
    }

    if (this.menuMode === 'equip') {
      this.textCenter(ctx, '— 装备：选择角色 —', 20, '#ffe794', 12, true);
      this.state.party.forEach((u, i) => {
        const y = 58 + i * 42;
        const active = this.equipChar === i;
        this.text(ctx, `${active ? '▶' : ' '} ${u.name}  攻${atkOf(u)} 防${defOf(u)} 敏${agilityOf(u)}`, 28, y, active ? '#ffe794' : '#9ab', 11, active);
      });
      this.textCenter(ctx, 'A选槽位  B返回', 206, '#667', 9);
      return;
    }

    const u = this.state.party[this.equipChar];
    if (this.menuMode === 'slot') {
      this.textCenter(ctx, `— ${u.name} 的槽位 —`, 20, '#ffe794', 12, true);
      SLOTS.forEach((s, i) => {
        const y = 56 + i * 34;
        const cur = equips[u.equips?.[s] ?? '']?.name ?? '（空）';
        const active = this.equipSlot === i;
        ctx.drawImage(this.sprites.icon(s), 26, y + 2, 8, 8);
        this.text(ctx, `${active ? '▶' : ' '} ${SLOT_NAMES[i]}：${cur}`, 38, y, active ? '#ffe794' : '#e0e6f0', 10, active);
      });
      this.textCenter(ctx, `当前面板：攻${atkOf(u)} 防${defOf(u)} 敏${agilityOf(u)}`, 176, '#a8c0dd', 9);
      this.textCenter(ctx, 'A换装  B返回', 206, '#667', 9);
      return;
    }

    // list + 属性对比
    const slot = SLOTS[this.equipSlot];
    const list = this.equipCandidates();
    this.textCenter(ctx, `— ${SLOT_NAMES[this.equipSlot]}：${u.name} —`, 20, '#ffe794', 12, true);
    const start = Math.max(0, Math.min(this.equipListSel - 2, list.length - 5));
    list.slice(start, start + 5).forEach((id, i) => {
      const idx = start + i;
      const active = this.equipListSel === idx;
      const e = id ? equips[id] : null;
      const label = e ? `${e.name}  ${e.atk ? `攻+${e.atk}` : ''}${e.def ? `防+${e.def}` : ''}${e.agi ? `敏+${e.agi}` : ''}` : '（卸下装备）';
      const y = 48 + i * 24;
      if (active) { ctx.fillStyle = '#253c70'; ctx.fillRect(18, y - 2, VIEW_W - 36, 20); }
      this.text(ctx, `${active ? '▶' : ' '} ${label}`, 24, y + 2, active ? '#ffe794' : '#c0c8d8', 10, active);
    });
    // 预览换装后的面板变化
    const chosenId = list[this.equipListSel];
    const oldEq = equips[u.equips?.[slot] ?? ''];
    const newEq = chosenId ? equips[chosenId] : undefined;
    const dAtk = (newEq?.atk ?? 0) - (oldEq?.atk ?? 0);
    const dDef = (newEq?.def ?? 0) - (oldEq?.def ?? 0);
    const dAgi = (newEq?.agi ?? 0) - (oldEq?.agi ?? 0);
    const preview = [
      dAtk !== 0 ? `攻${atkOf(u)}→${atkOf(u) + dAtk}` : '',
      dDef !== 0 ? `防${defOf(u)}→${defOf(u) + dDef}` : '',
      dAgi !== 0 ? `敏${agilityOf(u)}→${agilityOf(u) + dAgi}` : '',
    ].filter(Boolean).join('  ') || '属性无变化';
    this.textCenter(ctx, preview, 182, '#7ef2b8', 9);
    this.textCenter(ctx, 'A装备  B返回', 206, '#667', 9);
  }

  private drawBattle(ctx: CanvasRenderingContext2D): void {
    const b = this.battle;
    if (!b) return;
    const off = this.fx.offset();
    ctx.save();
    ctx.translate(off.x, off.y);

    // 像素战斗背景
    drawBattleBg(ctx, this.currentMap().theme, this.elapsed);

    // 敌人立绘
    const enemies = b.units.filter((u) => u.side === 'enemy');
    enemies.forEach((e) => {
      const r = this.unitRect(e.uid);
      if (!r) return;
      if (e.status === 'dead') {
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.fillRect(r.x + 6, r.y + r.h - 6, r.w - 12, 5);
        return;
      }
      // 接地阴影
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(r.x + 6, r.y + r.h - 3, r.w - 12, 5);
      // 呼吸微动
      const bob = Math.round(Math.sin(this.elapsed * 3.5 + r.x * 0.05) * 1.5);
      ctx.drawImage(this.sprites.enemy(e.defId), r.x, r.y + bob, r.w, r.h);

      // Boss 护海神罩动态光环
      if (e.shieldItem) {
        const pulse = 0.55 + 0.35 * Math.sin(this.elapsed * 6);
        ctx.strokeStyle = `rgba(111,228,255,${pulse.toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.strokeRect(r.x - 4, r.y - 4 + bob, r.w + 8, r.h + 8);
        this.text(ctx, '护海神罩', r.x + Math.round(r.w / 2) - 18, Math.max(3, r.y - 14), '#7fe7ff', 8, true);
      }

      this.text(ctx, e.name, r.x + Math.max(0, Math.round((r.w - e.name.length * 9) / 2)), r.y + r.h + 3, '#fff', 9, true);
      drawBar(ctx, r.x + 4, r.y + r.h + 15, r.w - 8, 4, e.hp / e.base.hp, '#e84a3c');
      if (e.status !== 'none') this.text(ctx, statusName(e.status), r.x + r.w - 18, r.y + 2, '#ffe794', 8, true);
      if (this.bMode === 'target' && this.targets[this.targetIdx]?.uid === e.uid) {
        this.text(ctx, '▼', r.x + Math.round(r.w / 2) - 5, Math.max(1, r.y - 13 + bob), '#f5c542', 12);
      }
    });

    // 我方状态行
    drawPanel(ctx, 0, 114, VIEW_W, 42);
    const party = b.units.filter((u) => u.side === 'party');
    party.forEach((u, i) => {
      const x = 6 + i * 124;
      const active = this.bActor?.uid === u.uid && this.bMode !== 'msg';
      this.text(ctx, `${active ? '▶' : ''}${u.name} Lv${u.level}`, x, 119, u.status === 'dead' ? '#667' : (active ? '#ffe794' : '#fff'), 9, active);
      if (u.status !== 'none') this.text(ctx, statusName(u.status), x + 88, 119, '#ff8a33', 8);
      this.text(ctx, `体${u.hp}`, x, 132, '#c8f8d0', 8);
      drawBar(ctx, x + 30, 134, 34, 4, u.hp / u.base.hp, '#52d672');
      this.text(ctx, `法${u.mp}`, x + 68, 132, '#b5e6ff', 8);
      drawBar(ctx, x + 92, 134, 24, 4, u.base.mp > 0 ? u.mp / u.base.mp : 0, '#4ca6ff');
      if (this.bMode === 'target' && this.targets[this.targetIdx]?.uid === u.uid) {
        this.text(ctx, '▼', x + 46, 104, '#f5c542', 12);
      }
    });

    // 消息窗
    drawPanel(ctx, 0, 156, VIEW_W, 44);
    if (this.bMode === 'msg') {
      const page = this.bPages[this.bPage] ?? '';
      page.split('\n').slice(0, 3).forEach((l, i) => this.text(ctx, l, 8, 161 + i * 11, '#fff', 9));
      this.text(ctx, '▼', VIEW_W - 18, 183, '#f5c542', 9);
      this.text(ctx, `自动:${this.bAuto ? '开' : '关'}(START)`, 152, 184, '#a8c0dd', 8);
    } else if (this.bMode === 'target') {
      this.text(ctx, `选择目标：${this.targets[this.targetIdx]?.name ?? ''}`, 8, 163, '#ffe794', 10, true);
      this.text(ctx, '←→切换  A确认  B取消', 8, 179, '#a8c0dd', 9);
    } else {
      this.text(ctx, `${this.bActor?.name ?? ''} 的回合`, 8, 163, '#ffe794', 10, true);
      this.text(ctx, `第 ${b.round} 回合`, 8, 179, '#a8c0dd', 9);
    }

    // 指令/子菜单
    drawPanel(ctx, 0, 200, VIEW_W, 40);
    if (this.bMode === 'command') {
      ['战斗', '法术', '物品', '防御', '撤退'].forEach((s, i) => {
        const active = this.bSel === i;
        this.text(ctx, `${active ? '▶' : ' '}${s}`, 6 + i * 49, 213, active ? '#ffe794' : '#9ab', 10, active);
      });
    } else if (this.bMode === 'skill') {
      const list = this.bActor!.skills;
      const start = Math.max(0, Math.min(this.bSel - 1, list.length - 2));
      list.slice(start, start + 2).forEach((sid, i) => {
        const sd = skills[sid];
        const idx = start + i;
        const ok = this.bActor!.mp >= sd.mp;
        const active = this.bSel === idx;
        this.text(ctx, `${active ? '▶' : ' '}${sd.name} MP${sd.mp} ${sd.desc}`, 8, 206 + i * 15, ok ? (active ? '#ffe794' : '#c0c8d8') : '#556', 9, active);
      });
    } else if (this.bMode === 'item') {
      const list = this.battleItems();
      const start = Math.max(0, Math.min(this.bSel - 1, list.length - 2));
      list.slice(start, start + 2).forEach((id, i) => {
        const it = items[id];
        const idx = start + i;
        const active = this.bSel === idx;
        this.text(ctx, `${active ? '▶' : ' '}${it.name} ×${this.state.inventory[id]}  ${it.desc}`, 8, 206 + i * 15, active ? '#ffe794' : '#c0c8d8', 9, active);
      });
    }

    this.fx.draw(ctx);
    ctx.restore();
  }

  private drawGameOver(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#1c0608';
    ctx.fillRect(0, 0, VIEW_W, GAME_H);
    drawPanel(ctx, 28, 66, VIEW_W - 56, 108, '#e74c3c');
    this.textCenter(ctx, '胜败乃兵家常事', 88, '#ff6655', 15, true);
    this.textCenter(ctx, '按 A 从最近存档重新出发', 132, '#d6dce8', 10);
  }

  private drawEnding(ctx: CanvasRenderingContext2D): void {
    drawFullOceanBg(ctx, this.elapsed * 0.5);
    const nz = this.sprites.portrait('nezha');
    const ln = this.sprites.portrait('longnv');
    if (nz) ctx.drawImage(nz, 76, 14, 34, 34);
    if (ln) ctx.drawImage(ln, 146, 14, 34, 34);
    drawPanel(ctx, 18, 56, VIEW_W - 36, 152, '#f5c542');
    this.textCenter(ctx, '第一章 · 哪吒闹海 · 完', 70, '#ffe794', 14, true);
    this.textCenter(ctx, '东海龙王伏诛，陈塘关重归安宁。', 104, '#fff', 10);
    this.textCenter(ctx, '但哪吒的命运，才刚刚开始……', 124, '#fff', 10);
    this.textCenter(ctx, '（敬请期待：地府十殿 · 莲花重生）', 154, '#a8e6ff', 9);
    this.textCenter(ctx, '按 A 返回标题', 182, '#ffe794', 10);
  }
}
