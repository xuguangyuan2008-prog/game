// 复古中国风 UI 组件与战斗像素背景（纯 Canvas 2D，零外部资源）

import type { MapTheme } from '../core/world.ts';
import { CTRL, CTRL_H, GAME_H, VIEW_W, type InputAction } from '../platform/platform.ts';

/** 鎏金回纹复古面板 */
export function drawPanel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, accent = '#e8c870'): void {
  // 阴影底
  ctx.fillStyle = '#090e1f';
  ctx.fillRect(x + 1, y + 1, w, h);
  // 藏青主体
  ctx.fillStyle = '#122044';
  ctx.fillRect(x, y, w, h);
  // 顶部微亮分层
  ctx.fillStyle = '#1a2e5c';
  ctx.fillRect(x + 2, y + 2, w - 4, Math.min(8, Math.max(2, Math.floor(h * 0.2))));
  // 象牙外框
  ctx.fillStyle = '#f2ead3';
  ctx.fillRect(x, y, w, 1);
  ctx.fillRect(x, y + h - 1, w, 1);
  ctx.fillRect(x, y, 1, h);
  ctx.fillRect(x + w - 1, y, 1, h);
  // 鎏金内线
  ctx.fillStyle = accent;
  ctx.fillRect(x + 2, y + 2, w - 4, 1);
  ctx.fillRect(x + 2, y + h - 3, w - 4, 1);
  ctx.fillRect(x + 2, y + 2, 1, h - 4);
  ctx.fillRect(x + w - 3, y + 2, 1, h - 4);
  // 四角回纹像素饰角
  ctx.fillStyle = '#f5c542';
  const corners = [
    [x + 1, y + 1], [x + w - 3, y + 1],
    [x + 1, y + h - 3], [x + w - 3, y + h - 3],
  ];
  for (const [cx, cy] of corners) ctx.fillRect(cx, cy, 2, 2);
}

/** 像素进度条（可选扣血拖尾缓冲条） */
export function drawBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  fg: string,
  bg = '#24182a',
  trailRatio?: number,
  trailColor = '#f5a623',
): void {
  const r = Math.max(0, Math.min(1, ratio));
  ctx.fillStyle = '#090e1f';
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
  if (trailRatio !== undefined && trailRatio > r) {
    const tr = Math.max(r, Math.min(1, trailRatio));
    const tw = Math.round(w * tr);
    if (tw > 0) {
      ctx.fillStyle = trailColor;
      ctx.fillRect(x, y, tw, h);
    }
  }
  const fw = Math.round(w * r);
  if (fw > 0) {
    ctx.fillStyle = fg;
    ctx.fillRect(x, y, fw, h);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(x, y, fw, 1);
  }
}

/** 地图切换顶部鎏金横幅（进图 2.0s 淡入淡出） */
export function drawAreaBanner(ctx: CanvasRenderingContext2D, title: string, alpha: number): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.font = 'bold 11px sans-serif';
  const tw = Math.ceil(ctx.measureText(title).width);
  const w = Math.max(88, tw + 34);
  const h = 22;
  const x = Math.round((VIEW_W - w) / 2);
  const y = 26;
  ctx.fillStyle = 'rgba(9,14,31,0.86)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#e8c870';
  ctx.fillRect(x, y, w, 1);
  ctx.fillRect(x, y + h - 1, w, 1);
  ctx.fillRect(x, y, 1, h);
  ctx.fillRect(x + w - 1, y, 1, h);
  ctx.fillStyle = '#f5c542';
  ctx.fillRect(x + 3, y + 3, 2, h - 6);
  ctx.fillRect(x + w - 5, y + 3, 2, h - 6);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe794';
  ctx.fillText(title, Math.round((VIEW_W - tw) / 2), y + h / 2 + 0.5);
  ctx.restore();
}

