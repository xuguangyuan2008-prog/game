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
  buyGoods, canCastInField, castFieldSkill, currentObjective, sellGoods, sellPrice, useFieldItem,
  type MapEvent, type ShopDef, type WorldMap,
} from '../core/world.ts';
import {
  hasAnySave, listSaveMetas, migrateV1IfNeeded, readSaveSlot, SAVE_SLOTS, writeSaveSlot,
} from '../core/save.ts';
import { characters, dialogTrees, enemyDefs, equips, items, maps, shops, skills } from './data.ts';
import { Fx, type Rect } from './fx.ts';
import { AudioBus, type MusicTrack } from './audio.ts';
import { SpriteAtlas } from './sprites.ts';
import {
  drawAreaBanner, drawBar, drawBattleBg, drawControls, drawFullOceanBg, drawPanel,
  drawReticle, drawScrollArrows, drawWoodPlaque, fillEllipse, FONT_TITLE, FONT_UI,
  roundRectPath, SDV, strokeEllipse,
} from './ui.ts';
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
const MOVE_DUR = 0.125;
const TYPE_SPEED = 58; // 对话打字机：约 58 字/秒
const SLOTS: EquipSlot[] = ['weapon', 'armor', 'shoes'];
const SLOT_NAMES = ['武器', '防具', '鞋具'];

