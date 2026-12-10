// 游戏主控：场景状态机 + 渲染（灰盒，无美术资源）
// 场景：title → map ⇄ dialog/battle/menu → ending/gameover

import { Battle, statusName } from '../core/battle.ts';
import type { BattleEvent, PlayerAction, Unit } from '../core/types.ts';
import { makeRNG, type RNG } from '../core/rng.ts';
import { makeEnemyUnit, makePartyUnit, learnInitialSkills } from '../core/progression.ts';
import { atkOf, defOf, expNeed } from '../core/formulas.ts';
import { characters, dialogs, enemyDefs, items, mapData, skills } from './data.ts';
import { CTRL, CTRL_H, GAME_H, VIEW_H, VIEW_W, type InputAction, type Platform } from '../platform/platform.ts';

type Scene = 'title' | 'map' | 'dialog' | 'battle' | 'menu' | 'gameover' | 'ending';

interface GameState {
  party: Unit[];
  inventory: Record<string, number>;
  gold: number;
  flags: Record<string, boolean>;
  opened: string[];
  pos: { x: number; y: number };
  dir: 'up' | 'down' | 'left' | 'right';
}

const SAVE_KEY = 'nezha_m0_save_v1';
const TILE = 16;

export class Game {
  private scene: Scene = 'title';
  private state: GameState = this.freshState();
  private rng: RNG = makeRNG((Date.now() % 100000) + 7);
  private titleSel = 0;
  private hasSave = false;

  // 对话
  private dlgPages: string[] = [];
  private dlgIndex = 0;
  private dlgAfter: (() => void) | null = null;

  // 战斗 UI
  private battle: Battle | null = null;
  private bPages: string[] = [];
  private bPage = 0;
  private bAfter: 'command' | 'pump' | 'end' = 'pump';
  private bDone: 'won' | 'lost' | 'fled' | null = null;
  private bGold = 0;
  private bActor: Unit | null = null;
  private bMode: 'msg' | 'command' | 'skill' | 'item' | 'target' = 'msg';
  private bSel = 0;
  private pending: Partial<PlayerAction> = {};
  private targets: Unit[] = [];
  private targetIdx = 0;
  private bossKey: string | null = null;

  // 菜单
  private menuSel = 0;

  private platform: Platform;

  constructor(platform: Platform) {
    this.platform = platform;
    this.hasSave = !!platform.storageGet(SAVE_KEY);
    platform.onInput((a) => this.input(a));
    const loop = () => {
      this.render(platform.getContext());
      platform.raf(loop);
    };
    platform.raf(loop);
  }

  private freshState(): GameState {
    const nezha = makePartyUnit(characters.nezha);
    learnInitialSkills(nezha, skills);
    return {
      party: [nezha],
      inventory: { jinchuangyao: 4, jieducao: 2 },
      gold: 60,
      flags: {},
      opened: [],
      pos: { ...mapData.start },
      dir: 'down',
    };
  }

  // ================= 输入 =================

  input(a: InputAction): void {
    switch (this.scene) {
      case 'title': return this.inputTitle(a);
      case 'map': return this.inputMap(a);
      case 'dialog': return this.inputDialog(a);
      case 'battle': return this.inputBattle(a);
      case 'menu': return this.inputMenu(a);
      case 'gameover':
        if (a === 'a') {
          if (!this.load()) {
            this.state = this.freshState();
          }
          this.scene = 'map';
        }
        return;
      case 'ending':
        if (a === 'a') { this.scene = 'title'; this.hasSave = !!this.platform.storageGet(SAVE_KEY); }
        return;
    }
  }

  private inputTitle(a: InputAction): void {
    const options = this.hasSave ? 2 : 1;
    if (a === 'up' || a === 'down') this.titleSel = (this.titleSel + 1) % options;
    if (a === 'a') {
      if (this.hasSave && this.titleSel === 1) {
        this.load();
      } else {
        this.state = this.freshState();
      }
      this.scene = 'map';
      this.openDialog(['陈塘关外，海风腥咸。','（方向键移动，撞向人物/宝箱互动；START 打开菜单）']);
    }
  }

  private inputMap(a: InputAction): void {
    if (a === 'start') { this.scene = 'menu'; this.menuSel = 0; return; }
    const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as const;
    if (a in d) {
      const [dx, dy] = d[a as keyof typeof d];
      this.state.dir = a as GameState['dir'];
      this.tryMove(dx, dy);
    }
  }