/** 战斗选目标时的动态四角鎏金瞄准角标 */
export function drawReticle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  tick: number,
): void {
  const pulse = Math.round(Math.sin(tick * 9) * 1.5);
  const rx = x - 3 - pulse;
  const ry = y - 3 - pulse;
  const rw = w + 6 + pulse * 2;
  const rh = h + 6 + pulse * 2;
  const len = 7;
  const drawCorner = (color: string, ox: number, oy: number) => {
    ctx.fillStyle = color;
    // 左上
    ctx.fillRect(rx + ox, ry + oy, len, 2);
    ctx.fillRect(rx + ox, ry + oy, 2, len);
    // 右上
    ctx.fillRect(rx + rw - len + ox, ry + oy, len, 2);
    ctx.fillRect(rx + rw - 2 + ox, ry + oy, 2, len);
    // 左下
    ctx.fillRect(rx + ox, ry + rh - 2 + oy, len, 2);
    ctx.fillRect(rx + ox, ry + rh - len + oy, 2, len);
    // 右下
    ctx.fillRect(rx + rw - len + ox, ry + rh - 2 + oy, len, 2);
    ctx.fillRect(rx + rw - 2 + ox, ry + rh - len + oy, 2, len);
  };
  drawCorner('#090c18', 1, 1);
  drawCorner('#f5c542', 0, 0);
}

/** 统一滚动列表的 ▲/▼ 提示与 当前/总数 */
export function drawScrollArrows(
  ctx: CanvasRenderingContext2D,
  x: number,
  topY: number,
  botY: number,
  canUp: boolean,
  canDown: boolean,
  idx: number,
  total: number,
): void {
  if (total <= 0) return;
  ctx.font = '8px sans-serif';
  ctx.textBaseline = 'top';
  if (canUp) {
    ctx.fillStyle = '#f5c542';
    ctx.fillText('▲', x, topY);
  }
  if (canDown) {
    ctx.fillStyle = '#f5c542';
    ctx.fillText('▼', x, botY);
  }
  const label = `${idx + 1}/${total}`;
  const lw = ctx.measureText(label).width;
  ctx.fillStyle = '#8fa9cc';
  ctx.fillText(label, x + 8 - lw, Math.round((topY + botY) / 2));
}

/** 三套原创像素战斗远景背景 */
export function drawBattleBg(ctx: CanvasRenderingContext2D, theme: MapTheme, tick: number): void {
  if (theme === 'palace') {
    // 水晶龙宫深海背景
    const bands = ['#071830', '#0b2447', '#0f3059', '#143c6b', '#1b4b7a'];
    bands.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(0, i * 18, VIEW_W, 18);
    });
    // 远景龙柱剪影
    ctx.fillStyle = '#0a203e';
    for (let px = 12; px < VIEW_W; px += 58) {
      ctx.fillRect(px, 6, 12, 86);
      ctx.fillStyle = '#215482';
      ctx.fillRect(px + 2, 6, 2, 86);
      ctx.fillStyle = '#0a203e';
    }
    // 地面玉砖透视条
    ctx.fillStyle = '#155068';
    ctx.fillRect(0, 88, VIEW_W, 28);
    ctx.fillStyle = '#257991';
    for (let i = 0; i < 6; i++) ctx.fillRect(0, 90 + i * 5, VIEW_W, 1);
    for (let x = 0; x < VIEW_W; x += 28) {
      ctx.fillRect(x, 88, 1, 28);
    }
    // 上浮气泡
    ctx.fillStyle = '#7fe7ff';
    for (let i = 0; i < 9; i++) {
      const bx = (i * 31 + Math.floor(Math.sin(tick * 1.5 + i) * 5)) % VIEW_W;
      const by = 104 - Math.floor((tick * (14 + (i % 3) * 5) + i * 21) % 98);
      ctx.fillRect(bx, by, i % 3 === 0 ? 3 : 2, i % 3 === 0 ? 3 : 2);
    }
    return;
  }

  if (theme === 'town') {
    // 暮色陈塘背景
    const sky = ['#2a1a42', '#4a2654', '#7a3b4e', '#b85a48', '#de8b4a'];
    sky.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(0, i * 16, VIEW_W, 16);
    });
    ctx.fillStyle = '#1f162c';
    ctx.fillRect(0, 80, VIEW_W, 36);
    ctx.fillStyle = '#4c3e5e';
    for (let x = 0; x < VIEW_W; x += 24) ctx.fillRect(x, 88, 16, 1);
    return;
  }

  // 默认 coast：东海碧浪晴空
  const sky = ['#14366e', '#1e5094', '#2c6fb5', '#4a98cf', '#83c7e8'];
  sky.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(0, i * 13, VIEW_W, 13);
  });
  // 云层
  ctx.fillStyle = '#eef8ff';
  const cx1 = Math.floor((tick * 4) % (VIEW_W + 40)) - 20;
  ctx.fillRect(cx1, 14, 28, 6);
  ctx.fillRect(cx1 + 6, 10, 14, 4);
  const cx2 = Math.floor(((tick * 2.5) + 120) % (VIEW_W + 40)) - 20;
  ctx.fillRect(cx2, 24, 34, 5);
  ctx.fillRect(cx2 + 8, 21, 18, 3);
  // 远山/礁石
  ctx.fillStyle = '#1e5370';
  for (let i = 0; i < 6; i++) {
    const mx = i * 48 - 8;
    ctx.fillRect(mx, 56, 36, 10);
    ctx.fillRect(mx + 8, 49, 20, 7);
  }
  // 海浪动画
  ctx.fillStyle = '#1d5da3';
  ctx.fillRect(0, 65, VIEW_W, 51);
  ctx.fillStyle = '#7fe7ff';
  const shift = Math.floor(tick * 10) % 24;
  for (let row = 0; row < 4; row++) {
    for (let x = -24; x < VIEW_W + 24; x += 24) {
      ctx.fillRect(x + (row % 2 === 0 ? shift : -shift), 70 + row * 11, 10, 2);
    }
  }
  // 前景沙滩
  ctx.fillStyle = '#c9a96e';
  ctx.fillRect(0, 96, VIEW_W, 20);
  ctx.fillStyle = '#e6cf99';
  ctx.fillRect(0, 96, VIEW_W, 3);
}

