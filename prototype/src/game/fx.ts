// 战斗表现层：消费 BattleEvent 事件流 → 描边飘字/闪白/斩击弧光/像素粒子/破盾光环/后仰前冲/阵亡消散/震屏
// 纯表现，不影响战斗逻辑；逻辑与表现分离便于 M3+ 迭代与后续迁入 Cocos

import type { BattleEvent } from '../core/types.ts';
import { FONT_UI, strokeEllipse } from './ui.ts';

export interface Rect { x: number; y: number; w: number; h: number }
export type RectResolver = (uid: string) => Rect | null;

interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
  ttl: number;
  rise: number;
}
interface Flash { rect: Rect; age: number; ttl: number; color: string }
interface Ring { rect: Rect; age: number; ttl: number }
interface Slash { rect: Rect; age: number; ttl: number }
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  age: number;
  ttl: number;
  cross?: boolean;
  gravity?: number;
}
interface Recoil { age: number; ttl: number }
interface Lunge { age: number; ttl: number; dirY: number }
interface Dissolve { age: number; ttl: number }

export class Fx {
  private floaters: Floater[] = [];
  private flashes: Flash[] = [];
  private rings: Ring[] = [];
  private slashes: Slash[] = [];
  private particles: Particle[] = [];
  private recoils = new Map<string, Recoil>();
  private lunges = new Map<string, Lunge>();
  private dissolves = new Map<string, Dissolve>();
  private shakeMag = 0;
  private shakeAge = 0;

  push(events: BattleEvent[], resolve: RectResolver): void {
    for (const e of events) {
      const r = 'uid' in e ? resolve(e.uid) : null;
      const isPartyCard = !!r && r.y >= 110;
      switch (e.t) {
        case 'damage':
          if (r) {
            const fy = isPartyCard ? r.y + 10 : r.y + 4;
            const rise = isPartyCard ? 12 : 24;
            this.floaters.push({
              x: r.x + r.w / 2,
              y: fy,
              text: `-${e.amount}`,
              color: isPartyCard ? '#ff7766' : '#ff5544',
              age: 0,
              ttl: 0.92,
              rise,
            });
            this.flashes.push({ rect: r, age: 0, ttl: 0.16, color: 'rgba(255,255,255,0.75)' });
            if (!isPartyCard) {
              this.slashes.push({ rect: r, age: 0, ttl: 0.22 });
            }
            if ('uid' in e) {
              this.recoils.set(e.uid, { age: 0, ttl: 0.22 });
            }
            if (e.amount > 45 || (!isPartyCard && e.amount > 25)) {
              this.spawnSparks(r.x + r.w / 2, r.y + r.h / 2, 6, ['#ffe794', '#ff8a33', '#fff7e8'], 55);
            }
          }
          this.shakeMag = Math.max(this.shakeMag, e.amount > 40 ? 5 : 2.5);
          this.shakeAge = 0;
          break;
        case 'heal':
          if (r && e.amount > 0) {
            const fy = isPartyCard ? r.y + 10 : r.y;
            const rise = isPartyCard ? 12 : 20;
            this.floaters.push({
              x: r.x + r.w / 2,
              y: fy,
              text: `+${e.amount}`,
              color: '#55ee88',
              age: 0,
              ttl: 0.9,
              rise,
            });
            this.spawnHealParticles(r, 7);
          }
          break;
        case 'status':
          if (r) {
            this.floaters.push({
              x: r.x + r.w / 2,
              y: isPartyCard ? r.y + 8 : r.y - 6,
              text: '异常!',
              color: '#ffe766',
              age: 0,
              ttl: 1.0,
              rise: isPartyCard ? 12 : 18,
            });
          }
          break;
        case 'cure':
          if (r) {
            this.floaters.push({
              x: r.x + r.w / 2,
              y: isPartyCard ? r.y + 8 : r.y - 6,
              text: '解除',
              color: '#7fe7ff',
              age: 0,
              ttl: 0.9,
              rise: isPartyCard ? 12 : 18,
            });
          }
          break;
        case 'death':
          if (r) {
            this.flashes.push({ rect: r, age: 0, ttl: 0.25, color: 'rgba(20,20,20,0.8)' });
          }
          if ('uid' in e) {
            this.dissolves.set(e.uid, { age: 0, ttl: 0.42 });
          }
          break;
        case 'shieldBreak':
          if (r) {
            this.rings.push({ rect: r, age: 0, ttl: 0.55 });
            this.spawnSparks(r.x + r.w / 2, r.y + r.h / 2, 14, ['#6fe4ff', '#ffffff', '#b5f3ff'], 88);
          }
          this.shakeMag = 7;
          this.shakeAge = 0;
          break;
        case 'levelUp':
          if (r) {
            this.floaters.push({
              x: r.x + r.w / 2,
              y: isPartyCard ? r.y + 4 : r.y - 10,
              text: 'LEVEL UP!',
              color: '#f5c542',
              age: 0,
              ttl: 1.2,
              rise: isPartyCard ? 12 : 20,
            });
            this.spawnHealParticles(r, 8, '#f5c542');
          }
          break;
        default:
          break;
      }
    }
  }