  private inputDialog(a: InputAction): void {
    if (a !== 'a' && a !== 'b') return;
    this.dlgIndex += 1;
    if (this.dlgIndex >= this.dlgPages.length) {
      const after = this.dlgAfter;
      this.dlgAfter = null;
      this.scene = 'map';
      after?.();
    }
  }

  private inputMenu(a: InputAction): void {
    if (a === 'b' || a === 'start') { this.scene = 'map'; return; }
    if (a === 'up') this.menuSel = (this.menuSel + 2) % 3;
    if (a === 'down') this.menuSel = (this.menuSel + 1) % 3;
    if (a === 'a') {
      if (this.menuSel === 0) { this.save(); this.scene = 'map'; this.openDialog(dialogs.saved); }
      else if (this.menuSel === 1) {
        const ok = this.load();
        this.scene = 'map';
        this.openDialog(ok ? dialogs.loaded : dialogs.no_save);
      } else this.scene = 'map';
    }
  }

  // ================= 地图 =================

  private tileAt(x: number, y: number): string {
    if (x < 0 || y < 0 || x >= mapData.w || y >= mapData.h) return '#';
    return mapData.rows[y][x];
  }

  private tryMove(dx: number, dy: number): void {
    const nx = this.state.pos.x + dx;
    const ny = this.state.pos.y + dy;
    const tile = this.tileAt(nx, ny);
    if (tile === '#' || tile === '~') return;
    const key = `${nx},${ny}`;
    const ev = mapData.events[key];
    if (ev && !this.state.opened.includes(key)) {
      this.triggerEvent(key, ev);
      return;
    }
    this.state.pos = { x: nx, y: ny };
    if (tile === '.') this.rollEncounter(nx);
  }

  private triggerEvent(key: string, ev: import('./data.ts').MapEvent): void {
    const st = this.state;
    switch (ev.type) {
      case 'inn':
        if (st.gold >= (ev.cost ?? 0)) {
          st.gold -= ev.cost ?? 0;
          for (const u of st.party) {
            u.hp = u.base.hp; u.mp = u.base.mp;
            if (u.status !== 'dead') u.status = 'none';
            else { u.status = 'none'; u.hp = Math.floor(u.base.hp / 2); }
          }
          this.save();
          this.openDialog(dialogs.inn_ok);
        } else this.openDialog(dialogs.inn_poor);
        return;
      case 'npc': {
        const dlgKey = ev.altFlag && st.flags[ev.altFlag] && ev.altDialog ? ev.altDialog : ev.dialog!;
        this.openDialog(dialogs[dlgKey], () => {
          if (ev.join && !st.party.some((u) => u.defId === ev.join)) {
            const nu = makePartyUnit(characters[ev.join]);
            learnInitialSkills(nu, skills);
            st.party.push(nu);
          }
          if (ev.once) st.opened.push(key);
          this.save();
        });
        return;
      }
      case 'chest':
        st.inventory[ev.item!] = (st.inventory[ev.item!] ?? 0) + (ev.qty ?? 1);
        st.opened.push(key);
        this.save();
        this.openDialog(dialogs[ev.dialog!]);
        return;
      case 'boss':
        this.bossKey = key;
        this.startBattle([ev.enemy!], false, ev.flag);
        return;
      case 'exit':
        if (ev.requires && !st.flags[ev.requires]) {
          this.openDialog(dialogs[ev.lockedDialog!]);
        } else {
          this.save();
          this.scene = 'ending';
        }
        return;
    }
  }

  private rollEncounter(x: number): void {
    const zone = x >= 13 ? mapData.encounters.shore : mapData.encounters.field;
    if (this.rng.chance(zone.rate)) {
      const group = zone.groups[this.rng.int(0, zone.groups.length - 1)];
      this.startBattle(group, true);
    }
  }

  private openDialog(pages: string[], after?: () => void): void {
    this.dlgPages = pages;
    this.dlgIndex = 0;
    this.dlgAfter = after ?? null;
    this.scene = 'dialog';
  }

  // ================= 战斗 =================

