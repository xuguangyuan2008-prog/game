// 高清国风手绘程序化精灵库（离屏高分辨率 Canvas 2D 缓存，零外部素材）
// 分辨率：地砖/角色/NPC/物件 64×64，肖像 128×128，图标 32×32，小怪 192×192，Boss 256×256
// 100% 原创设计，轮廓色 #141028，兼容 Web 与微信小游戏

import type { OffscreenSurface, Platform } from '../platform/platform.ts';
import type { Dir } from '../core/types.ts';
import type { MapTheme } from '../core/world.ts';
import { fillEllipse, roundRectPath, strokeEllipse } from './ui.ts';

const INK = '#141028';

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

function drawGroundShadow(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, alpha = 0.3): void {
  ctx.save();
  ctx.fillStyle = `rgba(10,12,24,${alpha})`;
  fillEllipse(ctx, cx, cy, rx, ry);
  ctx.restore();
}

function drawShadedEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  topCol: string,
  botCol: string,
  lw = 2,
): void {
  const g = ctx.createLinearGradient(0, cy - ry, 0, cy + ry);
  g.addColorStop(0, topCol);
  g.addColorStop(1, botCol);
  ctx.fillStyle = g;
  fillEllipse(ctx, cx, cy, rx, ry);
  if (lw > 0) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
    strokeEllipse(ctx, cx, cy, rx, ry);
  }
}

function drawShadedRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  topCol: string,
  botCol: string,
  lw = 2,
): void {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, topCol);
  g.addColorStop(1, botCol);
  ctx.fillStyle = g;
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fill();
  if (lw > 0) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function drawSparkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color = '#fff'): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + r * 0.2, y - r * 0.2, x + r, y);
  ctx.quadraticCurveTo(x + r * 0.2, y + r * 0.2, x, y + r);
  ctx.quadraticCurveTo(x - r * 0.2, y + r * 0.2, x - r, y);
  ctx.quadraticCurveTo(x - r * 0.2, y - r * 0.2, x, y - r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// ================================================================
// 64×64 地图地砖
// ================================================================

function paintStone(ctx: CanvasRenderingContext2D): void {
  const bg = ctx.createLinearGradient(0, 0, 64, 64);
  bg.addColorStop(0, '#85929c');
  bg.addColorStop(1, '#6f7c86');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 64, 64);

  const blocks = [
    { x: 1, y: 1, w: 30, h: 14, c1: '#c4cfd4', c2: '#9aa8b0' },
    { x: 33, y: 1, w: 30, h: 14, c1: '#bcc7cc', c2: '#92a0a8' },
    { x: 1, y: 17, w: 14, h: 14, c1: '#b8c3c8', c2: '#8e9ca4' },
    { x: 17, y: 17, w: 30, h: 14, c1: '#cbd5d9', c2: '#9eacb4' },
    { x: 49, y: 17, w: 14, h: 14, c1: '#bcc7cc', c2: '#93a1a9' },
    { x: 1, y: 33, w: 28, h: 14, c1: '#c1ccd1', c2: '#96a4ac' },
    { x: 31, y: 33, w: 32, h: 14, c1: '#cad4d8', c2: '#9ba9b1' },
    { x: 1, y: 49, w: 18, h: 14, c1: '#bec9ce', c2: '#92a0a8' },
    { x: 21, y: 49, w: 24, h: 14, c1: '#c6d0d5', c2: '#99a7af' },
    { x: 47, y: 49, w: 16, h: 14, c1: '#b9c4c9', c2: '#8f9da5' },
  ];
  for (const b of blocks) {
    const g = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
    g.addColorStop(0, b.c1);
    g.addColorStop(1, b.c2);
    ctx.fillStyle = g;
    roundRectPath(ctx, b.x, b.y, b.w, b.h, 2);
    ctx.fill();
    // 顶部斜角高光
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.fillRect(b.x + 2, b.y + 1, b.w - 4, 1.5);
    // 底部阴影沿
    ctx.fillStyle = 'rgba(40,52,66,0.28)';
    ctx.fillRect(b.x + 2, b.y + b.h - 2, b.w - 4, 1.5);
  }
  // 轻微苔痕点缀
  ctx.fillStyle = 'rgba(72,130,86,0.22)';
  fillEllipse(ctx, 16, 16, 4, 1.4);
  fillEllipse(ctx, 48, 32, 5, 1.4);
}

function paintSand(ctx: CanvasRenderingContext2D): void {
  // 无缝暖沙底色（避免平铺出现明暗格纹）
  ctx.fillStyle = '#e0c688';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = 'rgba(246,232,188,0.45)';
  fillEllipse(ctx, 20, 18, 16, 8);
  fillEllipse(ctx, 48, 44, 14, 7);
  ctx.fillStyle = 'rgba(196,158,92,0.22)';
  fillEllipse(ctx, 44, 16, 12, 6);
  fillEllipse(ctx, 18, 48, 14, 6);
  // 轻柔风吹沙纹（内部收口不贴边）
  ctx.strokeStyle = 'rgba(176,138,74,0.26)';
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(8, 22); ctx.quadraticCurveTo(22, 19, 36, 22);
  ctx.moveTo(24, 46); ctx.quadraticCurveTo(38, 49, 54, 45);
  ctx.stroke();
  // 暖光沙粒
  ctx.fillStyle = 'rgba(255,249,224,0.52)';
  for (const [px, py, r] of [[11, 18, 1.4], [29, 10, 1.1], [46, 22, 1.5], [18, 48, 1.3], [52, 50, 1.4], [36, 36, 1.1]]) {
    circle(ctx, px, py, r);
    ctx.fill();
  }
}

function paintGrass(ctx: CanvasRenderingContext2D): void {
  // 无缝翠绿草坪底色（避免平铺接缝）
  ctx.fillStyle = '#44a85a';
  ctx.fillRect(0, 0, 64, 64);
  // 柔和斑驳日光草斑
  ctx.fillStyle = 'rgba(124,218,130,0.28)';
  fillEllipse(ctx, 18, 18, 13, 9);
  fillEllipse(ctx, 46, 46, 13, 9);
  ctx.fillStyle = 'rgba(26,96,46,0.18)';
  fillEllipse(ctx, 46, 18, 11, 7);
  fillEllipse(ctx, 18, 46, 11, 7);
  // 柔和草叶丛
  ctx.lineCap = 'round';
  const tufts = [[14, 24], [36, 16], [52, 30], [22, 46], [42, 52]];
  for (const [tx, ty] of tufts) {
    ctx.strokeStyle = '#1f6c32';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.quadraticCurveTo(tx - 2.5, ty - 5.5, tx - 4.5, ty - 8);
    ctx.moveTo(tx, ty);
    ctx.quadraticCurveTo(tx + 2, ty - 6, tx + 3.8, ty - 8.5);
    ctx.stroke();
    ctx.strokeStyle = '#8ef096';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(tx, ty - 1);
    ctx.quadraticCurveTo(tx + 1, ty - 5.5, tx + 2.8, ty - 7.2);
    ctx.stroke();
  }
  // 小野花点缀
  ctx.fillStyle = '#fff5c2';
  circle(ctx, 32, 34, 1.8); ctx.fill();
  ctx.fillStyle = '#f7c845';
  circle(ctx, 32, 34, 0.8); ctx.fill();
}

function paintWater(ctx: CanvasRenderingContext2D, frame: number, deep: boolean): void {
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  if (deep) {
    g.addColorStop(0, '#0d2952');
    g.addColorStop(0.5, '#0a2042');
    g.addColorStop(1, '#071630');
  } else {
    g.addColorStop(0, '#2a85c4');
    g.addColorStop(0.5, '#1e6cac');
    g.addColorStop(1, '#165692');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);

  const phase = (frame % 4) * (Math.PI / 2);
  const shift = ((frame % 4) * 16) % 64;
  for (let row = 0; row < 4; row++) {
    const wy = 8 + row * 16 + Math.sin(phase + row * 1.4) * 1.8;
    const rx = (shift + row * 24) % 64;
    ctx.strokeStyle = deep ? 'rgba(90,210,255,0.28)' : 'rgba(195,246,255,0.52)';
    ctx.lineWidth = deep ? 1.8 : 2.2;
    ctx.lineCap = 'round';
    for (const off of [-64, 0, 64]) {
      const x = rx + off;
      ctx.beginPath();
      ctx.moveTo(x - 14, wy);
      ctx.quadraticCurveTo(x - 5, wy - 3.5, x + 4, wy);
      ctx.quadraticCurveTo(x + 11, wy + 2.5, x + 16, wy - 0.5);
      ctx.stroke();
    }
  }
  // 水光闪烁
  ctx.fillStyle = deep ? 'rgba(140,235,255,0.45)' : 'rgba(255,255,255,0.65)';
  const sx = (14 + frame * 15) % 52 + 6;
  const sy = (18 + frame * 11) % 44 + 10;
  fillEllipse(ctx, sx, sy, 3.5, 1.3);
}