  /** 触发单位攻击/施法前冲（默认向下朝我方） */
  lunge(uid: string, dirY = 1): void {
    this.lunges.set(uid, { age: 0, ttl: 0.24, dirY });
  }

  /** 获取单位受击后仰/攻击前冲偏移 */
  unitOffset(uid: string): { x: number; y: number } {
    let x = 0;
    let y = 0;
    const rec = this.recoils.get(uid);
    if (rec && rec.age < rec.ttl) {
      const k = 1 - rec.age / rec.ttl;
      x += Math.round(Math.sin(rec.age * 85) * 4 * k);
    }
    const lng = this.lunges.get(uid);
    if (lng && lng.age < lng.ttl) {
      const p = lng.age / lng.ttl;
      const tri = p < 0.45 ? p / 0.45 : (1 - p) / 0.55;
      y += Math.round(tri * 8 * lng.dirY);
    }
    return { x, y };
  }

  /** 阵亡消散进度：0..1（未记录或已完成返回 1） */
  dissolveProgress(uid: string): number {
    const d = this.dissolves.get(uid);
    if (!d) return 1;
    return Math.min(1, d.age / d.ttl);
  }

  private spawnSparks(cx: number, cy: number, count: number, palette: string[], speed: number): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + ((i % 3) - 1) * 0.16;
      const spd = speed * (0.55 + (i % 4) * 0.18);
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 12,
        size: i % 3 === 0 ? 3 : 2,
        color: palette[i % palette.length],
        age: 0,
        ttl: 0.36 + (i % 3) * 0.08,
        gravity: 90,
      });
    }
  }

  private spawnHealParticles(r: Rect, count: number, mainColor = '#55ee88'): void {
    for (let i = 0; i < count; i++) {
      const px = r.x + 8 + ((i * (r.w - 16)) / Math.max(1, count - 1));
      const py = r.y + r.h * 0.65 - (i % 2) * 6;
      this.particles.push({
        x: px,
        y: py,
        vx: ((i % 3) - 1) * 4,
        vy: -24 - (i % 3) * 8,
        size: 2,
        color: i % 2 === 0 ? mainColor : '#ffe794',
        age: 0,
        ttl: 0.55 + (i % 3) * 0.09,
        cross: true,
        gravity: -8,
      });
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
    this.slashes = step(this.slashes);

    for (const p of this.particles) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.gravity) p.vy += p.gravity * dt;
    }
    this.particles = this.particles.filter((p) => p.age < p.ttl);

    for (const [uid, rec] of this.recoils) {
      rec.age += dt;
      if (rec.age >= rec.ttl) this.recoils.delete(uid);
    }
    for (const [uid, lng] of this.lunges) {
      lng.age += dt;
      if (lng.age >= lng.ttl) this.lunges.delete(uid);
    }
    for (const [uid, dis] of this.dissolves) {
      dis.age += dt;
      if (dis.age >= dis.ttl) this.dissolves.delete(uid);
    }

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
    // 1. 闪白层
    for (const f of this.flashes) {
      ctx.fillStyle = f.color;
      ctx.globalAlpha = 1 - f.age / f.ttl;
      ctx.fillRect(f.rect.x, f.rect.y, f.rect.w, f.rect.h);
      ctx.globalAlpha = 1;
    }

    // 2. 平滑白金弯月斩击弧光
    for (const s of this.slashes) {
      const k = s.age / s.ttl;
      const fade = 1 - k;
      const prog = Math.min(1, k * 1.65);
      const sx = s.rect.x + s.rect.w * 0.88;
      const sy = s.rect.y + s.rect.h * 0.12;
      const ex = s.rect.x + s.rect.w * (0.88 - prog * 0.78);
      const ey = s.rect.y + s.rect.h * (0.12 + prog * 0.78);
      const cx = (sx + ex) / 2 - s.rect.w * 0.18;
      const cy = (sy + ey) / 2 - s.rect.h * 0.14;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.globalAlpha = fade * 0.45;
      ctx.strokeStyle = '#ffbf47';
      ctx.lineWidth = 7 * (1 - k * 0.55);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(cx, cy, ex, ey);
      ctx.stroke();

      ctx.globalAlpha = fade;
      ctx.strokeStyle = '#fff9e6';
      ctx.lineWidth = 2.8 * (1 - k * 0.45);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(cx, cy, ex, ey);
      ctx.stroke();
      ctx.restore();
    }

    // 3. 破盾双层扩散光环（椭圆形能量冲击波）
    for (const r of this.rings) {
      const k = r.age / r.ttl;
      const cx = r.rect.x + r.rect.w / 2;
      const cy = r.rect.y + r.rect.h / 2;
      const rx = r.rect.w * 0.52 + k * 34;
      const ry = r.rect.h * 0.52 + k * 28;
      ctx.save();
      ctx.globalAlpha = (1 - k) * 0.85;
      ctx.strokeStyle = '#7fe7ff';
      ctx.lineWidth = 3.2 * (1 - k) + 1;
      strokeEllipse(ctx, cx, cy, rx, ry);

      ctx.globalAlpha = (1 - k) * 0.95;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4 * (1 - k) + 0.5;
      strokeEllipse(ctx, cx, cy, rx * 0.82, ry * 0.82);
      ctx.restore();
    }

    // 4. 爆发菱形火花 / 柔光治疗十字粒子
    for (const p of this.particles) {
      const k = p.age / p.ttl;
      ctx.save();
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = p.color;
      if (p.cross) {
        const s = 2.8;
        ctx.fillRect(p.x - s, p.y - 0.65, s * 2, 1.3);
        ctx.fillRect(p.x - 0.65, p.y - s, 1.3, s * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const r = p.size * 0.85 * (1 - k * 0.45);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - r);
        ctx.lineTo(p.x + r * 0.65, p.y);
        ctx.lineTo(p.x, p.y + r);
        ctx.lineTo(p.x - r * 0.65, p.y);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 5. 高清圆角描边飘字（前 0.12s 轻微弹跳上冲）
    ctx.save();
    ctx.font = `bold 12.5px ${FONT_UI}`;
    ctx.textBaseline = 'top';
    ctx.lineJoin = 'round';
    for (const f of this.floaters) {
      const k = f.age / f.ttl;
      const bounce = f.age < 0.12 ? Math.sin((f.age / 0.12) * Math.PI) * 5 : 0;
      const tx = f.x - ctx.measureText(f.text).width / 2;
      const ty = f.y - 6 - k * f.rise - bounce;
      ctx.globalAlpha = k < 0.7 ? 1 : (1 - k) / 0.3;
      ctx.strokeStyle = '#090c18';
      ctx.lineWidth = 2.8;
      ctx.strokeText(f.text, tx, ty);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, tx, ty);
    }
    ctx.restore();
  }

  clear(): void {
    this.floaters = [];
    this.flashes = [];
    this.rings = [];
    this.slashes = [];
    this.particles = [];
    this.recoils.clear();
    this.lunges.clear();
    this.dissolves.clear();
    this.shakeMag = 0;
  }
}