  private startBattle(enemyIds: string[], canFlee: boolean, winFlag?: string): void {
    const enemies = enemyIds.map((id, i) => makeEnemyUnit(enemyDefs[id], i));
    this.battle = new Battle(this.state.party, enemies, this.rng, {
      skills, items, enemyDefs, inventory: this.state.inventory,
    }, { canFlee });
    this.bossKey = this.bossKey ?? null;
    this.winFlag = winFlag ?? null;
    this.bDone = null;
    this.bGold = 0;
    this.scene = 'battle';
    this.bMode = 'msg';
    this.pumpBattle();
  }

  private winFlag: string | null = null;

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
    const lines: string[] = [];
    for (const e of events) {
      if (e.t === 'msg') lines.push(e.text);
      else if (e.t === 'exp') lines.push(`${this.battle!.unit(e.uid)?.name} 获得 ${e.amount} 点经验。`);
      else if (e.t === 'levelUp') {
        const u = this.battle!.unit(e.uid);
        lines.push(`${u?.name} 升到了 Lv.${e.level}！`);
        if (e.learned.length) lines.push(`习得法术：${e.learned.join('、')}！`);
      } else if (e.t === 'win') { this.bGold = e.gold; lines.push(`获得 ${e.gold} 两银子。`); }
    }
    this.bPages = [];
    for (let i = 0; i < lines.length; i += 3) this.bPages.push(lines.slice(i, i + 3).join('\n'));
    this.bPage = 0;
  }

  private resolveMsg(): void {
    if (this.bAfter === 'command') { this.bMode = 'command'; this.bSel = 0; }
    else if (this.bAfter === 'end') this.finalizeBattle();
    else this.pumpBattle();
  }

  private finalizeBattle(): void {
    const st = this.state;
    for (const u of st.party) {
      if (u.status === 'sleep' || u.status === 'confusion') u.status = 'none';
      u.defending = false;
    }
    if (this.bDone === 'won') {
      st.gold += this.bGold;
      if (this.winFlag) st.flags[this.winFlag] = true;
      if (this.bossKey) st.opened.push(this.bossKey);
      this.save();
      this.scene = 'map';
    } else if (this.bDone === 'fled') {
      this.scene = 'map';
    } else {
      this.scene = 'gameover';
    }
    this.battle = null;
    this.bossKey = null;
    this.winFlag = null;
  }

  private inputBattle(a: InputAction): void {
    if (this.bMode === 'msg') {
      if (a === 'a' || a === 'b') {
        this.bPage += 1;
        if (this.bPage >= this.bPages.length) this.resolveMsg();
      }
      return;
    }
    if (this.bMode === 'command') {
      const cmds = ['战斗', '法术', '物品', '防御', '撤退'];
      if (a === 'up') this.bSel = (this.bSel + cmds.length - 1) % cmds.length;
      if (a === 'down') this.bSel = (this.bSel + 1) % cmds.length;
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
        if (sd.target === 'enemy') this.beginTarget(pending, this.battle!.alive('enemy'));
        else if (sd.target === 'ally') this.beginTarget(pending, this.battle!.alive('party'));
        else this.submit(pending); // allEnemies / allAllies / self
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
      return;
    }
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
    const step = this.battle!.playerAct(this.bActor!.uid, action as PlayerAction);
    this.pushPages(step.events);
    if (step.done && step.done !== 'running') {
      this.bDone = step.done;
      this.bAfter = 'end';
    } else this.bAfter = 'pump';
    this.bMode = 'msg';
    if (this.bPages.length === 0) this.resolveMsg();
  }

  // ================= 存档 =================

  private save(): void {
    this.platform.storageSet(SAVE_KEY, JSON.stringify({ v: 1, state: this.state }));
    this.hasSave = true;
  }

  private load(): boolean {
    const raw = this.platform.storageGet(SAVE_KEY);
    if (!raw) return false;
    try {
      const data = JSON.parse(raw);
      if (data.v !== 1) return false;
      this.state = data.state as GameState;
      return true;
    } catch {
      return false;
    }
  }

  // ================= 渲染 =================

  private render(ctx: CanvasRenderingContext2D): void {
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    switch (this.scene) {
      case 'title': this.drawTitle(ctx); break;
      case 'map': this.drawMap(ctx); break;
      case 'dialog': this.drawMap(ctx); this.drawDialog(ctx); break;
      case 'battle': this.drawBattle(ctx); break;
      case 'menu': this.drawMap(ctx); this.drawMenu(ctx); break;
      case 'gameover': this.drawGameOver(ctx); break;
      case 'ending': this.drawEnding(ctx); break;
    }
    this.drawControls(ctx);
  }

  private text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, color = '#fff', size = 10): void {
    ctx.fillStyle = color;
    ctx.font = `${size}px sans-serif`;
    ctx.textBaseline = 'top';
    ctx.fillText(s, x, y);
  }

  private box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
    ctx.fillStyle = '#101c3c';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  private drawTitle(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#0a1430';
    ctx.fillRect(0, 0, VIEW_W, GAME_H);
    this.text(ctx, '哪吒伏魔录', 58, 60, '#f5c542', 24);
    this.text(ctx, '灰盒原型 M0 · 封神题材回合制 RPG', 40, 100, '#8899bb', 10);
    this.text(ctx, '新的旅程', 100, 150, this.titleSel === 0 ? '#fff' : '#667', 12);
    if (this.hasSave) this.text(ctx, '继续旅程', 100, 170, this.titleSel === 1 ? '#fff' : '#667', 12);
    this.text(ctx, 'A/点击 确认', 92, 210, '#556', 10);
  }

  private drawMap(ctx: CanvasRenderingContext2D): void {
    const camX = Math.max(0, Math.min(this.state.pos.x * TILE - 120, mapData.w * TILE - VIEW_W));
    const camY = Math.max(0, Math.min(this.state.pos.y * TILE - 112, mapData.h * TILE - GAME_H));
    for (let y = 0; y < mapData.h; y++) {
      for (let x = 0; x < mapData.w; x++) {
        const t = this.tileAt(x, y);
        const sx = x * TILE - camX;
        const sy = y * TILE - camY;
        if (sx < -TILE || sy < -TILE || sx > VIEW_W || sy > GAME_H) continue;
        ctx.fillStyle = t === '#' ? '#1e4d2b' : t === ',' ? '#c9b27c' : t === '~' ? '#2a6db5' : '#4a8f3c';
        ctx.fillRect(sx, sy, TILE, TILE);
        if (t === '#') { ctx.fillStyle = '#153a20'; ctx.fillRect(sx + 3, sy + 3, 10, 10); }
        if (t === '~') { ctx.fillStyle = '#3d84cf'; ctx.fillRect(sx + 2, sy + 6, 12, 2); }
      }
    }
    // 事件标记
    for (const [key, ev] of Object.entries(mapData.events)) {
      if (this.state.opened.includes(key)) continue;
      const [x, y] = key.split(',').map(Number);
      const sx = x * TILE - camX;
      const sy = y * TILE - camY;
      if (ev.type === 'inn') { ctx.fillStyle = '#a03030'; ctx.fillRect(sx + 1, sy + 1, 14, 14); this.text(ctx, '栈', sx + 3, sy + 3, '#fff', 10); }
      else if (ev.type === 'npc') { ctx.fillStyle = '#e8c840'; ctx.fillRect(sx + 4, sy + 2, 8, 12); }
      else if (ev.type === 'chest') { ctx.fillStyle = '#8a5a20'; ctx.fillRect(sx + 2, sy + 4, 12, 9); ctx.fillStyle = '#f5c542'; ctx.fillRect(sx + 6, sy + 7, 4, 3); }
      else if (ev.type === 'boss') { ctx.fillStyle = '#2c5f8a'; ctx.fillRect(sx + 1, sy + 1, 14, 14); this.text(ctx, '龙', sx + 3, sy + 3, '#fff', 10); }
      else if (ev.type === 'exit') this.text(ctx, '▶', sx + 3, sy + 3, '#f5c542', 10);
    }
    // 玩家
    const px = this.state.pos.x * TILE - camX;
    const py = this.state.pos.y * TILE - camY;
    ctx.fillStyle = '#e74c3c';
    ctx.fillRect(px + 3, py + 2, 10, 12);
    ctx.fillStyle = '#fff';
    const notch = { up: [7, 2], down: [7, 12], left: [3, 7], right: [11, 7] }[this.state.dir];
    ctx.fillRect(px + notch[0], py + notch[1], 2, 2);
    // HUD
    this.box(ctx, 2, 2, 108, 16);
    this.text(ctx, `银两:${this.state.gold}  START菜单`, 6, 6, '#f5c542', 9);
  }

  private drawDialog(ctx: CanvasRenderingContext2D): void {
    this.box(ctx, 4, 164, VIEW_W - 8, 72);
    const page = this.dlgPages[this.dlgIndex] ?? '';
    const lines = this.wrap(page, 22);
    lines.slice(0, 4).forEach((l, i) => this.text(ctx, l, 12, 172 + i * 14, '#fff', 11));
    this.text(ctx, '▼', VIEW_W - 22, 222, '#f5c542', 10);
  }

  private wrap(s: string, n: number): string[] {
    const out: string[] = [];
    for (const para of s.split('\n')) {
      for (let i = 0; i < para.length; i += n) out.push(para.slice(i, i + n));
      if (para.length === 0) out.push('');
    }
    return out;
  }

  private drawMenu(ctx: CanvasRenderingContext2D): void {
    this.box(ctx, 12, 16, VIEW_W - 24, 208);
    this.text(ctx, '— 队伍状态 —', 80, 24, '#f5c542', 12);
    this.state.party.forEach((u, i) => {
      const y = 46 + i * 52;
      this.text(ctx, `${u.name}  Lv.${u.level}`, 24, y, u.color, 12);
      this.text(ctx, `体力 ${u.hp}/${u.base.hp}   法力 ${u.mp}/${u.base.mp}`, 24, y + 15, '#fff', 10);
      this.text(ctx, `攻 ${atkOf(u)}  防 ${defOf(u)}  敏 ${u.base.agility}  经验 ${u.exp}/${expNeed(u.level)}`, 24, y + 28, '#9ab', 9);
      if (u.status !== 'none') this.text(ctx, statusName(u.status), 190, y, '#e74c3c', 10);
    });
    ['存档', '读档', '返回'].forEach((s, i) => {
      this.text(ctx, `${this.menuSel === i ? '▶' : '  '} ${s}`, 40 + i * 64, 200, this.menuSel === i ? '#fff' : '#667', 12);
    });
  }

  private drawBattle(ctx: CanvasRenderingContext2D): void {
    const b = this.battle;
    if (!b) return;
    // 敌方区
    ctx.fillStyle = '#0a1430';
    ctx.fillRect(0, 0, VIEW_W, 116);
    const enemies = b.units.filter((u) => u.side === 'enemy');
    enemies.forEach((e, i) => {
      const size = e.isBoss ? 72 : 48;
      const ex = 30 + i * 76;
      const ey = 14 + (72 - size) / 2;
      if (e.status === 'dead') {
        ctx.fillStyle = '#222';
        ctx.fillRect(ex, ey + size - 8, size, 8);
        return;
      }
      ctx.fillStyle = e.color;
      ctx.fillRect(ex, ey, size, size);
      if (e.shieldItem) {
        ctx.strokeStyle = '#7fe7ff';
        ctx.lineWidth = 2;
        ctx.strokeRect(ex - 3, ey - 3, size + 6, size + 6);
        this.text(ctx, '罩', ex + size - 14, ey + 2, '#7fe7ff', 10);
      }
      this.text(ctx, e.name, ex, ey + size + 3, '#fff', 9);
      // HP 条
      ctx.fillStyle = '#400';
      ctx.fillRect(ex, ey + size + 15, size, 4);
      ctx.fillStyle = '#e74c3c';
      ctx.fillRect(ex, ey + size + 15, size * (e.hp / e.base.hp), 4);
      if (e.status !== 'none') this.text(ctx, statusName(e.status), ex + size - 20, ey + size + 3, '#e8c840', 9);
      if (this.bMode === 'target' && this.targets[this.targetIdx]?.uid === e.uid) {
        this.text(ctx, '▼', ex + size / 2 - 5, ey - 13, '#f5c542', 12);
      }
    });
    // 我方状态行
    this.box(ctx, 0, 116, VIEW_W, 40);
    const party = b.units.filter((u) => u.side === 'party');
    party.forEach((u, i) => {
      const x = 6 + i * 126;
      const active = this.bActor?.uid === u.uid && this.bMode !== 'msg';
      this.text(ctx, `${active ? '▶' : ''}${u.name} Lv${u.level}`, x, 120, u.status === 'dead' ? '#555' : u.color, 10);
      this.text(ctx, `体${u.hp}/${u.base.hp} 法${u.mp}/${u.base.mp}`, x, 133, '#fff', 9);
      if (u.status !== 'none') this.text(ctx, statusName(u.status), x + 92, 120, '#e8c840', 9);
      if (this.bMode === 'target' && this.targets[this.targetIdx]?.uid === u.uid) {
        this.text(ctx, '▼', x + 40, 108, '#f5c542', 12);
      }
    });
    // 消息窗
    this.box(ctx, 0, 156, VIEW_W, 44);
    if (this.bMode === 'msg') {
      const page = this.bPages[this.bPage] ?? '';
      page.split('\n').slice(0, 3).forEach((l, i) => this.text(ctx, l, 8, 162 + i * 13, '#fff', 10));
      this.text(ctx, '▼', VIEW_W - 18, 186, '#f5c542', 9);
    } else if (this.bMode === 'target') {
      this.text(ctx, `选择目标：${this.targets[this.targetIdx]?.name ?? ''}`, 8, 162, '#f5c542', 10);
      this.text(ctx, '←→切换  A确认  B取消', 8, 178, '#9ab', 9);
    } else {
      this.text(ctx, `${this.bActor?.name ?? ''} 的回合`, 8, 162, '#f5c542', 10);
      this.text(ctx, `回合 ${b.round}`, 8, 178, '#9ab', 9);
    }
    // 指令/子菜单
    this.box(ctx, 0, 200, VIEW_W, 40);
    if (this.bMode === 'command') {
      ['战斗', '法术', '物品', '防御', '撤退'].forEach((s, i) => {
        this.text(ctx, `${this.bSel === i ? '▶' : ''}${s}`, 8 + i * 50, 214, this.bSel === i ? '#fff' : '#667', 11);
      });
    } else if (this.bMode === 'skill') {
      const list = this.bActor!.skills;
      const start = Math.max(0, Math.min(this.bSel - 1, list.length - 2));
      list.slice(start, start + 2).forEach((sid, i) => {
        const sd = skills[sid];
        const idx = start + i;
        const ok = this.bActor!.mp >= sd.mp;
        this.text(ctx, `${this.bSel === idx ? '▶' : ''}${sd.name} MP${sd.mp} ${sd.desc}`, 8, 206 + i * 15, ok ? (this.bSel === idx ? '#fff' : '#9ab') : '#556', 10);
      });
    } else if (this.bMode === 'item') {
      const list = this.battleItems();
      const start = Math.max(0, Math.min(this.bSel - 1, list.length - 2));
      list.slice(start, start + 2).forEach((id, i) => {
        const it = items[id];
        const idx = start + i;
        this.text(ctx, `${this.bSel === idx ? '▶' : ''}${it.name} ×${this.state.inventory[id]}  ${it.desc}`, 8, 206 + i * 15, this.bSel === idx ? '#fff' : '#9ab', 10);
      });
    }
  }

  private drawGameOver(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#1a0505';
    ctx.fillRect(0, 0, VIEW_W, GAME_H);
    this.text(ctx, '胜败乃兵家常事', 60, 90, '#e74c3c', 16);
    this.text(ctx, '按 A 读取存档重来', 76, 130, '#9ab', 11);
  }

  private drawEnding(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#0a1430';
    ctx.fillRect(0, 0, VIEW_W, GAME_H);
    this.text(ctx, '第一章 · 完', 80, 70, '#f5c542', 18);
    this.text(ctx, '东海龙王伏诛，陈塘关重归安宁。', 32, 110, '#fff', 11);
    this.text(ctx, '但哪吒的命运，才刚刚开始……', 32, 128, '#fff', 11);
    this.text(ctx, '（后续：自刎 → 地府十殿 → 莲花重生）', 24, 160, '#667', 10);
    this.text(ctx, '按 A 返回标题', 88, 200, '#9ab', 10);
  }

  private drawControls(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#141414';
    ctx.fillRect(0, GAME_H, VIEW_W, CTRL_H);
    const draw = (r: { x: number; y: number; w: number; h: number }, label: string, round = false) => {
      ctx.fillStyle = '#2e2e2e';
      if (round) {
        ctx.beginPath();
        ctx.arc(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, 0, Math.PI * 2);
        ctx.fill();
      } else ctx.fillRect(r.x, r.y, r.w, r.h);
      this.text(ctx, label, r.x + r.w / 2 - label.length * 3, r.y + r.h / 2 - 5, '#aaa', 10);
    };
    draw(CTRL.up, '↑'); draw(CTRL.down, '↓'); draw(CTRL.left, '←'); draw(CTRL.right, '→');
    draw(CTRL.a, 'A', true); draw(CTRL.b, 'B', true); draw(CTRL.start, 'START');
  }
}