function paintTree(ctx: CanvasRenderingContext2D): void {
  paintGrass(ctx);
  drawGroundShadow(ctx, 32, 54, 22, 8, 0.36);
  // 树干
  drawShadedRoundRect(ctx, 25, 36, 14, 20, 4, '#8a5730', '#4f2c14', 2);
  ctx.strokeStyle = 'rgba(255,214,160,0.25)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(29, 39);
  ctx.lineTo(29, 53);
  ctx.stroke();
  // 三层圆润松翠树冠
  drawShadedEllipse(ctx, 32, 34, 25, 16, '#2e8c45', '#174f28', 2.2);
  drawShadedEllipse(ctx, 20, 29, 14, 11, '#3da854', '#1d6632', 1.8);
  drawShadedEllipse(ctx, 44, 29, 14, 11, '#3ca353', '#1c6330', 1.8);
  drawShadedEllipse(ctx, 32, 20, 19, 13, '#58c76b', '#26803c', 2);
  // 顶光高光叶簇
  ctx.fillStyle = 'rgba(176,250,158,0.48)';
  fillEllipse(ctx, 26, 14, 9, 4.5);
  fillEllipse(ctx, 40, 22, 5, 3);
}

function paintRoof(ctx: CanvasRenderingContext2D): void {
  // 深木墙底
  const wall = ctx.createLinearGradient(0, 34, 0, 64);
  wall.addColorStop(0, '#784824');
  wall.addColorStop(1, '#4c2a12');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 34, 64, 30);

  // 雕花木格窗
  for (const wx of [6, 38]) {
    ctx.fillStyle = '#ffe5a3';
    roundRectPath(ctx, wx, 42, 20, 16, 2);
    ctx.fill();
    ctx.strokeStyle = '#3c2010';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(wx + 10, 42); ctx.lineTo(wx + 10, 58);
    ctx.moveTo(wx, 50); ctx.lineTo(wx + 20, 50);
    ctx.stroke();
  }

  // 琉璃红瓦屋面
  const roof = ctx.createLinearGradient(0, 0, 0, 38);
  roof.addColorStop(0, '#b8241d');
  roof.addColorStop(0.55, '#e03e2f');
  roof.addColorStop(1, '#8c1812');
  ctx.fillStyle = roof;
  ctx.fillRect(0, 2, 64, 34);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 2, 64, 34);

  // 瓦垄立体高光与暗沟
  for (let x = 0; x < 64; x += 8) {
    ctx.fillStyle = 'rgba(70,8,8,0.42)';
    ctx.fillRect(x, 6, 2.5, 29);
    ctx.fillStyle = 'rgba(255,150,110,0.34)';
    ctx.fillRect(x + 3, 6, 2, 28);
    // 瓦当圆头
    ctx.fillStyle = '#f2c14e';
    circle(ctx, x + 4.5, 35, 3.2);
    ctx.fill();
    ctx.strokeStyle = '#6e1610';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // 鎏金屋脊横梁
  const ridge = ctx.createLinearGradient(0, 0, 0, 7);
  ridge.addColorStop(0, '#ffe896');
  ridge.addColorStop(1, '#b88218');
  ctx.fillStyle = ridge;
  ctx.fillRect(0, 0, 64, 7);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, 7); ctx.lineTo(64, 7);
  ctx.stroke();
}

function paintBridge(ctx: CanvasRenderingContext2D, crystal: boolean): void {
  const c1 = crystal ? '#7fdff5' : '#b8804a';
  const c2 = crystal ? '#3fa2c4' : '#7d4d25';
  const rail1 = crystal ? '#d6f8ff' : '#e03c2f';
  const rail2 = crystal ? '#4bb3d4' : '#8f1f18';
  for (let y = 0; y < 64; y += 8) {
    const g = ctx.createLinearGradient(0, y, 0, y + 8);
    g.addColorStop(0, c1);
    g.addColorStop(1, c2);
    ctx.fillStyle = g;
    ctx.fillRect(0, y, 64, 7.5);
    ctx.fillStyle = crystal ? 'rgba(255,255,255,0.45)' : 'rgba(255,220,170,0.28)';
    ctx.fillRect(4, y + 1, 56, 1.5);
    ctx.fillStyle = 'rgba(20,16,32,0.45)';
    ctx.fillRect(0, y + 7, 64, 1);
  }
  // 两侧护栏
  for (const rx of [0, 58]) {
    const rg = ctx.createLinearGradient(rx, 0, rx + 6, 0);
    rg.addColorStop(0, rail1);
    rg.addColorStop(1, rail2);
    ctx.fillStyle = rg;
    ctx.fillRect(rx, 0, 6, 64);
    ctx.fillStyle = '#f5c542';
    ctx.fillRect(rx + 1, 14, 4, 4);
    ctx.fillRect(rx + 1, 46, 4, 4);
  }
}

function paintPalaceFloor(ctx: CanvasRenderingContext2D): void {
  const bg = ctx.createLinearGradient(0, 0, 64, 64);
  bg.addColorStop(0, '#4ea89e');
  bg.addColorStop(0.5, '#3b8c89');
  bg.addColorStop(1, '#2b6d70');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 64, 64);

  // 翡翠四宫玉砖
  for (let ty = 0; ty < 2; ty++) {
    for (let tx = 0; tx < 2; tx++) {
      const x = tx * 32 + 1.5;
      const y = ty * 32 + 1.5;
      const g = ctx.createLinearGradient(x, y, x + 29, y + 29);
      g.addColorStop(0, '#72d1c2');
      g.addColorStop(1, '#328280');
      ctx.fillStyle = g;
      roundRectPath(ctx, x, y, 29, 29, 2);
      ctx.fill();
      // 内嵌菱纹
      ctx.strokeStyle = 'rgba(218,252,246,0.42)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x + 14.5, y + 5);
      ctx.lineTo(x + 24, y + 14.5);
      ctx.lineTo(x + 14.5, y + 24);
      ctx.lineTo(x + 5, y + 14.5);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(x + 3, y + 2, 23, 1.5);
    }
  }
}

function paintPalaceWall(ctx: CanvasRenderingContext2D): void {
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, '#143b6e');
  g.addColorStop(0.5, '#0e2850');
  g.addColorStop(1, '#091833');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);

  // 上层青晶浮雕带
  const band = ctx.createLinearGradient(0, 4, 0, 22);
  band.addColorStop(0, '#62e0f5');
  band.addColorStop(1, '#1e6e94');
  ctx.fillStyle = band;
  ctx.fillRect(0, 4, 64, 18);
  // 珊瑚云纹饰
  ctx.strokeStyle = '#ffd996';
  ctx.lineWidth = 1.8;
  for (let x = 8; x < 64; x += 16) {
    circle(ctx, x, 13, 5);
    ctx.stroke();
    ctx.fillStyle = '#e8789a';
    circle(ctx, x, 13, 2.2);
    ctx.fill();
  }
  // 竖向水晶砌块
  ctx.strokeStyle = 'rgba(110,210,245,0.22)';
  ctx.lineWidth = 1.4;
  for (let x = 0; x < 64; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 22); ctx.lineTo(x, 56);
    ctx.stroke();
  }
  // 底部金边踢脚
  const trim = ctx.createLinearGradient(0, 56, 0, 64);
  trim.addColorStop(0, '#ffe38a');
  trim.addColorStop(1, '#a67414');
  ctx.fillStyle = trim;
  ctx.fillRect(0, 56, 64, 6);
  ctx.fillStyle = INK;
  ctx.fillRect(0, 62, 64, 2);
}