/** 全屏海天背景（标题 / 结局画面使用，铺满 256×240） */
export function drawFullOceanBg(ctx: CanvasRenderingContext2D, tick: number): void {
  const sky = ['#102958', '#173d7a', '#2157a1', '#2e72bf', '#559fd6', '#8ecbe8'];
  sky.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(0, i * 18, VIEW_W, 18);
  });
  // 带淡金外晕的像素圆日（置于右侧远景天际）
  const sx = 232;
  const sy = 50;
  ctx.fillStyle = 'rgba(255,226,153,0.22)';
  ctx.fillRect(sx - 18, sy - 10, 36, 20);
  ctx.fillRect(sx - 14, sy - 14, 28, 28);
  ctx.fillRect(sx - 10, sy - 18, 20, 36);
  ctx.fillStyle = '#ffe299';
  ctx.fillRect(sx - 12, sy - 6, 24, 12);
  ctx.fillRect(sx - 10, sy - 10, 20, 20);
  ctx.fillRect(sx - 6, sy - 12, 12, 24);
  ctx.fillStyle = '#fff5cf';
  ctx.fillRect(sx - 8, sy - 4, 16, 8);
  ctx.fillRect(sx - 6, sy - 6, 12, 12);
  ctx.fillRect(sx - 4, sy - 8, 8, 16);
  ctx.fillStyle = '#eef8ff';
  const cx1 = Math.floor((tick * 4) % (VIEW_W + 44)) - 22;
  ctx.fillRect(cx1, 20, 32, 6);
  ctx.fillRect(cx1 + 8, 15, 16, 5);
  const cx2 = Math.floor(((tick * 2.4) + 120) % (VIEW_W + 44)) - 22;
  ctx.fillRect(cx2, 46, 36, 5);
  ctx.fillRect(cx2 + 10, 42, 18, 4);
  // 远山
  ctx.fillStyle = '#1b496e';
  for (let i = 0; i < 6; i++) {
    const mx = i * 48 - 10;
    ctx.fillRect(mx, 98, 38, 10);
    ctx.fillRect(mx + 8, 89, 22, 9);
  }
  // 辽阔海面铺满下半屏
  const sea = ['#1b5da3', '#185294', '#144580', '#10386b', '#0c2c56', '#092244'];
  sea.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(0, 108 + i * 22, VIEW_W, 22);
  });
  // 波光动画
  ctx.fillStyle = '#7fe7ff';
  const shift = Math.floor(tick * 11) % 28;
  for (let row = 0; row < 8; row++) {
    for (let x = -28; x < VIEW_W + 28; x += 28) {
      const lx = x + (row % 2 === 0 ? shift : -shift);
      ctx.fillRect(lx, 114 + row * 15, 8 + (row % 2) * 4, 2);
    }
  }
  // 金色海面反光
  ctx.fillStyle = 'rgba(255,226,153,0.35)';
  for (let row = 0; row < 6; row++) {
    ctx.fillRect(208 - row * 4, 112 + row * 14, 20 + row * 8, 2);
  }
}

