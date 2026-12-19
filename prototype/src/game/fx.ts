// 战斗表现层：消费 BattleEvent 事件流 → 飘字/受击闪白/破盾光环/震屏
// 纯表现，不影响战斗逻辑；逻辑与表现分离便于 M3 替换正式美术动画

import type { BattleEvent } from '../core/types.ts';

export interface Rect { x: number; y: number; w: number; h: number }
export type RectResolver = (uid: string) => Rect | null;

interface Floater { x: number; y: number; text: string; color: string; age: number; ttl: number }
interface Flash { rect: Rect; age: number; ttl: number; color: string }
interface Ring { rect: Rect; age: number; ttl: number }

export class Fx {
  private floaters: Floater[] = [];
  private flashes: Flash[] = [];
  private rings: Ring[] = [];
  private shakeMag = 0;
  private shakeAge = 0;

  push(events: BattleEvent[], resolve: RectResolver): void {
    for (const e of events) {
      const r = 'uid' in e ? resolve(e.uid) : null;
      switch (e.t) {
        case 'damage':
          if (r) {
            this.floaters.push({ x: r.x + r.w / 2, y: r.y, text: `-${e.amount}`, color: '#ff5544', age: 0, ttl: 0.9 });
            this.flashes.push({ rect: r, age: 0, ttl: 0.16, color: 'rgba(255,255,255,0.75)' });
          }
          this.shakeMag = Math.max(this.shakeMag, e.amount > 40 ? 5 : 2.5);
          this.shakeAge = 0;
          break;
        case 'heal':
          if (r && e.amount > 0) this.floaters.push({ x: r.x + r.w / 2, y: r.y, text: `+${e.amount}`, color: '#55dd77', age: 0, ttl: 0.9 });
          break;
        case 'status':
          if (r) this.floaters.push({ x: r.x + r.w / 2, y: r.y - 8, text: '异常!', color: '#e8c840', age: 0, ttl: 1.0 });
          break;
        case 'cure':
          if (r) this.floaters.push({ x: r.x + r.w / 2, y: r.y - 8, text: '解除', color: '#7fe7ff', age: 0, ttl: 0.9 });
          break;
        case 'death':
          if (r) this.flashes.push({ rect: r, age: 0, ttl: 0.4, color: 'rgba(20,20,20,0.85)' });
          break;
        case 'shieldBreak':
          if (r) this.rings.push({ rect: r, age: 0, ttl: 0.55 });
          this.shakeMag = 7;
          this.shakeAge = 0;
          break;
        case 'levelUp':
          if (r) this.floaters.push({ x: r.x + r.w / 2, y: r.y - 10, text: 'LEVEL UP!', color: '#f5c542', age: 0, ttl: 1.2 });
          break;
        default:
          break;
      }
    }
  }

  update(dt: number): void {
    const step = <T extends { age: number; ttl: number }>(arr: T[]) => {
      for (const it of arr) it.age += dt;
      return arr.filter((it) => it.age < it.ttl);
    };
    this.floaters = step(this.floaters);
    this.flashes = step(this.flashes);
    this.rings = step(this.rings);
    this.shakeAge += dt;
    if (this.shakeAge > 0.3) this.shakeMag = 0;
  }

  /** 震屏偏移（供渲染平移） */
  offset(): { x: number; y: number } {
    if (this.shakeMag <= 0) return { x: 0, y: 0 };
    const k = this.shakeMag * (1 - this.shakeAge / 0.3);
    return { x: Math.round(Math.sin(this.shakeAge * 70) * k), y: Math.round(Math.cos(this.shakeAge * 55) * k * 0.6) };
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const f of this.flashes) {
      ctx.fillStyle = f.color;
      ctx.globalAlpha = 1 - f.age / f.ttl;
      ctx.fillRect(f.rect.x, f.rect.y, f.rect.w, f.rect.h);
      ctx.globalAlpha = 1;
    }
    for (const r of this.rings) {
      const k = r.age / r.ttl;
      ctx.strokeStyle = '#7fe7ff';
      ctx.lineWidth = 3 * (1 - k) + 1;
      ctx.globalAlpha = 1 - k;
      const pad = 4 + k * 26;
      ctx.strokeRect(r.rect.x - pad, r.rect.y - pad, r.rect.w + pad * 2, r.rect.h + pad * 2);
      ctx.globalAlpha = 1;
    }
    for (const f of this.floaters) {
      const k = f.age / f.ttl;
      ctx.globalAlpha = k < 0.7 ? 1 : (1 - k) / 0.3;
      ctx.fillStyle = f.color;
      ctx.font = 'bold 12px sans-serif';
      ctx.textBaseline = 'top';
      const w = ctx.measureText(f.text).width;
      ctx.fillText(f.text, f.x - w / 2, f.y - 14 - k * 22);
      ctx.globalAlpha = 1;
    }
  }

  clear(): void {
    this.floaters = [];
    this.flashes = [];
    this.rings = [];
    this.shakeMag = 0;
  }
}