function paintPalacePillar(ctx: CanvasRenderingContext2D): void {
  paintPalaceFloor(ctx);
  drawGroundShadow(ctx, 32, 56, 20, 7, 0.42);
  // 柱身金色圆柱渐变
  const pg = ctx.createLinearGradient(14, 0, 50, 0);
  pg.addColorStop(0, '#8f6310');
  pg.addColorStop(0.28, '#f5c542');
  pg.addColorStop(0.48, '#fff0a8');
  pg.addColorStop(0.75, '#c98e1a');
  pg.addColorStop(1, '#6e4708');
  ctx.fillStyle = pg;
  roundRectPath(ctx, 16, 8, 32, 48, 3);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();

  // 盘柱红龙浮雕纹
  ctx.strokeStyle = '#c42e24';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(18, 48);
  ctx.bezierCurveTo(48, 42, 16, 32, 46, 22);
  ctx.stroke();
  ctx.strokeStyle = '#ff9860';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // 柱顶与底座
  drawShadedRoundRect(ctx, 10, 4, 44, 10, 3, '#ffe794', '#b07b12', 2);
  drawShadedRoundRect(ctx, 10, 50, 44, 10, 3, '#ffe794', '#9c680c', 2);
}

function paintVortex(ctx: CanvasRenderingContext2D, frame: number): void {
  const bg = ctx.createRadialGradient(32, 32, 4, 32, 32, 36);
  bg.addColorStop(0, '#040d24');
  bg.addColorStop(0.45, '#0f3f7a');
  bg.addColorStop(0.85, '#1e6cac');
  bg.addColorStop(1, '#165692');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 64, 64);

  ctx.save();
  ctx.translate(32, 32);
  ctx.rotate((frame % 4) * (Math.PI / 2) * 0.5);
  for (let arm = 0; arm < 4; arm++) {
    ctx.rotate(Math.PI / 2);
    ctx.strokeStyle = arm % 2 === 0 ? '#7fe7ff' : '#e6fbff';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.bezierCurveTo(16, 2, 22, 12, 18, 22);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(110,225,255,0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(10, 4);
    ctx.bezierCurveTo(22, 10, 28, 2, 26, -12);
    ctx.stroke();
  }
  ctx.restore();

  // 深渊漩涡中心微光
  const core = ctx.createRadialGradient(32, 32, 0.5, 32, 32, 9);
  core.addColorStop(0, '#fff');
  core.addColorStop(0.35, '#6fe4ff');
  core.addColorStop(1, 'rgba(6,22,56,0.9)');
  ctx.fillStyle = core;
  circle(ctx, 32, 32, 9);
  ctx.fill();
}