/** 底部掌机风格虚拟按键 */
export function drawControls(ctx: CanvasRenderingContext2D, activeKey: InputAction | null): void {
  // 底座金属暗灰渐变
  ctx.fillStyle = '#181a24';
  ctx.fillRect(0, GAME_H, VIEW_W, CTRL_H);
  ctx.fillStyle = '#2d3242';
  ctx.fillRect(0, GAME_H, VIEW_W, 2);
  ctx.fillStyle = '#0f111a';
  ctx.fillRect(0, GAME_H + 2, VIEW_W, 1);

  const drawRectBtn = (key: InputAction, label: string, accent = '#3a3f54') => {
    const r = CTRL[key];
    const pressed = activeKey === key;
    const dy = pressed ? 1 : 0;
    // 阴影底座
    ctx.fillStyle = '#0a0b12';
    ctx.fillRect(r.x, r.y + 2, r.w, r.h);
    // 键帽
    ctx.fillStyle = pressed ? '#626a8a' : accent;
    ctx.fillRect(r.x, r.y + dy, r.w, r.h);
    // 顶部高光
    ctx.fillStyle = pressed ? '#98a2c4' : 'rgba(255,255,255,0.22)';
    ctx.fillRect(r.x + 1, r.y + dy + 1, r.w - 2, 2);
    ctx.fillStyle = pressed ? '#fff' : '#d6dce8';
    ctx.font = 'bold 10px sans-serif';
    ctx.textBaseline = 'middle';
    const tw = ctx.measureText(label).width;
    ctx.fillText(label, r.x + r.w / 2 - tw / 2, r.y + dy + r.h / 2 + 0.5);
  };

  const drawRoundBtn = (key: InputAction, label: string, fill: string, hi: string) => {
    const r = CTRL[key];
    const pressed = activeKey === key;
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2 + (pressed ? 1 : 0);
    const rad = r.w / 2;
    // 阴影
    ctx.fillStyle = '#090a10';
    ctx.beginPath();
    ctx.arc(cx, r.y + r.h / 2 + 2, rad, 0, Math.PI * 2);
    ctx.fill();
    // 主体
    ctx.fillStyle = pressed ? hi : fill;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
    // 高光弧
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(cx - 2, cy - 3, rad * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textBaseline = 'middle';
    const tw = ctx.measureText(label).width;
    ctx.fillText(label, cx - tw / 2, cy + 1);
  };

  // 十字键中心座
  ctx.fillStyle = '#252938';
  ctx.fillRect(36, 274, 32, 26);

  drawRectBtn('up', '▲');
  drawRectBtn('down', '▼');
  drawRectBtn('left', '◀');
  drawRectBtn('right', '▶');
  drawRectBtn('start', 'START', '#30384c');
  drawRoundBtn('b', 'B', '#325a9c', '#5b8de0');
  drawRoundBtn('a', 'A', '#b8322a', '#e85a4f');

  // 小标签
  ctx.fillStyle = '#5a6378';
  ctx.font = '8px sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText('取消', CTRL.b.x + 9, CTRL.b.y - 11);
  ctx.fillText('确认', CTRL.a.x + 12, CTRL.a.y - 11);
}