interface DustPuff { x: number; y: number; vx: number; vy: number; age: number; ttl: number }
interface AreaBanner { text: string; age: number; ttl: number }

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
  private moveFrom: { x: number; y: number } | null = null;
  private moveT = 1;
  private dust: DustPuff[] = [];
  private areaBanner: AreaBanner | null = null;
  private battleIntro = 0;
  private hpTrail = new Map<string, number>();
  private gameoverSel = 0;

  // 对话（简单提示 + 对话树统一）
  private dlgNode: DialogNode | null = null;
  private dlgChoices: DialogChoice[] = [];
  private dlgChoiceSel = 0;
  private dlgContextKey: string | null = null;
  private dlgSimplePages: string[] | null = null;
  private dlgSimpleIdx = 0;
  private dlgSimpleAfter: (() => void) | null = null;
  private dlgReturnScene: Scene = 'map';
  private dlgChars = 0;
  private dlgSoundTick = 0;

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
      if (this.battleIntro > 0) this.battleIntro = Math.max(0, this.battleIntro - dt);
      if (this.moveT < 1) {
        this.moveT = Math.min(1, this.moveT + dt / MOVE_DUR);
        if (this.moveT >= 1) this.moveFrom = null;
      }
      if (this.dust.length > 0) {
        for (const p of this.dust) {
          p.age += dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        }
        this.dust = this.dust.filter((p) => p.age < p.ttl);
      }
      if (this.areaBanner) {
        this.areaBanner.age += dt;
        if (this.areaBanner.age >= this.areaBanner.ttl) this.areaBanner = null;
      }
      if (this.scene === 'dialog') {
        const fullLen = this.activeDialogText().length;
        if (this.dlgChars < fullLen) {
          const prev = Math.floor(this.dlgChars);
          this.dlgChars = Math.min(fullLen, this.dlgChars + dt * TYPE_SPEED);
          const cur = Math.floor(this.dlgChars);
          if (cur > prev) {
            this.dlgSoundTick += cur - prev;
            if (this.dlgSoundTick >= 3) {
              this.dlgSoundTick = 0;
              this.audio.sfx('type');
            }
          }
        }
      }
      if (this.battle) {
        for (const u of this.battle.units) {
          const prev = this.hpTrail.get(u.uid);
          if (prev === undefined || prev < u.hp) {
            this.hpTrail.set(u.uid, u.hp);
          } else if (prev > u.hp) {
            const drop = Math.max(u.base.hp * dt * 0.45, (prev - u.hp) * dt * 3.5);
            this.hpTrail.set(u.uid, Math.max(u.hp, prev - drop));
          }
        }
      }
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
        if (a === 'up') this.gameoverSel = (this.gameoverSel + 2) % 3;
        else if (a === 'down') this.gameoverSel = (this.gameoverSel + 1) % 3;
        else if (a === 'a') {
          if (this.gameoverSel === 0) {
            if (!this.loadLatest()) this.state = this.freshState();
            this.scene = 'map';
            this.fadeAlpha = 0.8;
            this.showAreaBanner(this.currentMap().name);
          } else if (this.gameoverSel === 1) {
            this.openSaveMenu('load', 'gameover');
          } else {
            this.scene = 'title';
            this.hasSave = hasAnySave(this.platform);
            this.titleSel = 0;
          }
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
        this.moveFrom = null;
        this.moveT = 1;
        this.dust = [];
        this.scene = 'map';
        this.fadeAlpha = 0.9;
        this.showAreaBanner(this.currentMap().name);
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

  private showAreaBanner(text: string): void {
    this.areaBanner = { text, age: 0, ttl: 2.0 };
  }

  private activeDialogText(): string {
    if (this.dlgSimplePages) return this.dlgSimplePages[this.dlgSimpleIdx] ?? '';
    return this.dlgNode?.text ?? '';
  }

  private resetDialogTyping(): void {
    this.dlgChars = 0;
    this.dlgSoundTick = 0;
  }

  private openDialog(pages: string[], after?: () => void, returnScene: Scene = 'map'): void {
    this.dlgNode = null;
    this.dlgChoices = [];
    this.dlgSimplePages = pages;
    this.dlgSimpleIdx = 0;
    this.dlgSimpleAfter = after ?? null;
    this.dlgReturnScene = returnScene;
    this.resetDialogTyping();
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
    this.resetDialogTyping();
    this.scene = 'dialog';
  }

  private inputDialog(a: InputAction): void {
    const fullText = this.activeDialogText();
    // 简单多页提示
    if (this.dlgSimplePages) {
      if (a !== 'a' && a !== 'b') return;
      if (this.dlgChars < fullText.length) {
        this.dlgChars = fullText.length;
        return;
      }
      this.dlgSimpleIdx += 1;
      if (this.dlgSimpleIdx >= this.dlgSimplePages.length) {
        const after = this.dlgSimpleAfter;
        this.dlgSimplePages = null;
        this.dlgSimpleAfter = null;
        this.scene = this.dlgReturnScene;
        after?.();
      } else {
        this.resetDialogTyping();
      }
      return;
    }
    const node = this.dlgNode;
    if (!node) { this.scene = this.dlgReturnScene; return; }

    // 有选项时用上下选择，A 执行
    if (this.dlgChoices.length > 0) {
      if (a === 'up') {
        this.dlgChars = fullText.length;
        this.dlgChoiceSel = (this.dlgChoiceSel + this.dlgChoices.length - 1) % this.dlgChoices.length;
        return;
      }
      if (a === 'down') {
        this.dlgChars = fullText.length;
        this.dlgChoiceSel = (this.dlgChoiceSel + 1) % this.dlgChoices.length;
        return;
      }
      if (a !== 'a') return;
      if (this.dlgChars < fullText.length) {
        this.dlgChars = fullText.length;
        return;
      }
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
    if (this.dlgChars < fullText.length) {
      this.dlgChars = fullText.length;
      return;
    }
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
          this.dlgNode = null;
          this.dlgChoices = [];
          this.doWarp(act.mapId, act.x, act.y);
          this.scene = 'map';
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
    const mapChanged = this.state.mapId !== mapId;
    this.state.mapId = mapId;
    this.state.pos = { x, y };
    this.moveFrom = null;
    this.moveT = 1;
    this.dust = [];
    if (dir) this.state.dir = dir;
    this.fadeAlpha = 0.9;
    if (mapChanged) this.showAreaBanner(this.currentMap().name);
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

    const oldPos = { ...this.state.pos };
    this.moveFrom = oldPos;
    this.moveT = 0;
    this.state.pos = { x: nx, y: ny };
    this.walkStep += 1;
    // 脚下像素足迹微粒（2 颗）
    const fx = oldPos.x * TILE + 8;
    const fy = oldPos.y * TILE + 13;
    this.dust.push(
      { x: fx - 2, y: fy, vx: -dx * 10 - 6, vy: -8, age: 0, ttl: 0.28 },
      { x: fx + 2, y: fy, vx: -dx * 10 + 6, vy: -6, age: 0, ttl: 0.26 },
    );
    if (this.dust.length > 16) this.dust.splice(0, this.dust.length - 16);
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
    this.bActor = null;
    this.hpTrail.clear();
    for (const u of this.battle.units) this.hpTrail.set(u.uid, u.hp);
    this.fx.clear();
    this.fadeAlpha = 0.25;
    this.battleIntro = 0.34;
    this.scene = 'battle';
    this.bMode = 'msg';
    this.pumpBattle();
  }

  private pumpBattle(): void {
    const step = this.battle!.advance();
    this.pushPages(step.events);
    if (step.done && step.done !== 'running') {
      this.bActor = null;
      this.bDone = step.done;
      this.bAfter = 'end';
    } else if (step.actor) {
      this.bActor = step.actor;
      this.bAfter = 'command';
    } else {
      this.bActor = null;
      this.bAfter = 'pump';
    }
    this.bMode = 'msg';
    if (this.bPages.length === 0) this.resolveMsg();
  }

  private pushPages(events: BattleEvent[]): void {
    this.fx.push(events, (uid) => this.unitRect(uid));
    const enemies = this.battle?.units.filter((u) => u.side === 'enemy') ?? [];
    const lines: string[] = [];
    for (const e of events) {
      if (e.t === 'msg') {
        lines.push(e.text);
        const actor = enemies.find((u) => e.text.startsWith(`${u.name}发起攻击`) || e.text.startsWith(`${u.name}施展`));
        if (actor) this.fx.lunge(actor.uid, 1);
      } else if (e.t === 'exp') lines.push(`${this.battle!.unit(e.uid)?.name} 获得 ${e.amount} 点经验。`);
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
    const scale = this.platform.renderScale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#241208';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    switch (this.scene) {
      case 'title': this.drawTitle(ctx); break;
      case 'map': this.drawMap(ctx, true); break;
      case 'dialog': this.drawMap(ctx, true); this.drawDialog(ctx); break;
      case 'shop':
        this.drawMap(ctx, false);
        ctx.fillStyle = 'rgba(38,18,6,0.48)';
        ctx.fillRect(0, 0, VIEW_W, GAME_H);
        this.drawShop(ctx);
        break;
      case 'save':
        if (this.saveReturnScene === 'title') this.drawTitle(ctx);
        else this.drawMap(ctx, false);
        ctx.fillStyle = 'rgba(38,18,6,0.48)';
        ctx.fillRect(0, 0, VIEW_W, GAME_H);
        this.drawSaveMenu(ctx);
        break;
      case 'battle': this.drawBattle(ctx); break;
      case 'menu':
        this.drawMap(ctx, false);
        ctx.fillStyle = 'rgba(38,18,6,0.48)';
        ctx.fillRect(0, 0, VIEW_W, GAME_H);
        this.drawMenu(ctx);
        break;
      case 'gameover': this.drawGameOver(ctx); break;
      case 'ending': this.drawEnding(ctx); break;
    }
    if (this.fadeAlpha > 0) {
      ctx.fillStyle = `rgba(36,18,8,${this.fadeAlpha.toFixed(2)})`;
      ctx.fillRect(0, 0, VIEW_W, GAME_H);
    }
    drawControls(ctx, this.activeBtn);
  }

  private text(
    ctx: CanvasRenderingContext2D,
    s: string,
    x: number,
    y: number,
    color: string = SDV.ink,
    size = 10,
    bold = false,
    titleFont = false,
  ): void {
    ctx.fillStyle = color;
    ctx.font = `${bold ? 'bold ' : ''}${size}px ${titleFont ? FONT_TITLE : FONT_UI}`;
    ctx.textBaseline = 'top';
    ctx.fillText(s, x, y);
  }

  private textCenter(
    ctx: CanvasRenderingContext2D,
    s: string,
    y: number,
    color: string = SDV.ink,
    size = 10,
    bold = false,
    titleFont = false,
  ): void {
    ctx.fillStyle = color;
    ctx.font = `${bold ? 'bold ' : ''}${size}px ${titleFont ? FONT_TITLE : FONT_UI}`;
    ctx.textBaseline = 'top';
    const w = ctx.measureText(s).width;
    ctx.fillText(s, (VIEW_W - w) / 2, y);
  }

  private selectBar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, SDV.selectTop);
    g.addColorStop(1, SDV.selectBot);
    ctx.fillStyle = g;
    roundRectPath(ctx, x, y, w, h, 2.5);
    ctx.fill();
    ctx.strokeStyle = SDV.selectBorder;
    ctx.lineWidth = 0.85;
    ctx.stroke();
    ctx.fillStyle = SDV.selectBar;
    roundRectPath(ctx, x + 1, y + 2, 2.4, h - 4, 1);
    ctx.fill();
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
    // 阳光星露谷海天像素绘卷背景
    drawFullOceanBg(ctx, this.elapsed * 0.7);
    // 龙王远景立绘右上呼吸悬浮
    const lwBob = Math.sin(this.elapsed * 1.4) * 2.5;
    const lw = this.sprites.enemy('donghai_longwang');
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.drawImage(lw, 174, 86 + lwBob, 78, 78);
    ctx.restore();
    // 哪吒像素肖像装裱在暖木框里
    const bob = Math.sin(this.elapsed * 2.2) * 2;
    const nz = this.sprites.portrait('nezha');
    if (nz) {
      drawPanel(ctx, 16, 128 + bob, 42, 42);
      ctx.drawImage(nz, 21, 133 + bob, 32, 32);
    }

    // 雕花深橡木标题招牌匾额 + 四角绿叶小花装饰
    drawWoodPlaque(ctx, 22, 18, VIEW_W - 44, 62);
    for (const [fx, fy] of [[32, 28], [VIEW_W - 36, 28], [32, 68], [VIEW_W - 36, 68]]) {
      ctx.fillStyle = '#62b83f';
      ctx.fillRect(fx, fy + 1, 4, 2);
      ctx.fillRect(fx + 1, fy, 2, 4);
      ctx.fillStyle = '#ffe57a';
      ctx.fillRect(fx + 1, fy + 1, 2, 2);
    }
    this.textCenter(ctx, '哪吒伏魔录', 31, SDV.woodOutline, 22, true, true);
    ctx.save();
    ctx.font = `bold 22px ${FONT_TITLE}`;
    ctx.textBaseline = 'top';
    const titleGrad = ctx.createLinearGradient(0, 29, 0, 54);
    titleGrad.addColorStop(0, '#fff7cf');
    titleGrad.addColorStop(0.5, '#f5c542');
    titleGrad.addColorStop(1, '#d98c1e');
    ctx.fillStyle = titleGrad;
    const tw = ctx.measureText('哪吒伏魔录').width;
    ctx.strokeStyle = SDV.woodOutline;
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';
    ctx.strokeText('哪吒伏魔录', (VIEW_W - tw) / 2, 29);
    ctx.fillText('哪吒伏魔录', (VIEW_W - tw) / 2, 29);
    ctx.restore();
    this.textCenter(ctx, '第一章 · 哪吒闹海', 58, '#ffe7b0', 9.5, true, true);

    // 羊皮纸木框菜单
    drawPanel(ctx, 72, 126, 112, this.hasSave ? 58 : 36);
    const opts = this.hasSave ? ['新的旅程', '继续旅程'] : ['新的旅程'];
    opts.forEach((label, i) => {
      const y = 135 + i * 22;
      const active = this.titleSel === i;
      if (active) this.selectBar(ctx, 78, y - 2, 100, 18);
      this.text(ctx, `${active ? '▶ ' : '   '}${label}`, 86, y + 1, active ? SDV.inkAccent : SDV.ink, 10.5, active);
    });

    // 底部操作提示（暖奶油字 + 深栗描边）
    ctx.save();
    ctx.font = `bold 8.5px ${FONT_UI}`;
    ctx.textBaseline = 'top';
    const hint = '方向键选择 · A / 点击 确认';
    const hw = ctx.measureText(hint).width;
    ctx.strokeStyle = SDV.woodOutline;
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round';
    ctx.strokeText(hint, (VIEW_W - hw) / 2, 208);
    ctx.fillStyle = '#fff5d6';
    ctx.fillText(hint, (VIEW_W - hw) / 2, 208);
    ctx.restore();
  }

  private drawMap(ctx: CanvasRenderingContext2D, showHud = true): void {
    const m = this.currentMap();
    const anim = Math.floor(this.elapsed * 3.5);

    // 平滑网格步行插值（仅当 moveFrom 与 state.pos 曼哈顿距离为 1 时生效）
    let ptx = this.state.pos.x;
    let pty = this.state.pos.y;
    if (this.moveFrom && this.moveT < 1) {
      const dist = Math.abs(this.state.pos.x - this.moveFrom.x) + Math.abs(this.state.pos.y - this.moveFrom.y);
      if (dist === 1) {
        const k = this.moveT;
        ptx = this.moveFrom.x + (this.state.pos.x - this.moveFrom.x) * k;
        pty = this.moveFrom.y + (this.state.pos.y - this.moveFrom.y) * k;
      } else {
        this.moveFrom = null;
        this.moveT = 1;
      }
    }

    const camX = Math.max(0, Math.min(ptx * TILE - 120, Math.max(0, m.w * TILE - VIEW_W)));
    const camY = Math.max(0, Math.min(pty * TILE - 112, Math.max(0, m.h * TILE - GAME_H)));

    // 若地图小于视口，居中偏移
    const ox = m.w * TILE < VIEW_W ? (VIEW_W - m.w * TILE) / 2 : -camX;
    const oy = m.h * TILE < GAME_H ? (GAME_H - m.h * TILE) / 2 : -camY;

    ctx.fillStyle = m.theme === 'palace' ? '#0e3c52' : '#2c4f24';
    ctx.fillRect(0, 0, VIEW_W, GAME_H);

    // 1. 地砖底图（确定性像素变体）
    for (let y = 0; y < m.h; y++) {
      for (let x = 0; x < m.w; x++) {
        const sx = x * TILE + ox;
        const sy = y * TILE + oy;
        if (sx < -TILE || sy < -TILE || sx > VIEW_W || sy > GAME_H) continue;
        const ch = m.rows[y][x];
        const variant = (x * 7 + y * 13) & 3;
        ctx.drawImage(this.sprites.tile(m.theme, ch, anim, variant), sx, sy, TILE, TILE);
      }
    }

    // 2. 自动拼接边缘过渡（草地垂边、海滩浪花白边、屋檐/树冠南侧投射阴影）
    const at = (tx: number, ty: number) => (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h ? null : m.rows[ty][tx]);
    for (let y = 0; y < m.h; y++) {
      for (let x = 0; x < m.w; x++) {
        const sx = x * TILE + ox;
        const sy = y * TILE + oy;
        if (sx < -TILE || sy < -TILE || sx > VIEW_W || sy > GAME_H) continue;
        const ch = m.rows[y][x];
        if ((m.theme === 'town' || m.theme === 'coast') && ch === ',') {
          if (at(x, y - 1) === '.') ctx.drawImage(this.sprites.grassEdge('n'), sx, sy, TILE, TILE);
          if (at(x, y + 1) === '.') ctx.drawImage(this.sprites.grassEdge('s'), sx, sy, TILE, TILE);
          if (at(x - 1, y) === '.') ctx.drawImage(this.sprites.grassEdge('w'), sx, sy, TILE, TILE);
          if (at(x + 1, y) === '.') ctx.drawImage(this.sprites.grassEdge('e'), sx, sy, TILE, TILE);
        }
        if (m.theme === 'coast' && ch === '~') {
          const isLand = (c: string | null) => c !== null && c !== '~';
          if (isLand(at(x, y - 1))) ctx.drawImage(this.sprites.shoreEdge('n', anim), sx, sy, TILE, TILE);
          if (isLand(at(x, y + 1))) ctx.drawImage(this.sprites.shoreEdge('s', anim), sx, sy, TILE, TILE);
          if (isLand(at(x - 1, y))) ctx.drawImage(this.sprites.shoreEdge('w', anim), sx, sy, TILE, TILE);
          if (isLand(at(x + 1, y))) ctx.drawImage(this.sprites.shoreEdge('e', anim), sx, sy, TILE, TILE);
        }
        if ((m.theme === 'town' || m.theme === 'coast') && ch !== '#' && ch !== '=' && ch !== '~') {
          const north = at(x, y - 1);
          if (north === '=' || north === '#') {
            ctx.drawImage(this.sprites.castShadow(), sx, sy, TILE, TILE);
          }
        }
      }
    }

    // 3. 传送点
    for (const [key, w] of Object.entries(m.warps)) {
      const [x, y] = key.split(',').map(Number);
      ctx.drawImage(this.sprites.warpTile(w.style, anim), x * TILE + ox, y * TILE + oy, TILE, TILE);
    }

    // 4. 足迹微粒
    const dustColor = m.theme === 'palace' ? '#8ef0ff' : '#fff0c8';
    for (const p of this.dust) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p.age / p.ttl) * 0.78;
      ctx.fillStyle = dustColor;
      ctx.fillRect(Math.round(p.x + ox) - 1, Math.round(p.y + oy) - 1, 2.2, 2.2);
      ctx.restore();
    }

    // 5. Y 排序实体绘制（宝箱、渡船、NPC、主角哪吒，星露谷 16×20 高挑比例）
    const entities: { sortY: number; draw: () => void }[] = [];
    const signs: { sx: number; sy: number; label: string }[] = [];

    for (const [key, ev] of Object.entries(m.events)) {
      const [x, y] = key.split(',').map(Number);
      const sx = x * TILE + ox;
      const sy = y * TILE + oy;
      if (ev.type === 'chest') {
        const closed = this.isEventClosed(key, ev);
        entities.push({
          sortY: y,
          draw: () => ctx.drawImage(this.sprites.chest(closed), sx, sy, TILE, TILE),
        });
        continue;
      }
      if (this.isEventClosed(key, ev)) continue;
      if (ev.type === 'exit') {
        entities.push({
          sortY: y,
          draw: () => ctx.drawImage(this.sprites.boat(), sx, sy, TILE, TILE),
        });
      } else {
        const sp = ev.sprite ?? (ev.type === 'inn' ? 'innkeeper' : ev.type === 'shop' ? 'merchant' : ev.type === 'boss' ? 'longwang' : 'villager');
        entities.push({
          sortY: y,
          draw: () => ctx.drawImage(this.sprites.npc(sp), sx, sy - 4, TILE, TILE + 4),
        });
        if (ev.type === 'inn') signs.push({ sx, sy, label: '客栈' });
        else if (ev.type === 'shop') signs.push({ sx, sy, label: ev.shopId === 'item_shop' ? '药铺' : '铁匠' });
      }
    }

    const px = ptx * TILE + ox;
    const py = pty * TILE + oy;
    entities.push({
      sortY: pty + 0.01,
      draw: () => ctx.drawImage(this.sprites.player(this.state.dir, this.walkStep), px, py - 4, TILE, TILE + 4),
    });

    entities.sort((a, b) => a.sortY - b.sortY);
    for (const e of entities) e.draw();

    // 6. 雕花小木牌招牌（置于人物头顶上方屋檐处）
    for (const sg of signs) {
      ctx.save();
      ctx.font = `bold 7.5px ${FONT_UI}`;
      ctx.textBaseline = 'middle';
      const tw = ctx.measureText(sg.label).width;
      const bw = Math.max(22, tw + 8);
      const bh = 11;
      const bx = Math.round(sg.sx + TILE / 2 - bw / 2);
      const by = Math.round(sg.sy - 15.5);
      ctx.fillStyle = 'rgba(36,16,6,0.45)';
      roundRectPath(ctx, bx + 0.8, by + 1, bw, bh, 2);
      ctx.fill();
      ctx.fillStyle = '#7a3c16';
      roundRectPath(ctx, bx, by, bw, bh, 2);
      ctx.fill();
      ctx.strokeStyle = SDV.woodOutline;
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.fillStyle = '#f5b864';
      ctx.fillRect(bx + 1.5, by + 1, bw - 3, 1);
      ctx.fillStyle = '#fff2c4';
      ctx.fillText(sg.label, bx + (bw - tw) / 2, by + bh / 2 + 0.5);
      ctx.restore();
    }

    // 7. 温暖田园氛围漂浮微粒（花粉/花瓣/海雾/珍珠）
    ctx.save();
    for (let i = 0; i < 8; i++) {
      const mx = Math.round((i * 39 + Math.sin(this.elapsed * 0.65 + i * 2.1) * 14 + VIEW_W) % VIEW_W);
      const my = Math.round((i * 31 - this.elapsed * (m.theme === 'palace' ? 8 : 3.5) + GAME_H * 10) % GAME_H);
      const alpha = 0.35 + 0.25 * Math.sin(this.elapsed * 2 + i * 1.3);
      ctx.globalAlpha = alpha;
      if (m.theme === 'palace') {
        ctx.fillStyle = '#c8fbff';
        ctx.fillRect(mx, my, 2, 2);
      } else if (m.theme === 'town') {
        ctx.fillStyle = i % 2 === 0 ? '#ffd0dc' : '#fff0a8';
        ctx.fillRect(mx, my, 2, 1.5);
      } else {
        ctx.fillStyle = '#fffdf0';
        ctx.fillRect(mx, my, 1.8, 1.8);
      }
    }
    ctx.restore();

    // 8. 温暖日光柔和晕染（左上角倾洒）
    const sunWash = ctx.createRadialGradient(24, 16, 8, 24, 16, VIEW_W * 0.9);
    sunWash.addColorStop(0, m.theme === 'palace' ? 'rgba(130,235,250,0.08)' : 'rgba(255,244,196,0.12)');
    sunWash.addColorStop(1, 'rgba(255,244,196,0)');
    ctx.fillStyle = sunWash;
    ctx.fillRect(0, 0, VIEW_W, GAME_H);

    // 顶部星露谷木框羊皮纸 HUD
    if (showHud) {
      drawPanel(ctx, 2, 2, 144, 19);
      this.text(ctx, m.name, 8, 6, SDV.inkTitle, 8.5, true, true);
      ctx.drawImage(this.sprites.icon('gold'), 66, 7.5, 8, 8);
      this.text(ctx, `${this.state.gold}`, 76, 6.5, SDV.ink, 8.5, true);
      this.text(ctx, 'START', 108, 7, SDV.inkMuted, 7.5, true);
      if (this.state.wardSteps > 0) {
        drawPanel(ctx, 148, 2, 66, 19, '#3388d6');
        this.text(ctx, `结界 ${this.state.wardSteps}步`, 154, 6.5, SDV.inkBlue, 8, true);
      }
      if (this.areaBanner) {
        const { age, ttl, text } = this.areaBanner;
        let alpha = 1;
        if (age < 0.25) alpha = age / 0.25;
        else if (age > ttl - 0.5) alpha = Math.max(0, (ttl - age) / 0.5);
        drawAreaBanner(ctx, text, alpha);
      }
    }
  }

  private drawDialog(ctx: CanvasRenderingContext2D): void {
    const drawTypedLines = (fullText: string, wrapN: number, x: number, y: number, lineH: number) => {
      const lines = this.wrap(fullText, wrapN).slice(0, 4);
      let rem = Math.floor(this.dlgChars);
      lines.forEach((l, i) => {
        if (rem <= 0) return;
        const vis = l.slice(0, rem);
        rem -= l.length;
        this.text(ctx, vis, x, y + i * lineH, SDV.ink, 10, false);
      });
      return Math.floor(this.dlgChars) >= fullText.length;
    };

    const simple = this.dlgSimplePages;
    if (simple) {
      drawPanel(ctx, 4, 162, VIEW_W - 8, 74);
      const done = drawTypedLines(simple[this.dlgSimpleIdx] ?? '', 21, 12, 172, 14);
      if (done && Math.floor(this.elapsed * 3.5) % 2 === 0) {
        this.text(ctx, '▼', VIEW_W - 20, 220, SDV.inkAccent, 10);
      }
      return;
    }
    const node = this.dlgNode;
    if (!node) return;
    const port = node.portrait ? this.sprites.portrait(node.portrait) : null;

    // 选项悬浮羊皮纸窗
    if (this.dlgChoices.length > 0) {
      const h = 12 + this.dlgChoices.length * 16;
      const y = 160 - h - 2;
      drawPanel(ctx, 90, y, 162, h);
      this.dlgChoices.forEach((c, i) => {
        const active = this.dlgChoiceSel === i;
        const cy = y + 6 + i * 16;
        if (active) this.selectBar(ctx, 95, cy - 1, 152, 14);
        this.text(ctx, `${active ? '▶' : ' '} ${c.label}`, 99, cy + 1, active ? SDV.inkAccent : SDV.ink, 9, active);
      });
    }

    drawPanel(ctx, 4, 160, VIEW_W - 8, 76);
    if (node.speaker) {
      drawWoodPlaque(ctx, 8, 145, Math.min(98, 22 + node.speaker.length * 10), 17);
      this.text(ctx, node.speaker, 15, 149, '#fff2c4', 9, true, true);
    }
    let tx = 13;
    let wrapN = 21;
    if (port) {
      // 温暖嵌木相框
      ctx.save();
      ctx.fillStyle = '#4f230b';
      roundRectPath(ctx, 10, 172, 40, 40, 2);
      ctx.fill();
      ctx.fillStyle = '#c99352';
      ctx.fillRect(11.5, 173.5, 37, 37);
      ctx.fillStyle = '#6e3410';
      ctx.fillRect(13, 175, 34, 34);
      ctx.restore();
      ctx.drawImage(port, 14, 176, 32, 32);
      tx = 56;
      wrapN = 16;
    }
    const done = drawTypedLines(node.text, wrapN, tx, 171, 15);
    if (this.dlgChoices.length === 0 && done && Math.floor(this.elapsed * 3.5) % 2 === 0) {
      this.text(ctx, '▼', VIEW_W - 20, 220, SDV.inkAccent, 10);
    }
  }

  private drawShop(ctx: CanvasRenderingContext2D): void {
    const shop = this.activeShop;
    if (!shop) return;
    drawPanel(ctx, 8, 10, VIEW_W - 16, 222);
    this.text(ctx, shop.name, 18, 16.5, SDV.inkTitle, 11.5, true, true);
    ctx.drawImage(this.sprites.icon('gold'), 164, 18, 8, 8);
    this.text(ctx, `${this.state.gold} 两`, 175, 18, SDV.ink, 10, true);

    // 购买 / 出售标签
    this.text(ctx, this.shopTab === 'buy' ? '【购买】' : '  购买  ', 18, 36, this.shopTab === 'buy' ? SDV.inkBlue : SDV.inkMuted, 10, this.shopTab === 'buy');
    this.text(ctx, this.shopTab === 'sell' ? '【出售】' : '  出售  ', 82, 36, this.shopTab === 'sell' ? SDV.inkBlue : SDV.inkMuted, 10, this.shopTab === 'sell');
    this.text(ctx, '←→切换', 182, 38, SDV.inkMuted, 8);

    ctx.fillStyle = SDV.divider;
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
          this.selectBar(ctx, 14, y - 2, VIEW_W - 28, 20);
          desc = `${it?.desc ?? eq?.desc ?? ''}  (持有:${owned})`;
        }
        ctx.drawImage(this.sprites.icon(icoName), 22, y + 3, 8, 8);
        this.text(ctx, name, 34, y + 2, active ? SDV.inkAccent : SDV.ink, 10, active);
        this.text(ctx, `${price}两`, 188, y + 2, this.state.gold >= price ? SDV.ink : SDV.inkAccent, 10, active);
      });
      ctx.fillStyle = SDV.divider;
      ctx.fillRect(14, 184, VIEW_W - 28, 1);
      this.text(ctx, this.shopMsg || desc, 18, 192, this.shopMsg ? SDV.inkGreen : SDV.inkMuted, 9, !!this.shopMsg);
      if (list.length > 5) {
        drawScrollArrows(ctx, VIEW_W - 22, 58, 170, start > 0, start + 5 < list.length, this.shopSel, list.length);
      }
    } else {
      const list = this.sellList();
      if (list.length === 0) {
        this.text(ctx, '（没有可出售的物品或闲置装备）', 24, 90, SDV.inkDisabled, 10);
      } else {
        const start = Math.max(0, Math.min(this.shopSel - 2, list.length - 5));
        list.slice(start, start + 5).forEach((row, i) => {
          const idx = start + i;
          const active = this.shopSel === idx;
          const y = 60 + i * 24;
          if (active) {
            this.selectBar(ctx, 14, y - 2, VIEW_W - 28, 20);
          }
          const icoName = row.kind === 'item' ? 'potion' : (equips[row.id]?.slot ?? 'weapon');
          ctx.drawImage(this.sprites.icon(icoName), 22, y + 3, 8, 8);
          this.text(ctx, `${row.name} ×${row.qty}`, 34, y + 2, active ? SDV.inkAccent : SDV.ink, 10, active);
          this.text(ctx, `+${row.price}两`, 182, y + 2, SDV.inkGreen, 10, true);
        });
        if (list.length > 5) {
          drawScrollArrows(ctx, VIEW_W - 22, 58, 170, start > 0, start + 5 < list.length, this.shopSel, list.length);
        }
      }
      ctx.fillStyle = SDV.divider;
      ctx.fillRect(14, 184, VIEW_W - 28, 1);
      this.text(ctx, this.shopMsg || '出售价格为原价五折（秘宝不可出售）', 18, 192, this.shopMsg ? SDV.inkGreen : SDV.inkMuted, 9, !!this.shopMsg);
    }
    this.text(ctx, 'A交易  B离开店铺', 80, 212, SDV.inkMuted, 9);
  }

  private drawSaveMenu(ctx: CanvasRenderingContext2D): void {
    const metas = listSaveMetas(this.platform);
    const minSlot = this.saveMode === 'save' ? 1 : 0;
    drawPanel(ctx, 12, 16, VIEW_W - 24, 208);
    this.textCenter(ctx, this.saveMode === 'save' ? '— 记录进度 —' : '— 读取进度 —', 24, SDV.inkTitle, 11.5, true, true);

    for (let slot = minSlot; slot < SAVE_SLOTS; slot++) {
      const idx = slot - minSlot;
      const y = 50 + idx * 38;
      const active = this.saveSel === slot;
      const meta = metas[slot];
      drawPanel(ctx, 22, y, VIEW_W - 44, 32, active ? SDV.selectBorder : undefined);
      if (active) this.selectBar(ctx, 26, y + 4, VIEW_W - 52, 24);
      const slotLabel = slot === 0 ? '自动' : `槽${slot}`;
      this.text(ctx, `${active ? '▶' : ' '}${slotLabel}`, 28, y + 6, active ? SDV.inkAccent : SDV.inkMuted, 9, active);
      if (meta) {
        this.text(ctx, `${meta.mapName}  ${meta.leaderName} Lv.${meta.leaderLevel}`, 66, y + 5, SDV.ink, 9, true);
        this.text(ctx, `${meta.partyCount}人  ${meta.gold}两  ${meta.savedAt}`, 66, y + 18, SDV.inkMuted, 8);
      } else {
        this.text(ctx, '— 空存档位 —', 86, y + 11, SDV.inkDisabled, 9);
      }
    }
    this.textCenter(ctx, this.saveMode === 'save' ? 'A保存至选中槽位  B返回' : 'A读取选中存档  B返回', 204, SDV.inkMuted, 9);
  }

  private drawMenu(ctx: CanvasRenderingContext2D): void {
    drawPanel(ctx, 10, 12, VIEW_W - 20, 216);
    if (this.menuMode === 'main') {
      this.textCenter(ctx, '— 菜单 —', 20, SDV.inkTitle, 11.5, true, true);
      const opts = ['状态', '物品', '法术', '装备', '存档', '读档', `音效:${this.state.sound ? '开' : '关'}`, '返回'];
      opts.forEach((s, i) => {
        const x = 36 + (i % 2) * 102;
        const y = 50 + Math.floor(i / 2) * 32;
        const active = this.menuSel === i;
        if (active) this.selectBar(ctx, x - 6, y - 4, 88, 21);
        this.text(ctx, `${active ? '▶' : ' '} ${s}`, x, y, active ? SDV.inkAccent : SDV.ink, 10.5, active);
      });
      ctx.fillStyle = SDV.divider;
      ctx.fillRect(18, 168, VIEW_W - 36, 1);
      this.textCenter(ctx, `当前地点：${this.currentMap().name}   银两：${this.state.gold}`, 175, SDV.inkMuted, 9, true);
      this.textCenter(ctx, `目标：${currentObjective(this.state.flags, this.state.inventory)}`, 191, SDV.inkGreen, 9, true);
      this.textCenter(ctx, 'A确认  B返回地图', 208, SDV.inkMuted, 9);
      return;
    }

    if (this.menuMode === 'status') {
      this.textCenter(ctx, '— 队伍状态 —', 20, SDV.inkTitle, 11.5, true, true);
      this.state.party.forEach((u, i) => {
        const y = 42 + i * 82;
        const port = this.sprites.portrait(u.defId);
        if (port) {
          ctx.save();
          ctx.fillStyle = '#4f230b';
          roundRectPath(ctx, 19, y - 1, 36, 36, 2);
          ctx.fill();
          ctx.fillStyle = '#c99352';
          ctx.fillRect(20.5, y + 0.5, 33, 33);
          ctx.restore();
          ctx.drawImage(port, 23, y + 3, 28, 28);
        }
        const nameCol = u.defId === 'longnv' ? SDV.inkBlue : SDV.inkAccent;
        this.text(ctx, `${u.name}  Lv.${u.level}`, 62, y + 1, nameCol, 11, true);
        if (u.status !== 'none') this.text(ctx, statusName(u.status), 184, y + 2, SDV.inkAccent, 9, true);
        this.text(ctx, `体 ${u.hp}/${u.base.hp}`, 62, y + 16, SDV.ink, 9);
        drawBar(ctx, 118, y + 18, 52, 5, u.hp / u.base.hp, SDV.hpGreen);
        this.text(ctx, `法 ${u.mp}/${u.base.mp}`, 62, y + 28, SDV.inkBlue, 9);
        drawBar(ctx, 118, y + 30, 52, 5, u.base.mp > 0 ? u.mp / u.base.mp : 0, SDV.mpBlue);
        this.text(ctx, `攻${atkOf(u)}  防${defOf(u)}  敏${agilityOf(u)}  经验${u.exp}/${expNeed(u.level)}`, 20, y + 44, SDV.ink, 9);
        const eq = SLOTS.map((s, k) => `${SLOT_NAMES[k]}:${equips[u.equips?.[s] ?? '']?.name ?? '无'}`).join(' ');
        this.text(ctx, eq, 20, y + 58, SDV.inkGreen, 8, true);
      });
      this.textCenter(ctx, 'A / B 返回', 208, SDV.inkMuted, 9);
      return;
    }

    if (this.menuMode === 'item' || this.menuMode === 'itemTarget') {
      const list = Object.keys(this.state.inventory).filter((id) => this.state.inventory[id] > 0 && items[id]);
      this.textCenter(ctx, this.menuMode === 'item' ? '— 物品 —' : '— 选择使用对象 —', 20, SDV.inkTitle, 11.5, true, true);
      if (this.menuMode === 'item') {
        if (list.length === 0) this.text(ctx, '（背包空空如也）', 72, 90, SDV.inkDisabled, 10);
        else {
          const start = Math.max(0, Math.min(this.itemSel - 2, list.length - 5));
          let desc = '';
          list.slice(start, start + 5).forEach((id, i) => {
            const idx = start + i;
            const active = this.itemSel === idx;
            const it = items[id];
            const y = 46 + i * 24;
            if (active) { this.selectBar(ctx, 18, y - 2, VIEW_W - 36, 20); desc = it.desc; }
            ctx.drawImage(this.sprites.icon(it.kind === 'treasure' ? 'treasure' : 'potion'), 24, y + 3, 8, 8);
            this.text(ctx, `${it.name}  ×${this.state.inventory[id]}`, 38, y + 2, active ? SDV.inkAccent : SDV.ink, 10, active);
          });
          this.text(ctx, this.menuMsg || desc, 22, 180, this.menuMsg ? SDV.inkGreen : SDV.inkMuted, 9, !!this.menuMsg);
          if (list.length > 5) {
            drawScrollArrows(ctx, VIEW_W - 24, 46, 158, start > 0, start + 5 < list.length, this.itemSel, list.length);
          }
        }
      } else {
        this.state.party.forEach((u, i) => {
          const y = 58 + i * 38;
          const active = this.targetSel === i;
          if (active) this.selectBar(ctx, 22, y - 4, VIEW_W - 44, 22);
          this.text(ctx, `${active ? '▶' : ' '} ${u.name}  体${u.hp}/${u.base.hp} 法${u.mp}/${u.base.mp}`, 28, y, active ? SDV.inkAccent : SDV.ink, 10, active);
        });
      }
      this.textCenter(ctx, 'A使用  B返回', 206, SDV.inkMuted, 9);
      return;
    }

    if (this.menuMode === 'skillChar') {
      this.textCenter(ctx, '— 法术：选择施法者 —', 20, SDV.inkTitle, 11.5, true, true);
      this.state.party.forEach((u, i) => {
        const y = 60 + i * 38;
        const active = this.skillChar === i;
        if (active) this.selectBar(ctx, 32, y - 4, VIEW_W - 64, 22);
        this.text(ctx, `${active ? '▶' : ' '} ${u.name}  法力 ${u.mp}/${u.base.mp}`, 40, y, active ? SDV.inkAccent : SDV.ink, 11, active);
      });
      this.textCenter(ctx, 'A选择  B返回', 206, SDV.inkMuted, 9);
      return;
    }

    if (this.menuMode === 'skill' || this.menuMode === 'skillTarget') {
      const caster = this.state.party[this.skillChar];
      const list = caster.skills.filter((sid) => skills[sid] && canCastInField(skills[sid]));
      this.textCenter(ctx, this.menuMode === 'skill' ? `— ${caster.name} 的法术 —` : '— 选择目标 —', 20, SDV.inkTitle, 11.5, true, true);
      if (this.menuMode === 'skill') {
        if (list.length === 0) this.text(ctx, '（没有可在大地图施展的法术）', 36, 90, SDV.inkDisabled, 10);
        else {
          const start = Math.max(0, Math.min(this.skillSel - 2, list.length - 5));
          let desc = '';
          list.slice(start, start + 5).forEach((sid, i) => {
            const idx = start + i;
            const sd = skills[sid];
            const active = this.skillSel === idx;
            const ok = caster.mp >= sd.mp;
            const y = 46 + i * 24;
            if (active) { this.selectBar(ctx, 18, y - 2, VIEW_W - 36, 20); desc = sd.desc; }
            this.text(ctx, `${sd.name}   MP ${sd.mp}`, 28, y + 2, ok ? (active ? SDV.inkAccent : SDV.ink) : SDV.inkDisabled, 10, active);
          });
          this.text(ctx, this.menuMsg || desc, 22, 180, this.menuMsg ? SDV.inkGreen : SDV.inkMuted, 9, !!this.menuMsg);
          if (list.length > 5) {
            drawScrollArrows(ctx, VIEW_W - 24, 46, 158, start > 0, start + 5 < list.length, this.skillSel, list.length);
          }
        }
      } else {
        this.state.party.forEach((u, i) => {
          const y = 58 + i * 38;
          const active = this.targetSel === i;
          if (active) this.selectBar(ctx, 26, y - 4, VIEW_W - 52, 22);
          this.text(ctx, `${active ? '▶' : ' '} ${u.name}  体${u.hp}/${u.base.hp}`, 32, y, active ? SDV.inkAccent : SDV.ink, 10, active);
        });
      }
      this.textCenter(ctx, 'A施展  B返回', 206, SDV.inkMuted, 9);
      return;
    }

    if (this.menuMode === 'equip') {
      this.textCenter(ctx, '— 装备：选择角色 —', 20, SDV.inkTitle, 11.5, true, true);
      this.state.party.forEach((u, i) => {
        const y = 58 + i * 42;
        const active = this.equipChar === i;
        if (active) this.selectBar(ctx, 22, y - 4, VIEW_W - 44, 22);
        this.text(ctx, `${active ? '▶' : ' '} ${u.name}  攻${atkOf(u)} 防${defOf(u)} 敏${agilityOf(u)}`, 28, y, active ? SDV.inkAccent : SDV.ink, 11, active);
      });
      this.textCenter(ctx, 'A选槽位  B返回', 206, SDV.inkMuted, 9);
      return;
    }

    const u = this.state.party[this.equipChar];
    if (this.menuMode === 'slot') {
      this.textCenter(ctx, `— ${u.name} 的槽位 —`, 20, SDV.inkTitle, 11.5, true, true);
      SLOTS.forEach((s, i) => {
        const y = 56 + i * 34;
        const cur = equips[u.equips?.[s] ?? '']?.name ?? '（空）';
        const active = this.equipSlot === i;
        if (active) this.selectBar(ctx, 20, y - 4, VIEW_W - 40, 20);
        ctx.drawImage(this.sprites.icon(s), 26, y + 2, 8, 8);
        this.text(ctx, `${active ? '▶' : ' '} ${SLOT_NAMES[i]}：${cur}`, 38, y, active ? SDV.inkAccent : SDV.ink, 10, active);
      });
      this.textCenter(ctx, `当前面板：攻${atkOf(u)} 防${defOf(u)} 敏${agilityOf(u)}`, 176, SDV.inkMuted, 9, true);
      this.textCenter(ctx, 'A换装  B返回', 206, SDV.inkMuted, 9);
      return;
    }

    // list + 属性对比
    const slot = SLOTS[this.equipSlot];
    const list = this.equipCandidates();
    this.textCenter(ctx, `— ${SLOT_NAMES[this.equipSlot]}：${u.name} —`, 20, SDV.inkTitle, 11.5, true, true);
    const start = Math.max(0, Math.min(this.equipListSel - 2, list.length - 5));
    list.slice(start, start + 5).forEach((id, i) => {
      const idx = start + i;
      const active = this.equipListSel === idx;
      const e = id ? equips[id] : null;
      const label = e ? `${e.name}  ${e.atk ? `攻+${e.atk}` : ''}${e.def ? `防+${e.def}` : ''}${e.agi ? `敏+${e.agi}` : ''}` : '（卸下装备）';
      const y = 48 + i * 24;
      if (active) this.selectBar(ctx, 18, y - 2, VIEW_W - 36, 20);
      this.text(ctx, `${active ? '▶' : ' '} ${label}`, 24, y + 2, active ? SDV.inkAccent : SDV.ink, 10, active);
    });
    if (list.length > 5) {
      drawScrollArrows(ctx, VIEW_W - 24, 48, 160, start > 0, start + 5 < list.length, this.equipListSel, list.length);
    }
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
    this.textCenter(ctx, preview, 182, SDV.inkGreen, 9, true);
    this.textCenter(ctx, 'A装备  B返回', 206, SDV.inkMuted, 9);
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
      const uoff = this.fx.unitOffset(e.uid);
      const ex = r.x + uoff.x;
      const ey = r.y + uoff.y;

      if (e.status === 'dead') {
        const dp = this.fx.dissolveProgress(e.uid);
        if (dp < 1) {
          // 逐行像素淡出消散特效
          const spr = this.sprites.enemy(e.defId);
          const { width: sprW, height: sprH } = spr as { width: number; height: number };
          ctx.save();
          ctx.globalAlpha = Math.max(0, 1 - dp);
          const rows = 12;
          const rowH = Math.ceil(r.h / rows);
          for (let i = 0; i < rows; i++) {
            const visible = ((i * 7 + 3) % rows) / rows >= dp * 0.85;
            if (!visible) continue;
            const sy = Math.floor((i * sprH) / rows);
            const sh = Math.ceil(sprH / rows);
            const dy = ey + i * rowH - Math.round(dp * 4);
            ctx.drawImage(spr, 0, sy, sprW, sh, ex + (i % 2 === 0 ? 1 : -1) * Math.round(dp * 5), dy, r.w, rowH);
          }
          ctx.restore();
        } else {
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.fillRect(r.x + 8, r.y + r.h - 6, r.w - 16, 4);
        }
        return;
      }

      // 选目标时未选中的其他敌人轻降透明度
      const targetingEnemy = this.bMode === 'target' && this.targets.some((t) => t.side === 'enemy');
      const isTargeted = targetingEnemy && this.targets[this.targetIdx]?.uid === e.uid;
      if (targetingEnemy && !isTargeted) ctx.globalAlpha = 0.55;

      // 柔和椭圆接地阴影
      ctx.save();
      ctx.fillStyle = 'rgba(4,8,18,0.42)';
      fillEllipse(ctx, ex + r.w / 2, ey + r.h - 2, r.w * 0.36, 4.5);
      ctx.restore();
      // 呼吸微动
      const bob = Math.sin(this.elapsed * 3.2 + r.x * 0.05) * 1.6;
      ctx.drawImage(this.sprites.enemy(e.defId), ex, ey + bob, r.w, r.h);

      // Boss 护海神罩脉冲椭圆能量穹顶 + 圆角徽章
      if (e.shieldItem) {
        const pulse = 0.45 + 0.3 * Math.sin(this.elapsed * 5.2);
        const cx = ex + r.w / 2;
        const cy = ey + r.h / 2 + bob;
        ctx.save();
        const dome = ctx.createRadialGradient(cx, cy - r.h * 0.14, 4, cx, cy, r.w * 0.62);
        dome.addColorStop(0, `rgba(180,248,255,${(pulse * 0.25).toFixed(2)})`);
        dome.addColorStop(0.7, `rgba(111,228,255,${(pulse * 0.32).toFixed(2)})`);
        dome.addColorStop(1, `rgba(60,180,235,${(pulse * 0.65).toFixed(2)})`);
        ctx.fillStyle = dome;
        fillEllipse(ctx, cx, cy, r.w * 0.56, r.h * 0.55);
        ctx.strokeStyle = `rgba(165,246,255,${Math.min(1, pulse + 0.25).toFixed(2)})`;
        ctx.lineWidth = 1.6;
        strokeEllipse(ctx, cx, cy, r.w * 0.56, r.h * 0.55);
        ctx.restore();

        const bx = Math.min(VIEW_W - 44, ex + r.w + 6);
        const by = Math.max(8, ey + 6 + bob);
        ctx.save();
        ctx.fillStyle = '#184e68';
        roundRectPath(ctx, bx, by, 40, 12.5, 3);
        ctx.fill();
        ctx.strokeStyle = '#8ef2ff';
        ctx.lineWidth = 0.9;
        ctx.stroke();
        ctx.restore();
        this.text(ctx, '护海罩', bx + 5, by + 2.2, '#e0fcff', 7.5, true);
      }

      ctx.save();
      ctx.font = `bold 9px ${FONT_UI}`;
      const nw = ctx.measureText(e.name).width;
      const nx = r.x + (r.w - nw) / 2;
      ctx.textBaseline = 'top';
      ctx.strokeStyle = SDV.woodOutline;
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';
      ctx.strokeText(e.name, nx, r.y + r.h + 2.5);
      ctx.fillStyle = '#fff8e2';
      ctx.fillText(e.name, nx, r.y + r.h + 2.5);
      ctx.restore();
      const trailHp = this.hpTrail.get(e.uid) ?? e.hp;
      drawBar(ctx, r.x + 4, r.y + r.h + 15, r.w - 8, 4.5, e.hp / e.base.hp, '#e84a36', SDV.barBg, trailHp / e.base.hp);
      if (e.status !== 'none') this.text(ctx, statusName(e.status), ex + r.w - 18, ey + 2, '#ffe794', 8, true);
      ctx.globalAlpha = 1;

      if (isTargeted) {
        drawReticle(ctx, ex - 2, ey - 2 + bob, r.w + 4, r.h + 4, this.elapsed);
      }
    });

    // 我方状态行（暖木框羊皮纸）
    drawPanel(ctx, 0, 114, VIEW_W, 42);
    const party = b.units.filter((u) => u.side === 'party');
    party.forEach((u, i) => {
      const x = 6 + i * 124;
      const active = this.bActor?.uid === u.uid && this.bMode !== 'msg';
      const isTargeted = this.bMode === 'target' && this.targets[this.targetIdx]?.uid === u.uid;
      const lowHp = u.status !== 'dead' && u.hp / u.base.hp < 0.3;
      if (active) {
        ctx.save();
        ctx.fillStyle = 'rgba(255,240,180,0.72)';
        roundRectPath(ctx, x - 2, 117, 120, 35.5, 2);
        ctx.fill();
        ctx.strokeStyle = '#c96a1c';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }
      this.text(ctx, `${active ? '▶' : ''}${u.name} Lv${u.level}`, x, 120, u.status === 'dead' ? SDV.inkDisabled : (active ? SDV.inkAccent : SDV.ink), 8.5, true);
      if (u.status !== 'none') {
        this.text(ctx, statusName(u.status), x + 88, 120, SDV.inkAccent, 8, true);
      } else if (u.defending) {
        ctx.save();
        ctx.fillStyle = SDV.inkBlue;
        roundRectPath(ctx, x + 98, 119, 14, 11, 2);
        ctx.fill();
        ctx.strokeStyle = SDV.woodOutline;
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.restore();
        this.text(ctx, '防', x + 101, 120.2, '#fff', 7.5, true);
      }
      const trailHp = this.hpTrail.get(u.uid) ?? u.hp;
      this.text(ctx, `体${u.hp}`, x, 133, lowHp ? SDV.inkAccent : SDV.inkGreen, 8, true);
      drawBar(ctx, x + 30, 135, 34, 4, u.hp / u.base.hp, lowHp ? SDV.hpLow : SDV.hpGreen, SDV.barBg, trailHp / u.base.hp);
      this.text(ctx, `法${u.mp}`, x + 68, 133, SDV.inkBlue, 8, true);
      drawBar(ctx, x + 92, 135, 24, 4, u.base.mp > 0 ? u.mp / u.base.mp : 0, SDV.mpBlue);
      if (isTargeted) {
        drawReticle(ctx, x - 1, 117.5, 118, 34.5, this.elapsed);
      }
    });

    // 消息窗
    drawPanel(ctx, 0, 156, VIEW_W, 44);
    if (this.bMode === 'msg') {
      const page = this.bPages[this.bPage] ?? '';
      page.split('\n').slice(0, 3).forEach((l, i) => this.text(ctx, l, 8, 162 + i * 11, SDV.ink, 9));
      if (Math.floor(this.elapsed * 4) % 2 === 0) {
        this.text(ctx, '▼', VIEW_W - 18, 183, SDV.inkAccent, 9);
      }
    } else if (this.bMode === 'target') {
      const t = this.targets[this.targetIdx];
      const tag = t?.shieldItem ? ' [护罩]' : (t && t.status !== 'none' ? ` [${statusName(t.status)}]` : '');
      this.text(ctx, `选择目标：${t?.name ?? ''}  体${t?.hp ?? 0}/${t?.base.hp ?? 0}${tag}`, 8, 164, SDV.inkTitle, 9, true);
      this.text(ctx, '←→切换  A确认  B取消', 8, 180, SDV.inkMuted, 9);
    } else {
      this.text(ctx, `${this.bActor?.name ?? ''} 的回合`, 8, 164, SDV.inkTitle, 10, true);
      this.text(ctx, `第 ${b.round} 回合`, 8, 180, SDV.inkMuted, 9);
    }

    // 指令/子菜单/行动顺位条
    drawPanel(ctx, 0, 200, VIEW_W, 40);
    if (this.bMode === 'msg' || this.bMode === 'target') {
      const order = b.upcomingOrder(this.bActor?.uid, 5);
      this.text(ctx, '顺位', 7, 208, SDV.inkMuted, 8, true);
      order.forEach((u, i) => {
        const bx = 30 + i * 44;
        const isParty = u.side === 'party';
        const isFirst = i === 0;
        ctx.save();
        ctx.fillStyle = isParty ? (isFirst ? '#2e7d32' : '#4e8a42') : (isFirst ? '#a83224' : '#7d2b22');
        roundRectPath(ctx, bx, 205, 41, 14, 2.5);
        ctx.fill();
        ctx.strokeStyle = isFirst ? '#ffe26a' : SDV.woodOutline;
        ctx.lineWidth = isFirst ? 1.3 : 0.85;
        ctx.stroke();
        ctx.restore();
        const shortName = u.name.length > 3 ? u.name.slice(-2) : u.name;
        ctx.font = `${isFirst ? 'bold ' : ''}7.5px ${FONT_UI}`;
        const tw = ctx.measureText(shortName).width;
        this.text(ctx, shortName, bx + (41 - tw) / 2, 208.5, '#fff8e2', 7.5, isFirst);
      });
      if (this.bMode === 'msg') {
        this.textCenter(ctx, `A/点击:继续   START:自动战报(${this.bAuto ? '开' : '关'})`, 224, this.bAuto ? SDV.inkGreen : SDV.inkMuted, 8, this.bAuto);
      } else {
        this.textCenter(ctx, '←→切换目标   A确认   B返回指令', 224, SDV.inkMuted, 8);
      }
    } else if (this.bMode === 'command') {
      ['战斗', '法术', '物品', '防御', '撤退'].forEach((s, i) => {
        const active = this.bSel === i;
        if (active) this.selectBar(ctx, 4 + i * 49, 210, 46, 20);
        this.text(ctx, `${active ? '▶' : ' '}${s}`, 10 + i * 49, 214, active ? SDV.inkAccent : SDV.ink, 10, active);
      });
    } else if (this.bMode === 'skill') {
      const list = this.bActor!.skills;
      const start = Math.max(0, Math.min(this.bSel - 1, list.length - 2));
      list.slice(start, start + 2).forEach((sid, i) => {
        const sd = skills[sid];
        const idx = start + i;
        const ok = this.bActor!.mp >= sd.mp;
        const active = this.bSel === idx;
        if (active) this.selectBar(ctx, 6, 205 + i * 15, VIEW_W - 22, 14);
        this.text(ctx, `${active ? '▶' : ' '}${sd.name} MP${sd.mp} ${sd.desc}`, 8, 207 + i * 15, ok ? (active ? SDV.inkAccent : SDV.ink) : SDV.inkDisabled, 9, active);
      });
      if (list.length > 2) {
        drawScrollArrows(ctx, VIEW_W - 14, 204, 228, start > 0, start + 2 < list.length, this.bSel, list.length);
      }
    } else if (this.bMode === 'item') {
      const list = this.battleItems();
      const start = Math.max(0, Math.min(this.bSel - 1, list.length - 2));
      list.slice(start, start + 2).forEach((id, i) => {
        const it = items[id];
        const idx = start + i;
        const active = this.bSel === idx;
        if (active) this.selectBar(ctx, 6, 205 + i * 15, VIEW_W - 22, 14);
        this.text(ctx, `${active ? '▶' : ' '}${it.name} ×${this.state.inventory[id]}  ${it.desc}`, 8, 207 + i * 15, active ? SDV.inkAccent : SDV.ink, 9, active);
      });
      if (list.length > 2) {
        drawScrollArrows(ctx, VIEW_W - 14, 204, 228, start > 0, start + 2 < list.length, this.bSel, list.length);
      }
    }

    this.fx.draw(ctx);

    // 遇敌双闪 + 百叶窗转场（纯视觉，不阻塞输入）
    if (this.battleIntro > 0) {
      const p = 1 - this.battleIntro / 0.34;
      if (p < 0.28) {
        const flash = Math.sin((p / 0.28) * Math.PI * 2) > 0;
        if (flash) {
          ctx.fillStyle = 'rgba(255,247,224,0.72)';
          ctx.fillRect(0, 0, VIEW_W, GAME_H);
        }
      }
      const bands = 6;
      const bh = GAME_H / bands;
      const cover = Math.max(0, 1 - p) * bh;
      ctx.fillStyle = '#241208';
      for (let i = 0; i < bands; i++) {
        ctx.fillRect(0, Math.round(i * bh), VIEW_W, Math.ceil(cover));
      }
    }

    ctx.restore();
  }

  private drawGameOver(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#2b1210';
    ctx.fillRect(0, 0, VIEW_W, GAME_H);
    drawPanel(ctx, 26, 44, VIEW_W - 52, 152, '#c93824');
    this.textCenter(ctx, '胜败乃兵家常事', 64, '#a8241c', 14.5, true, true);
    const opts = ['读取最近存档', '选择存档位', '返回标题'];
    opts.forEach((label, i) => {
      const y = 104 + i * 24;
      const active = this.gameoverSel === i;
      if (active) {
        this.selectBar(ctx, 54, y - 3, VIEW_W - 108, 19);
      }
      this.textCenter(ctx, `${active ? '▶ ' : '  '}${label}`, y, active ? SDV.inkAccent : SDV.ink, 10.5, active);
    });
    this.textCenter(ctx, '↑↓选择  A确认', 178, SDV.inkMuted, 8);
  }

  private drawEnding(ctx: CanvasRenderingContext2D): void {
    drawFullOceanBg(ctx, this.elapsed * 0.5);
    const nz = this.sprites.portrait('nezha');
    const ln = this.sprites.portrait('longnv');
    if (nz) {
      drawPanel(ctx, 68, 10, 42, 42);
      ctx.drawImage(nz, 73, 15, 32, 32);
    }
    if (ln) {
      drawPanel(ctx, 146, 10, 42, 42);
      ctx.drawImage(ln, 151, 15, 32, 32);
    }
    drawPanel(ctx, 18, 56, VIEW_W - 36, 162);
    this.textCenter(ctx, '第一章 · 哪吒闹海 · 完', 67, SDV.inkTitle, 13.5, true, true);
    this.textCenter(ctx, '东海龙王伏诛，陈塘关重归安宁。', 94, SDV.ink, 9.5);
    this.textCenter(ctx, '但哪吒的命运，才刚刚开始……', 112, SDV.ink, 9.5);

    // 通关统计羊皮纸内凹卡
    const leaderLv = this.state.party[0]?.level ?? 12;
    const chestCount = this.state.opened.filter((k) => k.endsWith(':4,2') || k.endsWith(':12,12') || k.endsWith(':14,2') || k.endsWith(':14,10') || k.endsWith(':15,10')).length;
    ctx.save();
    ctx.fillStyle = '#e8be7a';
    roundRectPath(ctx, 30, 132, VIEW_W - 60, 40, 2.5);
    ctx.fill();
    ctx.strokeStyle = '#b57a3c';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.restore();
    this.text(ctx, `哪吒等级：Lv.${leaderLv}`, 42, 138, SDV.inkTitle, 9, true);
    this.text(ctx, `队伍人数：${this.state.party.length} 人`, 136, 138, SDV.inkBlue, 9, true);
    this.text(ctx, `结余银两：${this.state.gold} 两`, 42, 154, SDV.ink, 9, true);
    this.text(ctx, `开启宝箱：${chestCount} / 5`, 136, 154, SDV.inkGreen, 9, true);

    this.textCenter(ctx, '（敬请期待：地府十殿 · 莲花重生）', 180, SDV.inkMuted, 9);
    this.textCenter(ctx, '按 A 返回标题', 198, SDV.inkAccent, 10, true);
  }
}