function paintGate(ctx: CanvasRenderingContext2D): void {
  paintStone(ctx);
  // 牌坊朱柱
  drawShadedRoundRect(ctx, 6, 18, 10, 44, 2, '#e84836', '#8a1812', 2);
  drawShadedRoundRect(ctx, 48, 18, 10, 44, 2, '#e84836', '#8a1812', 2);
  // 发光拱道
  const glow = ctx.createRadialGradient(32, 42, 2, 32, 42, 20);
  glow.addColorStop(0, 'rgba(255,244,180,0.75)');
  glow.addColorStop(1, 'rgba(110,225,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(16, 22, 32, 38);
  // 飞檐匾额
  ctx.fillStyle = '#c42e24';
  ctx.beginPath();
  ctx.moveTo(0, 18);
  ctx.quadraticCurveTo(32, 2, 64, 18);
  ctx.lineTo(58, 24);
  ctx.lineTo(6, 24);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();
  drawShadedRoundRect(ctx, 18, 14, 28, 11, 2, '#ffe896', '#b88218', 1.6);
  ctx.fillStyle = '#6e1410';
  ctx.fillRect(23, 18, 18, 3);
}

function paintDoor(ctx: CanvasRenderingContext2D): void {
  paintPalaceFloor(ctx);
  // 鎏金龙宫拱门
  drawShadedRoundRect(ctx, 6, 8, 52, 54, 18, '#f5c542', '#9c680c', 2.2);
  const portal = ctx.createRadialGradient(32, 36, 2, 32, 36, 24);
  portal.addColorStop(0, '#eaffff');
  portal.addColorStop(0.45, '#5adbf5');
  portal.addColorStop(1, '#124f88');
  ctx.fillStyle = portal;
  roundRectPath(ctx, 14, 16, 36, 44, 14);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  drawSparkle(ctx, 32, 34, 8, 'rgba(255,255,255,0.85)');
}

// ================================================================
// 64×64 物件
// ================================================================

function paintChest(ctx: CanvasRenderingContext2D, open: boolean): void {
  drawGroundShadow(ctx, 32, 54, 22, 7, 0.36);
  // 箱体
  drawShadedRoundRect(ctx, 10, 28, 44, 26, 4, '#b56e32', '#6b3812', 2.2);
  // 金包边
  ctx.fillStyle = '#f2c14e';
  ctx.fillRect(10, 34, 44, 4);
  ctx.fillRect(16, 28, 4, 26);
  ctx.fillRect(44, 28, 4, 26);
  if (open) {
    // 打开的箱盖
    drawShadedRoundRect(ctx, 10, 10, 44, 18, 5, '#8c4c1c', '#4f280c', 2.2);
    // 箱内宝光
    const inner = ctx.createLinearGradient(0, 24, 0, 34);
    inner.addColorStop(0, '#fff7c2');
    inner.addColorStop(1, '#e89d22');
    ctx.fillStyle = inner;
    ctx.fillRect(14, 24, 36, 10);
    drawSparkle(ctx, 32, 22, 10, '#fff3b0');
    drawSparkle(ctx, 22, 26, 5, '#7fe7ff');
  } else {
    // 弧形箱盖
    drawShadedRoundRect(ctx, 8, 16, 48, 18, 7, '#cc823b', '#874a1c', 2.2);
    ctx.fillStyle = '#f5c542';
    ctx.fillRect(16, 16, 4, 18);
    ctx.fillRect(44, 16, 4, 18);
    // 金锁扣
    drawShadedRoundRect(ctx, 26, 28, 12, 12, 3, '#fff0a0', '#b88218', 1.8);
    ctx.fillStyle = INK;
    circle(ctx, 32, 33, 2);
    ctx.fill();
    drawSparkle(ctx, 20, 22, 4, 'rgba(255,255,255,0.75)');
  }
}

function paintBoat(ctx: CanvasRenderingContext2D): void {
  drawGroundShadow(ctx, 32, 54, 26, 7, 0.3);
  // 白浪水纹
  ctx.strokeStyle = 'rgba(215,250,255,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(8, 52);
  ctx.quadraticCurveTo(32, 58, 56, 52);
  ctx.stroke();
  // 船身
  const hull = ctx.createLinearGradient(0, 34, 0, 52);
  hull.addColorStop(0, '#a86730');
  hull.addColorStop(1, '#5e3212');
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(6, 36);
  ctx.lineTo(58, 36);
  ctx.quadraticCurveTo(54, 52, 32, 52);
  ctx.quadraticCurveTo(10, 52, 6, 36);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.fillStyle = '#e8c266';
  ctx.fillRect(10, 39, 44, 3);
  // 桅杆与风帆
  ctx.strokeStyle = '#5e3212';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(28, 36); ctx.lineTo(28, 6);
  ctx.stroke();
  const sail = ctx.createLinearGradient(28, 8, 54, 32);
  sail.addColorStop(0, '#fffaf0');
  sail.addColorStop(1, '#e6d6b8');
  ctx.fillStyle = sail;
  ctx.beginPath();
  ctx.moveTo(28, 8);
  ctx.quadraticCurveTo(54, 14, 50, 32);
  ctx.lineTo(28, 32);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  // 红日徽纹
  ctx.fillStyle = '#e03c2f';
  circle(ctx, 39, 20, 4.5);
  ctx.fill();
  // 帆顶小彩旗
  ctx.fillStyle = '#e03c2f';
  ctx.beginPath();
  ctx.moveTo(28, 6); ctx.lineTo(16, 10); ctx.lineTo(28, 13);
  ctx.closePath();
  ctx.fill();
}

// ================================================================
// 64×64 Q版国风主角与 NPC
// ================================================================

function paintChibiBase(
  ctx: CanvasRenderingContext2D,
  opts: {
    dir: Dir;
    step: number;
    robeTop: string;
    robeBot: string;
    accent: string;
    hair: string;
    skin?: string;
    isNezha?: boolean;
    hat?: 'elder' | 'inn' | 'merchant' | 'smith' | 'longnv' | 'villager' | 'aobing' | 'longwang';
  },
): void {
  const { dir, step, robeTop, robeBot, accent, hair, skin = '#f7cfb0', isNezha, hat } = opts;
  const stride = step & 1 ? 3 : -3;
  const bob = step & 1 ? -1.2 : 0;

  drawGroundShadow(ctx, 32, 57, 16, 5.5, 0.34);
  ctx.save();
  ctx.translate(0, bob);
  if (dir === 'right') {
    ctx.translate(64, 0);
    ctx.scale(-1, 1);
  }

  // 混天绫飘带（哪吒身后）
  if (isNezha) {
    ctx.strokeStyle = '#e03428';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(18, 34);
    ctx.quadraticCurveTo(8, 28 + stride, 10, 44);
    ctx.moveTo(46, 34);
    ctx.quadraticCurveTo(56, 28 - stride, 54, 44);
    ctx.stroke();
    ctx.strokeStyle = '#ffb570';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  // 双脚/靴子
  const leftY = dir === 'left' || dir === 'right' ? 50 + stride * 0.45 : 50 + (step & 1 ? -1.5 : 0);
  const rightY = dir === 'left' || dir === 'right' ? 50 - stride * 0.45 : 50 + (step & 1 ? 0 : -1.5);
  drawShadedRoundRect(ctx, 21, leftY, 9, 8, 3.5, isNezha ? '#e03c2f' : '#4a3525', isNezha ? '#991b14' : '#2a1d14', 1.8);
  drawShadedRoundRect(ctx, 34, rightY, 9, 8, 3.5, isNezha ? '#e03c2f' : '#4a3525', isNezha ? '#991b14' : '#2a1d14', 1.8);

  // 身体/袍服
  const bodyG = ctx.createLinearGradient(0, 32, 0, 52);
  bodyG.addColorStop(0, robeTop);
  bodyG.addColorStop(1, robeBot);
  ctx.fillStyle = bodyG;
  ctx.beginPath();
  ctx.moveTo(20, 34);
  ctx.lineTo(44, 34);
  ctx.lineTo(48, 52);
  ctx.lineTo(16, 52);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();

  // 腰带/肚兜饰纹
  ctx.fillStyle = accent;
  ctx.fillRect(20, 40, 24, 5);
  if (isNezha) {
    // 莲花红肚兜与金项圈
    ctx.strokeStyle = '#f5c542';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(32, 33, 9, 0.2, Math.PI - 0.2);
    ctx.stroke();
    drawShadedRoundRect(ctx, 22, 44, 20, 8, 2, '#42b85f', '#1d7536', 1.4);
  }

  // 双手
  drawShadedEllipse(ctx, 18, 41, 4.2, 4.2, skin, '#d89d76', 1.6);
  drawShadedEllipse(ctx, 46, 41, 4.2, 4.2, skin, '#d89d76', 1.6);

  // 特殊手持道具
  if (hat === 'elder') {
    ctx.strokeStyle = '#7d4d24';
    ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(12, 22); ctx.lineTo(12, 56); ctx.stroke();
    circle(ctx, 12, 21, 3.6); ctx.fillStyle = '#f5c542'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.stroke();
  } else if (hat === 'smith') {
    ctx.strokeStyle = '#6e421e';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(49, 28); ctx.lineTo(49, 46); ctx.stroke();
    drawShadedRoundRect(ctx, 43, 21, 13, 9, 2, '#a8b6c4', '#586475', 1.6);
  }

  // 头部
  drawShadedEllipse(ctx, 32, 22, 14.5, 13.5, skin, '#e0ac84', 2.2);

  // 头发
  if (dir === 'up') {
    drawShadedEllipse(ctx, 32, 21, 15.2, 14, hair, '#121024', 2);
  } else {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.arc(32, 19, 15.2, Math.PI * 0.95, Math.PI * 2.05);
    ctx.lineTo(46, 22);
    ctx.quadraticCurveTo(32, 14, 18, 22);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  // 哪吒双髻与红头绳
  if (isNezha) {
    drawShadedEllipse(ctx, 18, 10, 6.2, 6.2, '#242038', '#0d0b1a', 1.8);
    drawShadedEllipse(ctx, 46, 10, 6.2, 6.2, '#242038', '#0d0b1a', 1.8);
    ctx.fillStyle = '#e03c2f';
    ctx.fillRect(19, 14, 6, 3.2);
    ctx.fillRect(39, 14, 6, 3.2);
  }

  // 角色专属头饰/龙角
  if (hat === 'elder') {
    drawShadedEllipse(ctx, 32, 10, 10, 6, '#e8eef5', '#9aa8b8', 1.6);
  } else if (hat === 'inn') {
    drawShadedRoundRect(ctx, 18, 7, 28, 7, 3, '#3c4560', '#1e2436', 1.6);
    ctx.fillStyle = '#f5c542';
    ctx.fillRect(28, 8, 8, 4);
  } else if (hat === 'merchant') {
    drawShadedEllipse(ctx, 32, 9, 12, 5.5, '#2b6cb0', '#163d6b', 1.6);
    ctx.fillStyle = '#f5c542';
    circle(ctx, 32, 9, 2.5); ctx.fill();
  } else if (hat === 'villager') {
    ctx.fillStyle = '#e0b868';
    ctx.beginPath();
    ctx.moveTo(11, 14); ctx.quadraticCurveTo(32, 2, 53, 14); ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.stroke();
  } else if (hat === 'longnv') {
    ctx.fillStyle = '#7fe7ff';
    ctx.beginPath();
    ctx.moveTo(20, 12); ctx.lineTo(14, 4); ctx.lineTo(24, 9);
    ctx.moveTo(44, 12); ctx.lineTo(50, 4); ctx.lineTo(40, 9);
    ctx.fill();
    ctx.fillStyle = '#ff94b8';
    circle(ctx, 32, 11, 2.6); ctx.fill();
  } else if (hat === 'aobing') {
    ctx.fillStyle = '#a8f0ff';
    ctx.beginPath();
    ctx.moveTo(21, 12); ctx.lineTo(14, 1); ctx.lineTo(26, 9);
    ctx.moveTo(43, 12); ctx.lineTo(50, 1); ctx.lineTo(38, 9);
    ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.stroke();
  } else if (hat === 'longwang') {
    ctx.fillStyle = '#ffd85c';
    ctx.beginPath();
    ctx.moveTo(20, 12); ctx.lineTo(11, 1); ctx.lineTo(26, 8);
    ctx.moveTo(44, 12); ctx.lineTo(53, 1); ctx.lineTo(38, 8);
    ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.stroke();
    drawShadedRoundRect(ctx, 21, 6, 22, 8, 3, '#ffe896', '#b88218', 1.6);
  }

  // 五官（背面不画）
  if (dir !== 'up') {
    const eyeShiftX = dir === 'left' ? -4 : 0;
    const drawEye = (ex: number, ey: number) => {
      ctx.fillStyle = '#fff';
      fillEllipse(ctx, ex, ey, 3.2, 3.6);
      ctx.fillStyle = hat === 'longwang' ? '#f5c542' : INK;
      fillEllipse(ctx, ex + eyeShiftX * 0.2, ey + 0.3, 2, 2.6);
      ctx.fillStyle = '#fff';
      circle(ctx, ex - 0.8, ey - 1.2, 1);
      ctx.fill();
    };
    if (dir === 'left') {
      drawEye(24, 24);
    } else {
      drawEye(26, 24);
      drawEye(38, 24);
    }
    // 脸颊红晕
    ctx.fillStyle = 'rgba(235,105,105,0.28)';
    if (dir !== 'left') {
      fillEllipse(ctx, 21, 28, 2.8, 1.5);
      fillEllipse(ctx, 43, 28, 2.8, 1.5);
    }
    // 哪吒眉心莲花印
    if (isNezha) {
      ctx.fillStyle = '#e03428';
      circle(ctx, dir === 'left' ? 22 : 32, 18.5, 1.6);
      ctx.fill();
    }
    // 长老白胡须
    if (hat === 'elder') {
      drawShadedEllipse(ctx, 32, 33, 9, 8, '#f5f8fc', '#bcc8d6', 1.4);
    } else {
      ctx.strokeStyle = '#993d35';
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const mx = dir === 'left' ? 23 : 32;
      ctx.arc(mx, 28.5, 2.6, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// ================================================================
// 128×128 高清人物肖像
// ================================================================

function paintPortrait(ctx: CanvasRenderingContext2D, name: string): void {
  const cfgs: Record<string, {
    bg1: string; bg2: string; hair: string; skin: string;
    robe1: string; robe2: string; accent: string; eye: string;
    buns?: boolean; horns?: string; crown?: boolean; beard?: boolean; mark?: boolean;
  }> = {
    nezha: { bg1: '#522230', bg2: '#1b1128', hair: '#201e34', skin: '#f9d2b4', robe1: '#eb4434', robe2: '#9c1c18', accent: '#f5c542', eye: '#181428', buns: true, mark: true },
    longnv: { bg1: '#184b6b', bg2: '#0b1e36', hair: '#2472b5', skin: '#fae0cb', robe1: '#6be6ff', robe2: '#2382a8', accent: '#ffe794', eye: '#14446e', horns: '#a8f4ff' },
    elder: { bg1: '#234a3a', bg2: '#0e221d', hair: '#edf2f7', skin: '#e8bc99', robe1: '#3fa860', robe2: '#1f6636', accent: '#f5c542', eye: '#262030', beard: true },
    innkeeper: { bg1: '#5e3220', bg2: '#241410', hair: '#2e2420', skin: '#f0c4a0', robe1: '#d94836', robe2: '#8a241a', accent: '#f5e4bc', eye: '#1c1824' },
    merchant: { bg1: '#1b475e', bg2: '#0d202e', hair: '#282c38', skin: '#f0c4a0', robe1: '#3298b8', robe2: '#1b5870', accent: '#f5c542', eye: '#1c1824' },
    blacksmith: { bg1: '#5c2c18', bg2: '#24110b', hair: '#241a18', skin: '#e0ab84', robe1: '#687485', robe2: '#343c47', accent: '#f58838', eye: '#18141c' },
    villager: { bg1: '#3d4a26', bg2: '#192212', hair: '#3b2e22', skin: '#ecc09c', robe1: '#a06e3a', robe2: '#5e3c1b', accent: '#e0b868', eye: '#1c1824' },
    aobing: { bg1: '#183f78', bg2: '#091836', hair: '#5bc4f5', skin: '#f5d8c4', robe1: '#3b82d6', robe2: '#183b78', accent: '#b8f2ff', eye: '#1d6ec4', horns: '#b8f6ff' },
    longwang: { bg1: '#5e3b14', bg2: '#1a122e', hair: '#1d6cb8', skin: '#2a80c4', robe1: '#d93c28', robe2: '#7a1612', accent: '#f5c542', eye: '#ffe366', horns: '#ffd95c', crown: true },
  };
  const c = cfgs[name] ?? cfgs.villager;

  // 背景柔光径向渐变
  const bg = ctx.createRadialGradient(64, 52, 8, 64, 64, 78);
  bg.addColorStop(0, c.bg1);
  bg.addColorStop(1, c.bg2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 128);

  // 微弱装饰光环
  ctx.strokeStyle = 'rgba(255,232,160,0.16)';
  ctx.lineWidth = 2;
  circle(ctx, 64, 58, 48);
  ctx.stroke();

  // 双肩衣领
  const robe = ctx.createLinearGradient(0, 86, 0, 132);
  robe.addColorStop(0, c.robe1);
  robe.addColorStop(1, c.robe2);
  ctx.fillStyle = robe;
  ctx.beginPath();
  ctx.moveTo(14, 130);
  ctx.quadraticCurveTo(22, 88, 64, 88);
  ctx.quadraticCurveTo(106, 88, 114, 130);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // 交领金边
  ctx.strokeStyle = c.accent;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(42, 92); ctx.lineTo(64, 118); ctx.lineTo(86, 92);
  ctx.stroke();

  // 颈部
  drawShadedRoundRect(ctx, 54, 78, 20, 20, 6, c.skin, '#cfa07c', 2.5);

  // 龙角/仙角
  if (c.horns) {
    ctx.fillStyle = c.horns;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(36, 36); ctx.quadraticCurveTo(14, 16, 22, 4); ctx.quadraticCurveTo(32, 18, 46, 28);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(92, 36); ctx.quadraticCurveTo(114, 16, 106, 4); ctx.quadraticCurveTo(96, 18, 82, 28);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  }

  // 龙女垂发鬓角
  if (name === 'longnv') {
    drawShadedEllipse(ctx, 31, 74, 9.5, 22, '#2472b5', '#103b66', 2.6);
    drawShadedEllipse(ctx, 97, 74, 9.5, 22, '#2472b5', '#103b66', 2.6);
    ctx.fillStyle = '#7fe7ff';
    circle(ctx, 31, 86, 3.2); circle(ctx, 97, 86, 3.2);
  }

  // 后发/哪吒双髻
  if (c.buns) {
    drawShadedEllipse(ctx, 30, 26, 16, 16, '#2b2844', '#0e0c1c', 3);
    drawShadedEllipse(ctx, 98, 26, 16, 16, '#2b2844', '#0e0c1c', 3);
    ctx.fillStyle = '#e83e2f';
    ctx.fillRect(34, 34, 12, 8);
    ctx.fillRect(82, 34, 12, 8);
  }
  drawShadedEllipse(ctx, 64, 54, 35, 34, c.hair, '#121024', 3);

  // 脸型
  drawShadedEllipse(ctx, 64, 58, 29, 30, c.skin, name === 'longwang' ? '#164c80' : '#dea680', 3);

  // 前刘海
  ctx.fillStyle = c.hair;
  ctx.beginPath();
  ctx.arc(64, 48, 32, Math.PI * 1.02, Math.PI * 1.98);
  ctx.quadraticCurveTo(78, 36, 64, 48);
  ctx.quadraticCurveTo(50, 36, 33, 50);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  if (c.crown) {
    drawShadedRoundRect(ctx, 36, 14, 56, 18, 5, '#fff0a0', '#b88218', 2.8);
    ctx.fillStyle = '#e03c2f';
    circle(ctx, 64, 23, 5); ctx.fill();
  }

  // 精致双眼（带高光点）
  const drawBigEye = (ex: number, ey: number) => {
    ctx.fillStyle = '#fff';
    fillEllipse(ctx, ex, ey, 8, 9);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    strokeEllipse(ctx, ex, ey, 8, 9);
    ctx.fillStyle = c.eye;
    fillEllipse(ctx, ex, ey + 1, 5.2, 6.2);
    ctx.fillStyle = '#fff';
    circle(ctx, ex - 2.2, ey - 2.5, 2.4); ctx.fill();
    circle(ctx, ex + 2.4, ey + 2.5, 1.1); ctx.fill();
  };
  drawBigEye(51, 58);
  drawBigEye(77, 58);

  // 眉毛
  ctx.strokeStyle = name === 'elder' ? '#dfe6ee' : c.hair;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(42, 46); ctx.quadraticCurveTo(51, name === 'aobing' || name === 'longwang' ? 49 : 43, 59, 46);
  ctx.moveTo(69, 46); ctx.quadraticCurveTo(77, name === 'aobing' || name === 'longwang' ? 49 : 43, 86, 46);
  ctx.stroke();

  if (c.mark) {
    // 眉心朱砂莲印
    ctx.fillStyle = '#e63628';
    circle(ctx, 64, 44, 3.6); ctx.fill();
  }

  if (name === 'longwang') {
    // 龙王金色长须
    ctx.strokeStyle = '#ffd95c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(46, 72); ctx.bezierCurveTo(22, 76, 18, 98, 28, 108);
    ctx.moveTo(82, 72); ctx.bezierCurveTo(106, 76, 110, 98, 100, 108);
    ctx.stroke();
  }

  if (c.beard) {
    drawShadedEllipse(ctx, 64, 86, 20, 22, '#f8fafc', '#b4c2d0', 2.4);
  } else {
    ctx.strokeStyle = '#8f302a';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(64, 72, 6, 0.25, Math.PI - 0.25);
    ctx.stroke();
  }
}

// ================================================================
// 32×32 UI 小图标
// ================================================================

function paintIcon(ctx: CanvasRenderingContext2D, name: string): void {
  if (name === 'weapon') {
    // 火尖枪
    ctx.strokeStyle = '#8c5a32';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(5, 27); ctx.lineTo(22, 10); ctx.stroke();
    ctx.fillStyle = '#ff6d2e';
    ctx.beginPath();
    ctx.moveTo(29, 3); ctx.lineTo(24, 15); ctx.lineTo(17, 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#fff5b8';
    ctx.beginPath(); ctx.moveTo(27, 5); ctx.lineTo(22, 11); ctx.lineTo(20, 9); ctx.closePath(); ctx.fill();
  } else if (name === 'armor') {
    // 红金宝甲
    drawShadedRoundRect(ctx, 6, 5, 20, 22, 5, '#e84836', '#8f1b14', 2);
    ctx.strokeStyle = '#f5c542'; ctx.lineWidth = 2.5;
    ctx.strokeRect(10, 9, 12, 14);
    ctx.fillStyle = '#ffe896';
    circle(ctx, 16, 15, 3); ctx.fill();
  } else if (name === 'shoes') {
    // 风火轮
    ctx.strokeStyle = '#ff8a33'; ctx.lineWidth = 4.5;
    circle(ctx, 16, 16, 10); ctx.stroke();
    ctx.strokeStyle = '#ffe896'; ctx.lineWidth = 2;
    circle(ctx, 16, 16, 10); ctx.stroke();
    ctx.strokeStyle = '#e03c2f'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(16, 6); ctx.lineTo(16, 26); ctx.moveTo(6, 16); ctx.lineTo(26, 16); ctx.stroke();
  } else if (name === 'potion') {
    // 翡翠金创药瓶
    drawShadedRoundRect(ctx, 12, 4, 8, 6, 2, '#d49a6a', '#80522a', 1.6);
    drawShadedEllipse(ctx, 16, 19, 10, 9.5, '#68ed94', '#1d8a46', 2);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    fillEllipse(ctx, 12.5, 16, 2.5, 4);
  } else if (name === 'treasure') {
    // 发光定海珠
    const g = ctx.createRadialGradient(13, 12, 1, 16, 16, 13);
    g.addColorStop(0, '#fff');
    g.addColorStop(0.45, '#6fe4ff');
    g.addColorStop(1, '#125494');
    ctx.fillStyle = g;
    circle(ctx, 16, 16, 12); ctx.fill();
    ctx.strokeStyle = '#d4faff'; ctx.lineWidth = 1.6; ctx.stroke();
    drawSparkle(ctx, 12, 11, 5, '#fff');
  } else {
    // 金元宝/铜钱
    const g = ctx.createRadialGradient(12, 12, 1, 16, 16, 12);
    g.addColorStop(0, '#fff3b0');
    g.addColorStop(0.55, '#f5c542');
    g.addColorStop(1, '#a87010');
    ctx.fillStyle = g;
    circle(ctx, 16, 16, 12); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = '#6b4208';
    ctx.fillRect(12.5, 12.5, 7, 7);
  }
}

// ================================================================
// 192×192 杂兵 & 256×256 Boss 高清战斗立绘
// ================================================================

function paintHaizu(ctx: CanvasRenderingContext2D): void {
  // 钢叉武器
  ctx.strokeStyle = '#6e4c2a'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(148, 28); ctx.lineTo(138, 172); ctx.stroke();
  ctx.strokeStyle = '#d4e2f0'; ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(148, 18); ctx.lineTo(148, 52);
  ctx.moveTo(132, 30); ctx.quadraticCurveTo(132, 52, 148, 50);
  ctx.moveTo(164, 30); ctx.quadraticCurveTo(164, 52, 148, 50);
  ctx.stroke();

  // 双腿
  drawShadedRoundRect(ctx, 62, 134, 24, 42, 10, '#369e54', '#1a5a2f', 4);
  drawShadedRoundRect(ctx, 102, 134, 24, 42, 10, '#369e54', '#1a5a2f', 4);
  // 躯干与青铜胸甲
  drawShadedEllipse(ctx, 94, 114, 42, 36, '#44b868', '#1f6e3a', 4.5);
  drawShadedRoundRect(ctx, 64, 96, 60, 32, 10, '#d9a44a', '#7c5318', 3.5);
  // 臂膀
  drawShadedEllipse(ctx, 46, 112, 14, 24, '#3da85c', '#1c5e32', 4);
  drawShadedEllipse(ctx, 142, 106, 14, 22, '#3da85c', '#1c5e32', 4);
  // 头与背鳍
  ctx.fillStyle = '#2d8247';
  ctx.beginPath(); ctx.moveTo(94, 22); ctx.lineTo(116, 60); ctx.lineTo(72, 60); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.stroke();
  drawShadedEllipse(ctx, 94, 68, 36, 30, '#58d47a', '#21753b', 4.5);
  // 凶目与利齿
  ctx.fillStyle = '#ffcf48';
  fillEllipse(ctx, 79, 66, 9, 7); fillEllipse(ctx, 109, 66, 9, 7);
  ctx.fillStyle = INK;
  circle(ctx, 79, 66, 4); circle(ctx, 109, 66, 4);
  ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(94, 82, 14, 0.2, Math.PI - 0.2); ctx.stroke();
}

function paintXiejiang(ctx: CanvasRenderingContext2D): void {
  // 蟹足
  ctx.strokeStyle = '#9c1c16'; ctx.lineWidth = 10; ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(96 + s * 42, 114 + i * 12);
      ctx.lineTo(96 + s * (70 + i * 5), 130 + i * 14);
      ctx.lineTo(96 + s * (64 + i * 8), 168);
      ctx.stroke();
    }
  }
  // 巨螯
  for (const s of [-1, 1]) {
    const cx = 96 + s * 58;
    drawShadedEllipse(ctx, cx, 78, 28, 34, '#f04e36', '#9e1c14', 4.5);
    ctx.fillStyle = '#141028';
    ctx.beginPath();
    ctx.moveTo(cx - s * 4, 48); ctx.lineTo(cx + s * 10, 74); ctx.lineTo(cx - s * 14, 68);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    fillEllipse(ctx, cx - 8, 66, 6, 12);
  }
  // 穹顶甲壳
  drawShadedEllipse(ctx, 96, 112, 54, 42, '#f2583d', '#961912', 5);
  // 金甲护胸
  drawShadedRoundRect(ctx, 64, 108, 64, 30, 12, '#ffe07d', '#b87a14', 3.5);
  // 高光
  ctx.fillStyle = 'rgba(255,230,210,0.45)';
  fillEllipse(ctx, 76, 86, 18, 9);
  // 眼柄
  ctx.strokeStyle = '#9c1c16'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(78, 76); ctx.lineTo(72, 54); ctx.moveTo(114, 76); ctx.lineTo(120, 54); ctx.stroke();
  for (const ex of [72, 120]) {
    ctx.fillStyle = '#fff5b8'; circle(ctx, ex, 50, 9); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.stroke();
    ctx.fillStyle = INK; circle(ctx, ex, 50, 4); ctx.fill();
  }
}

function paintYecha(ctx: CanvasRenderingContext2D): void {
  // 月牙钢叉
  ctx.strokeStyle = '#5c3c20'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(156, 22); ctx.lineTo(146, 174); ctx.stroke();
  ctx.strokeStyle = '#ffe280'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(156, 28, 16, 0.3, Math.PI - 0.3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(156, 12); ctx.lineTo(156, 46); ctx.stroke();

  // 烈焰红发
  drawShadedEllipse(ctx, 92, 54, 42, 34, '#e63e2e', '#801410', 4.5);
  // 弯角
  ctx.fillStyle = '#f5e6c4'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(64, 46); ctx.quadraticCurveTo(38, 22, 52, 10); ctx.quadraticCurveTo(64, 24, 76, 36); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(120, 46); ctx.quadraticCurveTo(146, 22, 132, 10); ctx.quadraticCurveTo(120, 24, 108, 36); ctx.fill(); ctx.stroke();

  // 身体与金甲裤
  drawShadedRoundRect(ctx, 64, 132, 24, 44, 10, '#2a62a8', '#143260', 4);
  drawShadedRoundRect(ctx, 98, 132, 24, 44, 10, '#2a62a8', '#143260', 4);
  drawShadedEllipse(ctx, 92, 112, 44, 34, '#367cd4', '#163f78', 4.5);
  drawShadedRoundRect(ctx, 60, 122, 64, 16, 6, '#f5c542', '#9c680c', 3.5);
  // 靛蓝面庞
  drawShadedEllipse(ctx, 92, 70, 34, 28, '#468ee0', '#1e4e94', 4.5);
  ctx.fillStyle = '#ffe25c';
  fillEllipse(ctx, 76, 68, 9, 6); fillEllipse(ctx, 108, 68, 9, 6);
  ctx.fillStyle = INK;
  circle(ctx, 76, 68, 3.8); circle(ctx, 108, 68, 3.8);
  // 獠牙
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(74, 84); ctx.lineTo(79, 95); ctx.lineTo(84, 84); ctx.fill();
  ctx.beginPath(); ctx.moveTo(100, 84); ctx.lineTo(105, 95); ctx.lineTo(110, 84); ctx.fill();
}

function paintGuibing(ctx: CanvasRenderingContext2D): void {
  // 重型金边龟甲背盾
  drawShadedEllipse(ctx, 96, 104, 62, 54, '#2f8a4c', '#144424', 5.5);
  ctx.strokeStyle = '#f5c542'; ctx.lineWidth = 5;
  strokeEllipse(ctx, 96, 104, 44, 36);
  ctx.beginPath();
  ctx.moveTo(96, 68); ctx.lineTo(96, 140);
  ctx.moveTo(54, 104); ctx.lineTo(138, 104);
  ctx.stroke();

  // 长枪
  ctx.strokeStyle = '#6e4c2a'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(160, 26); ctx.lineTo(152, 174); ctx.stroke();
  ctx.fillStyle = '#dce8f5';
  ctx.beginPath(); ctx.moveTo(160, 10); ctx.lineTo(170, 40); ctx.lineTo(150, 40); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();

  // 龟足与头盔
  drawShadedRoundRect(ctx, 56, 140, 28, 36, 12, '#4fb868', '#1d6834', 4);
  drawShadedRoundRect(ctx, 108, 140, 28, 36, 12, '#4fb868', '#1d6834', 4);
  drawShadedEllipse(ctx, 96, 68, 30, 28, '#58c973', '#23753b', 4.5);
  drawShadedRoundRect(ctx, 68, 42, 56, 18, 6, '#ffe07d', '#a67210', 3.5);
  ctx.fillStyle = '#fff5c2';
  fillEllipse(ctx, 84, 68, 8, 6); fillEllipse(ctx, 108, 68, 8, 6);
  ctx.fillStyle = INK;
  circle(ctx, 84, 68, 3.6); circle(ctx, 108, 68, 3.6);
}

function paintAobing(ctx: CanvasRenderingContext2D): void {
  // 寒冰气场柔光
  const aura = ctx.createRadialGradient(128, 124, 18, 128, 128, 118);
  aura.addColorStop(0, 'rgba(130,232,255,0.42)');
  aura.addColorStop(0.65, 'rgba(56,142,224,0.16)');
  aura.addColorStop(1, 'rgba(56,142,224,0)');
  ctx.fillStyle = aura;
  circle(ctx, 128, 128, 118);
  ctx.fill();

  // 飘舞寒霜披风
  const cape = ctx.createLinearGradient(0, 96, 0, 232);
  cape.addColorStop(0, '#1e5ba8');
  cape.addColorStop(1, '#0c244f');
  ctx.fillStyle = cape;
  ctx.beginPath();
  ctx.moveTo(76, 102); ctx.quadraticCurveTo(32, 168, 46, 234);
  ctx.lineTo(210, 234); ctx.quadraticCurveTo(224, 168, 180, 102);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 4.5; ctx.stroke();

  // 银蓝画戟武器
  ctx.strokeStyle = '#9fd8f5'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(214, 24); ctx.lineTo(192, 232); ctx.stroke();
  ctx.fillStyle = '#e8faff';
  ctx.beginPath(); ctx.moveTo(216, 12); ctx.lineTo(234, 54); ctx.lineTo(212, 62); ctx.lineTo(196, 46); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#18508c'; ctx.lineWidth = 3.5; ctx.stroke();

  // 双腿银甲
  drawShadedRoundRect(ctx, 84, 174, 34, 60, 12, '#4ea0e0', '#183f78', 4.5);
  drawShadedRoundRect(ctx, 138, 174, 34, 60, 12, '#4ea0e0', '#183f78', 4.5);

  // 龙鳞胸甲与护肩
  drawShadedRoundRect(ctx, 74, 106, 108, 78, 22, '#62c4f5', '#1d56a0', 5);
  drawShadedEllipse(ctx, 70, 114, 24, 18, '#b8f2ff', '#2a78bd', 4.5);
  drawShadedEllipse(ctx, 186, 114, 24, 18, '#b8f2ff', '#2a78bd', 4.5);
  drawShadedRoundRect(ctx, 86, 148, 84, 18, 6, '#ffe694', '#a87412', 3.5);
  // 胸口冰晶
  ctx.fillStyle = '#e8fcff';
  ctx.beginPath(); ctx.moveTo(128, 114); ctx.lineTo(142, 130); ctx.lineTo(128, 144); ctx.lineTo(114, 130); ctx.closePath(); ctx.fill();

  // 冰晶分叉龙角
  ctx.fillStyle = '#baf6ff'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(96, 56); ctx.lineTo(68, 12); ctx.lineTo(94, 30); ctx.lineTo(106, 48);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(160, 56); ctx.lineTo(188, 12); ctx.lineTo(162, 30); ctx.lineTo(150, 48);
  ctx.closePath(); ctx.fill(); ctx.stroke();

  // 俊朗发丝与面部
  drawShadedEllipse(ctx, 128, 68, 46, 44, '#3da0e8', '#143f78', 4.5);
  drawShadedEllipse(ctx, 128, 76, 36, 36, '#f7d6be', '#d69e7a', 4);
  ctx.fillStyle = '#4bb8f5';
  ctx.beginPath();
  ctx.arc(128, 64, 42, Math.PI, Math.PI * 2);
  ctx.lineTo(168, 74); ctx.quadraticCurveTo(128, 52, 88, 74);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.stroke();

  // 锐利蓝眼与英气剑眉
  ctx.strokeStyle = '#1a4c8a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(100, 62); ctx.lineTo(122, 67);
  ctx.moveTo(156, 62); ctx.lineTo(134, 67);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  fillEllipse(ctx, 112, 76, 9, 7); fillEllipse(ctx, 144, 76, 9, 7);
  ctx.fillStyle = '#1868c4';
  fillEllipse(ctx, 112, 76, 5.5, 6); fillEllipse(ctx, 144, 76, 5.5, 6);
  ctx.fillStyle = '#fff';
  circle(ctx, 110, 74, 2.2); circle(ctx, 142, 74, 2.2);
  ctx.strokeStyle = '#8c4236'; ctx.lineWidth = 2.8;
  ctx.beginPath(); ctx.moveTo(120, 96); ctx.quadraticCurveTo(128, 93, 136, 96); ctx.stroke();
}

function paintLongwang(ctx: CanvasRenderingContext2D): void {
  // 帝王金青神光
  const aura = ctx.createRadialGradient(128, 120, 22, 128, 128, 122);
  aura.addColorStop(0, 'rgba(255,222,120,0.42)');
  aura.addColorStop(0.55, 'rgba(72,198,245,0.22)');
  aura.addColorStop(1, 'rgba(40,120,200,0)');
  ctx.fillStyle = aura;
  circle(ctx, 128, 128, 122);
  ctx.fill();

  // 飘浮夜明珠（左右呼应）
  for (const [px, py] of [[32, 108], [224, 108]]) {
    const pg = ctx.createRadialGradient(px - 3, py - 3, 2, px, py, 16);
    pg.addColorStop(0, '#fff');
    pg.addColorStop(0.45, '#7fe7ff');
    pg.addColorStop(1, '#185496');
    ctx.fillStyle = pg;
    circle(ctx, px, py, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2; ctx.stroke();
  }

  // 宽大帝王朱红龙袍
  const robe = ctx.createLinearGradient(0, 104, 0, 240);
  robe.addColorStop(0, '#d93824');
  robe.addColorStop(0.55, '#a81e16');
  robe.addColorStop(1, '#5e0f0c');
  ctx.fillStyle = robe;
  ctx.beginPath();
  ctx.moveTo(60, 112); ctx.lineTo(196, 112);
  ctx.lineTo(222, 238); ctx.lineTo(34, 238);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke();

  // 金鳞护肩
  drawShadedEllipse(ctx, 64, 118, 30, 22, '#ffe88a', '#b87a12', 4.5);
  drawShadedEllipse(ctx, 192, 118, 30, 22, '#ffe88a', '#b87a12', 4.5);

  // 胸前金龙纹甲与玉带
  drawShadedRoundRect(ctx, 84, 112, 88, 110, 16, '#ffd65c', '#a86e10', 4.5);
  for (let row = 0; row < 4; row++) {
    ctx.strokeStyle = '#9c5c0c'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(128, 134 + row * 18, 22, 0.25, Math.PI - 0.25); ctx.stroke();
  }
  drawShadedRoundRect(ctx, 76, 168, 104, 18, 6, '#e03c2f', '#821410', 3.5);
  ctx.fillStyle = '#fff0a0';
  circle(ctx, 128, 177, 10); ctx.fill();

  // 高耸分叉金龙角
  ctx.fillStyle = '#ffe066'; ctx.strokeStyle = INK; ctx.lineWidth = 4.5;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(128 + s * 34, 52);
    ctx.lineTo(128 + s * 76, 12);
    ctx.lineTo(128 + s * 66, 36);
    ctx.lineTo(128 + s * 86, 44);
    ctx.lineTo(128 + s * 56, 56);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  }

  // 苍蓝龙首
  drawShadedEllipse(ctx, 128, 76, 54, 42, '#4ba8e8', '#174880', 5);
  // 金色帝王冠冕
  drawShadedRoundRect(ctx, 88, 28, 80, 26, 8, '#fff0a0', '#b87c12', 4);
  ctx.fillStyle = '#e03c2f';
  circle(ctx, 128, 41, 8); ctx.fill();
  // 耀眼金瞳
  ctx.fillStyle = '#fff080';
  fillEllipse(ctx, 106, 72, 12, 8); fillEllipse(ctx, 150, 72, 12, 8);
  ctx.fillStyle = '#8c1810';
  fillEllipse(ctx, 106, 72, 4, 7.5); fillEllipse(ctx, 150, 72, 4, 7.5);

  // 霸气鼻吻与飘逸金须
  drawShadedRoundRect(ctx, 100, 82, 56, 24, 10, '#62ccf5', '#1d6aa8', 3.5);
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(106, 104); ctx.lineTo(112, 118); ctx.lineTo(118, 104); ctx.fill();
  ctx.beginPath(); ctx.moveTo(138, 104); ctx.lineTo(144, 118); ctx.lineTo(150, 104); ctx.fill();
  ctx.strokeStyle = '#9c680c'; ctx.lineWidth = 9.5; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(96, 94); ctx.bezierCurveTo(38, 96, 28, 152, 54, 182);
  ctx.moveTo(160, 94); ctx.bezierCurveTo(218, 96, 228, 152, 202, 182);
  ctx.stroke();
  ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(96, 94); ctx.bezierCurveTo(38, 96, 28, 152, 54, 182);
  ctx.moveTo(160, 94); ctx.bezierCurveTo(218, 96, 228, 152, 202, 182);
  ctx.stroke();
}

// ================================================================
// SpriteAtlas 公开类（与原有调用 API 完全一致）
// ================================================================

export class SpriteAtlas {
  private cache = new Map<string, OffscreenSurface>();
  private platform: Platform;

  constructor(platform: Platform) {
    this.platform = platform;
  }

  private bake(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): CanvasImageSource {
    const existing = this.cache.get(key);
    if (existing) return existing.canvas;
    const surf = this.platform.createOffscreenCanvas(w, h);
    draw(surf.ctx);
    this.cache.set(key, surf);
    return surf.canvas;
  }

  tile(theme: MapTheme, ch: string, animFrame: number): CanvasImageSource {
    const f = animFrame & 3;
    if (theme === 'town') {
      if (ch === '#') return this.bake('t_tree', 64, 64, paintTree);
      if (ch === '=') return this.bake('t_roof', 64, 64, paintRoof);
      if (ch === '.') return this.bake('t_grass', 64, 64, paintGrass);
      if (ch === ':') return this.bake('t_bridge', 64, 64, (c) => paintBridge(c, false));
      return this.bake('t_stone', 64, 64, paintStone);
    }
    if (theme === 'palace') {
      if (ch === '#') return this.bake('p_wall', 64, 64, paintPalaceWall);
      if (ch === '=') return this.bake('p_pillar', 64, 64, paintPalacePillar);
      if (ch === '~') return this.bake(`p_water${f}`, 64, 64, (c) => paintWater(c, f, true));
      if (ch === ':') return this.bake('t_bridge_p', 64, 64, (c) => paintBridge(c, true));
      return this.bake('p_floor', 64, 64, paintPalaceFloor);
    }
    // coast
    if (ch === '#') return this.bake('t_tree', 64, 64, paintTree);
    if (ch === '~') return this.bake(`t_water${f}`, 64, 64, (c) => paintWater(c, f, false));
    if (ch === ',') return this.bake('t_sand', 64, 64, paintSand);
    if (ch === ':') return this.bake('t_bridge', 64, 64, (c) => paintBridge(c, false));
    return this.bake('t_grass', 64, 64, paintGrass);
  }

  warpTile(style: 'gate' | 'vortex' | 'door' | undefined, animFrame: number): CanvasImageSource {
    const f = animFrame & 3;
    if (style === 'vortex') return this.bake(`vortex${f}`, 64, 64, (c) => paintVortex(c, f));
    if (style === 'door') return this.bake('door', 64, 64, paintDoor);
    return this.bake('gate', 64, 64, paintGate);
  }

  player(dir: Dir, step: number): CanvasImageSource {
    const f = step & 1;
    return this.bake(`p_${dir}_${f}`, 64, 64, (c) => paintChibiBase(c, {
      dir,
      step: f,
      robeTop: '#eb4434',
      robeBot: '#9c1c18',
      accent: '#f5c542',
      hair: '#221f36',
      isNezha: true,
    }));
  }

  npc(name: string): CanvasImageSource {
    return this.bake(`npc_${name}`, 64, 64, (c) => {
      switch (name) {
        case 'elder':
          return paintChibiBase(c, { dir: 'down', step: 0, robeTop: '#42ad63', robeBot: '#1d6935', accent: '#f5c542', hair: '#edf2f7', hat: 'elder' });
        case 'innkeeper':
          return paintChibiBase(c, { dir: 'down', step: 0, robeTop: '#d94836', robeBot: '#8f241a', accent: '#f5e4bc', hair: '#2c221e', hat: 'inn' });
        case 'merchant':
          return paintChibiBase(c, { dir: 'down', step: 0, robeTop: '#3298b8', robeBot: '#1b5a72', accent: '#f5c542', hair: '#262c38', hat: 'merchant' });
        case 'blacksmith':
          return paintChibiBase(c, { dir: 'down', step: 0, robeTop: '#687485', robeBot: '#343c47', accent: '#f58838', hair: '#241a18', hat: 'smith' });
        case 'longnv':
          return paintChibiBase(c, { dir: 'down', step: 0, robeTop: '#6be6ff', robeBot: '#217ea6', accent: '#ffe794', hair: '#2472b5', hat: 'longnv' });
        case 'aobing':
          return paintChibiBase(c, { dir: 'down', step: 0, robeTop: '#3d86db', robeBot: '#163c78', accent: '#b8f2ff', hair: '#5bc4f5', hat: 'aobing' });
        case 'longwang':
          return paintChibiBase(c, { dir: 'down', step: 0, robeTop: '#d93824', robeBot: '#7a1612', accent: '#f5c542', hair: '#1d6cb8', skin: '#3b8ec4', hat: 'longwang' });
        default:
          return paintChibiBase(c, { dir: 'down', step: 0, robeTop: '#a06e3a', robeBot: '#5e3c1b', accent: '#e0b868', hair: '#3b2e22', hat: 'villager' });
      }
    });
  }

  chest(open: boolean): CanvasImageSource {
    return this.bake(open ? 'chest_open' : 'chest_closed', 64, 64, (c) => paintChest(c, open));
  }

  boat(): CanvasImageSource {
    return this.bake('boat', 64, 64, paintBoat);
  }

  portrait(name: string): CanvasImageSource | null {
    const valid = ['nezha', 'longnv', 'elder', 'innkeeper', 'merchant', 'blacksmith', 'villager', 'aobing', 'longwang'];
    if (!valid.includes(name)) return null;
    return this.bake(`port_${name}`, 128, 128, (c) => paintPortrait(c, name));
  }

  icon(name: 'weapon' | 'armor' | 'shoes' | 'potion' | 'treasure' | 'gold'): CanvasImageSource {
    return this.bake(`ico_${name}`, 32, 32, (c) => paintIcon(c, name));
  }

  enemy(defId: string): CanvasImageSource {
    switch (defId) {
      case 'xiejiang': return this.bake('e_xiejiang', 192, 192, paintXiejiang);
      case 'yecha': return this.bake('e_yecha', 192, 192, paintYecha);
      case 'guibing': return this.bake('e_guibing', 192, 192, paintGuibing);
      case 'aobing': return this.bake('e_aobing', 256, 256, paintAobing);
      case 'donghai_longwang': return this.bake('e_longwang', 256, 256, paintLongwang);
      default: return this.bake('e_haizu', 192, 192, paintHaizu);
    }
  }
}
