// 星露谷田园风木框羊皮纸 UI 组件与阳光像素风手绘背景（纯 Canvas 2D，零外部素材，兼容 Web / 微信小游戏）

import type { MapTheme } from '../core/world.ts';
import { CTRL, CTRL_H, GAME_H, VIEW_W, type InputAction } from '../platform/platform.ts';

export const FONT_TITLE = '"Noto Serif CJK SC", "Songti SC", "STSong", "KaiTi", serif';
export const FONT_UI = '"Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif';

/** 星露谷暖色调羊皮纸与雕花木框统一配色表 */
export const SDV = {
  // 羊皮纸与木框
  parchmentTop: '#fbe0a6',
  parchmentBot: '#efc47e',
  parchmentRecess: '#e4b36a',
  woodOutline: '#3b1a0a',
  woodDark: '#6e3410',
  woodMid: '#a85820',
  woodLight: '#df8c3c',
  woodSpec: '#f5b864',
  rivet: '#ffdf7e',
  divider: '#c78f4e',
  // 羊皮纸高对比墨色
  ink: '#3d1c0a',
  inkTitle: '#6b270b',
  inkMuted: '#7a4e2b',
  inkDisabled: '#a88159',
  inkAccent: '#b82a1e',
  inkGreen: '#226b2c',
  inkBlue: '#1c568c',
  inkGold: '#ffe994',
  // 选中高亮与进度条
  selectTop: '#fff0b8',
  selectBot: '#f8ce78',
  selectBorder: '#c97220',
  selectBar: '#d44222',
  barBg: '#4e2712',
  hpGreen: '#4eb83b',
  hpLow: '#d93824',
  mpBlue: '#3388d6',
  trailGold: '#f7b944',
} as const;

/** 兼容微信小游戏的圆角矩形路径（不使用 ctx.roundRect） */
export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

/** 兼容微信小游戏的填充椭圆（不使用 ctx.ellipse） */
export function fillEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(rx, ry);
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.restore();
  ctx.fill();
}

/** 描边椭圆（不使用 ctx.ellipse） */
export function strokeEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(rx, ry);
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.restore();
  ctx.stroke();
}

/** 像素级矩形辅助 */
function pxRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** 雕花双倒角木框 + 暖阳羊皮纸面板（星露谷标志性 UI） */
export function drawPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  accent?: string,
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const r = Math.min(2.5, rw / 5, rh / 5);
  ctx.save();

  // 柔和暖棕落影
  ctx.fillStyle = 'rgba(36,16,6,0.42)';
  roundRectPath(ctx, rx + 1, ry + 1.5, rw, rh, r);
  ctx.fill();

  // 外层深栗木描边
  ctx.fillStyle = SDV.woodOutline;
  roundRectPath(ctx, rx, ry, rw, rh, r);
  ctx.fill();

  // 中层暖橡木边框
  const rimGrad = ctx.createLinearGradient(0, ry + 1, 0, ry + rh - 1);
  rimGrad.addColorStop(0, SDV.woodLight);
  rimGrad.addColorStop(0.5, SDV.woodMid);
  rimGrad.addColorStop(1, SDV.woodDark);
  ctx.fillStyle = rimGrad;
  roundRectPath(ctx, rx + 0.8, ry + 0.8, rw - 1.6, rh - 1.6, Math.max(1, r - 0.6));
  ctx.fill();

  // 顶部与左侧高光倒角
  if (rw > 6 && rh > 6) {
    ctx.fillStyle = SDV.woodSpec;
    ctx.fillRect(rx + 2, ry + 1, rw - 4, 0.9);
    ctx.fillRect(rx + 1, ry + 2, 0.9, rh - 4);
    ctx.fillStyle = SDV.woodDark;
    ctx.fillRect(rx + 2, ry + rh - 1.9, rw - 4, 0.9);
    ctx.fillRect(rx + rw - 1.9, ry + 2, 0.9, rh - 4);
  }

  // 内嵌羊皮纸区域
  const inset = rw > 12 && rh > 12 ? 3 : 2;
  const ix = rx + inset;
  const iy = ry + inset;
  const iw = Math.max(2, rw - inset * 2);
  const ih = Math.max(2, rh - inset * 2);

  // 内框凹缝
  ctx.fillStyle = '#4f230b';
  ctx.fillRect(ix - 0.8, iy - 0.8, iw + 1.6, ih + 1.6);

  // 羊皮纸暖阳渐变底
  const pGrad = ctx.createLinearGradient(0, iy, 0, iy + ih);
  pGrad.addColorStop(0, SDV.parchmentTop);
  pGrad.addColorStop(1, SDV.parchmentBot);
  ctx.fillStyle = pGrad;
  ctx.fillRect(ix, iy, iw, ih);

  // 羊皮纸顶部/左侧柔和内阴影
  ctx.fillStyle = 'rgba(110,52,16,0.18)';
  ctx.fillRect(ix, iy, iw, Math.min(2, ih * 0.25));
  ctx.fillRect(ix, iy, Math.min(1.5, iw * 0.15), ih);
  // 底部/右侧微亮纸边
  ctx.fillStyle = 'rgba(255,248,224,0.38)';
  ctx.fillRect(ix, iy + ih - 1, iw, 1);

  // 确定性羊皮纸纤维颗粒点缀（极淡）
  if (iw > 24 && ih > 18) {
    ctx.fillStyle = 'rgba(148,96,42,0.11)';
    const stepX = 19;
    const stepY = 13;
    for (let gy = iy + 5; gy < iy + ih - 4; gy += stepY) {
      const off = ((gy * 7) % 11);
      for (let gx = ix + 6 + off; gx < ix + iw - 5; gx += stepX) {
        ctx.fillRect(gx, gy, 1.5, 1);
      }
    }
  }

  // 四角黄铜铆钉（若有特殊主题 accent，则微微染色提示）
  if (rw > 18 && rh > 16) {
    const isSpecial = accent && accent !== '#e8c870' && accent !== '#f5c542' && accent !== '#8899bb' && accent !== '#4a5f88';
    const rivetCol = isSpecial ? accent : SDV.rivet;
    const corners = [
      [rx + 1.5, ry + 1.5],
      [rx + rw - 3, ry + 1.5],
      [rx + 1.5, ry + rh - 3],
      [rx + rw - 3, ry + rh - 3],
    ];
    for (const [cx, cy] of corners) {
      ctx.fillStyle = '#4f230b';
      ctx.fillRect(cx - 0.3, cy - 0.3, 2, 2);
      ctx.fillStyle = rivetCol;
      ctx.fillRect(cx, cy, 1.4, 1.4);
    }
    if (isSpecial) {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 0.7;
      ctx.strokeRect(ix + 0.5, iy + 0.5, iw - 1, ih - 1);
    }
  }

  ctx.restore();
}

/** 雕花深橡木招牌匾额（标题匾 / 对话名牌 / 区域横幅 / 店铺招牌） */
export function drawWoodPlaque(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(w);
  const rh = Math.round(h);
  const r = Math.min(2.5, rw / 5, rh / 5);
  ctx.save();

  // 柔和落影
  ctx.fillStyle = 'rgba(28,12,4,0.48)';
  roundRectPath(ctx, rx + 1, ry + 1.5, rw, rh, r);
  ctx.fill();

  // 深栗木外框
  ctx.fillStyle = SDV.woodOutline;
  roundRectPath(ctx, rx, ry, rw, rh, r);
  ctx.fill();

  // 深橡木面板渐变
  const wg = ctx.createLinearGradient(0, ry + 1, 0, ry + rh - 1);
  wg.addColorStop(0, '#9e5624');
  wg.addColorStop(0.42, '#7d3e18');
  wg.addColorStop(1, '#54260e');
  ctx.fillStyle = wg;
  roundRectPath(ctx, rx + 1, ry + 1, rw - 2, rh - 2, Math.max(1, r - 0.8));
  ctx.fill();

  // 横向木纹肌理
  for (let gy = ry + 4; gy < ry + rh - 3; gy += 4) {
    ctx.fillStyle = gy % 8 === 0 ? 'rgba(50,20,8,0.28)' : 'rgba(240,175,98,0.12)';
    ctx.fillRect(rx + 3, gy, rw - 6, 1);
  }

  // 顶部亮倒角与底部暗边
  ctx.fillStyle = '#e09142';
  ctx.fillRect(rx + 2, ry + 1.2, rw - 4, 1);
  ctx.fillStyle = '#3b1a0a';
  ctx.fillRect(rx + 2, ry + rh - 2, rw - 4, 0.9);

  // 内描金木线
  if (rw > 14 && rh > 12) {
    ctx.strokeStyle = 'rgba(245,196,108,0.55)';
    ctx.lineWidth = 0.7;
    roundRectPath(ctx, rx + 2.5, ry + 2.5, rw - 5, rh - 5, Math.max(1, r - 1));
    ctx.stroke();

    // 四角铜钉
    ctx.fillStyle = SDV.rivet;
    ctx.fillRect(rx + 3.5, ry + 3.5, 1.5, 1.5);
    ctx.fillRect(rx + rw - 5, ry + 3.5, 1.5, 1.5);
    ctx.fillRect(rx + 3.5, ry + rh - 5, 1.5, 1.5);
    ctx.fillRect(rx + rw - 5, ry + rh - 5, 1.5, 1.5);
  }

  ctx.restore();
}

/** 凹槽木框高光进度条（可选扣血暖金拖尾缓冲条） */
export function drawBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  fg: string,
  bg = SDV.barBg,
  trailRatio?: number,
  trailColor = SDV.trailGold,
): void {
  const r = Math.max(0, Math.min(1, ratio));
  const rad = Math.min(1.8, h / 2.2);
  ctx.save();

  // 深木凹槽底
  ctx.fillStyle = bg;
  roundRectPath(ctx, x, y, w, h, rad);
  ctx.fill();

  // 扣血暖金拖尾缓冲条
  if (trailRatio !== undefined && trailRatio > r) {
    const tr = Math.max(r, Math.min(1, trailRatio));
    const tw = Math.max(0, w * tr - 1);
    if (tw > 0.5) {
      ctx.fillStyle = trailColor;
      ctx.fillRect(x + 0.5, y + 0.5, tw, Math.max(1, h - 1));
    }
  }

  // 主体进度条 + 顶部像素高光
  const fw = Math.max(0, w * r - 1);
  if (fw > 0.5) {
    ctx.fillStyle = fg;
    ctx.fillRect(x + 0.5, y + 0.5, fw, Math.max(1, h - 1));
    ctx.fillStyle = 'rgba(255,255,225,0.42)';
    ctx.fillRect(x + 0.5, y + 0.5, fw, Math.max(0.8, h * 0.28));
    ctx.fillStyle = 'rgba(28,12,4,0.22)';
    ctx.fillRect(x + 0.5, y + h - 1.3, fw, 0.8);
  }

  // 深栗木精细外描边
  ctx.strokeStyle = SDV.woodOutline;
  ctx.lineWidth = 0.7;
  roundRectPath(ctx, x, y, w, h, rad);
  ctx.stroke();

  ctx.restore();
}

/** 地图切换顶部雕花木牌 + 翠绿藤叶横幅（进图 2.0s 淡入淡出） */
export function drawAreaBanner(ctx: CanvasRenderingContext2D, title: string, alpha: number): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.font = `bold 11.5px ${FONT_TITLE}`;
  const tw = ctx.measureText(title).width;
  const w = Math.max(118, tw + 48);
  const h = 23;
  const x = (VIEW_W - w) / 2;
  const y = 26;

  drawWoodPlaque(ctx, x, y, w, h);

  // 左右翠绿小像素叶片点缀
  const drawLeafCluster = (lx: number, ly: number, flip: number) => {
    pxRect(ctx, lx - 1 * flip, ly, 4, 2, '#5cb83b');
    pxRect(ctx, lx + 2 * flip, ly - 2, 3, 2, '#8cd64f');
    pxRect(ctx, lx + 1 * flip, ly + 2, 2, 2, '#2e7d2a');
    pxRect(ctx, lx + 4 * flip, ly, 2, 2, '#f5d442'); // 小野花芯
  };
  drawLeafCluster(x + 9, y + h / 2 - 1, 1);
  drawLeafCluster(x + w - 12, y + h / 2 - 1, -1);

  ctx.textBaseline = 'middle';
  ctx.fillStyle = SDV.woodOutline;
  ctx.fillText(title, (VIEW_W - tw) / 2 + 0.8, y + h / 2 + 1.1);
  ctx.fillStyle = '#fff0b5';
  ctx.fillText(title, (VIEW_W - tw) / 2, y + h / 2 + 0.2);
  ctx.restore();
}

/** 战斗选目标时的暖阳金栗四角瞄准角标 */
export function drawReticle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  tick: number,
): void {
  const pulse = Math.sin(tick * 8) * 1.4;
  const rx = x - 3 - pulse;
  const ry = y - 3 - pulse;
  const rw = w + 6 + pulse * 2;
  const rh = h + 6 + pulse * 2;
  const len = 8;

  const strokeCorners = () => {
    ctx.beginPath();
    ctx.moveTo(rx, ry + len); ctx.lineTo(rx, ry); ctx.lineTo(rx + len, ry);
    ctx.moveTo(rx + rw - len, ry); ctx.lineTo(rx + rw, ry); ctx.lineTo(rx + rw, ry + len);
    ctx.moveTo(rx, ry + rh - len); ctx.lineTo(rx, ry + rh); ctx.lineTo(rx + len, ry + rh);
    ctx.moveTo(rx + rw - len, ry + rh); ctx.lineTo(rx + rw, ry + rh); ctx.lineTo(rx + rw, ry + rh - len);
    ctx.stroke();
  };

  ctx.save();
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';
  ctx.strokeStyle = 'rgba(255,224,110,0.45)';
  ctx.lineWidth = 4;
  strokeCorners();
  ctx.strokeStyle = SDV.woodOutline;
  ctx.lineWidth = 2.6;
  strokeCorners();
  ctx.strokeStyle = '#ffe478';
  ctx.lineWidth = 1.3;
  strokeCorners();
  ctx.restore();
}

/** 统一滚动列表的栗棕 ▲/▼ 提示与 当前/总数 */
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
  ctx.save();
  const cx = x + 3;
  if (canUp) {
    ctx.fillStyle = '#9c3f18';
    ctx.beginPath();
    ctx.moveTo(cx, topY);
    ctx.lineTo(cx + 3.5, topY + 5);
    ctx.lineTo(cx - 3.5, topY + 5);
    ctx.closePath();
    ctx.fill();
  }
  if (canDown) {
    ctx.fillStyle = '#9c3f18';
    ctx.beginPath();
    ctx.moveTo(cx, botY + 5);
    ctx.lineTo(cx + 3.5, botY);
    ctx.lineTo(cx - 3.5, botY);
    ctx.closePath();
    ctx.fill();
  }
  ctx.font = `bold 7.5px ${FONT_UI}`;
  ctx.textBaseline = 'middle';
  const label = `${idx + 1}/${total}`;
  const lw = ctx.measureText(label).width;
  ctx.fillStyle = SDV.inkMuted;
  ctx.fillText(label, cx + 4 - lw, (topY + botY + 5) / 2);
  ctx.restore();
}

/** 像素阶梯积云 */
function drawPixelCloud(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, tint = '#fffdf0', shade = '#d8eef7'): void {
  const s = Math.max(1, Math.round(scale * 2));
  const cx = Math.round(x / 2) * 2;
  const cy = Math.round(y / 2) * 2;
  pxRect(ctx, cx - 7 * s, cy, 14 * s, 2 * s, shade);
  pxRect(ctx, cx - 6 * s, cy - 1 * s, 12 * s, 2 * s, tint);
  pxRect(ctx, cx - 4 * s, cy - 3 * s, 8 * s, 2 * s, tint);
  pxRect(ctx, cx - 2 * s, cy - 4 * s, 4 * s, 1 * s, '#ffffff');
  pxRect(ctx, cx + 2 * s, cy - 2 * s, 3 * s, 1 * s, '#ffffff');
  pxRect(ctx, cx - 5 * s, cy - 2 * s, 2 * s, 1 * s, '#ffffff');
}

/** 像素阶梯山脊 + 远景小树轮廓 */
function drawPixelRidge(
  ctx: CanvasRenderingContext2D,
  baseY: number,
  amp: number,
  color: string,
  hiColor: string,
  offset: number,
  step = 4,
): void {
  for (let x = 0; x < VIEW_W; x += step) {
    const raw = Math.sin((x + offset) * 0.04) * amp + Math.cos((x + offset) * 0.095) * amp * 0.45;
    const h = Math.max(2, Math.round((amp + raw) / 2) * 2);
    pxRect(ctx, x, baseY - h, step, h, color);
    pxRect(ctx, x, baseY - h, step, 2, hiColor);
  }
}

/** 三套星露谷阳光像素风动态战斗背景 */
export function drawBattleBg(ctx: CanvasRenderingContext2D, theme: MapTheme, tick: number): void {
  ctx.save();
  if (theme === 'palace') {
    // 翡翠珊瑚水晶龙宫背景
    const bands = ['#0a364c', '#0e4860', '#125c74', '#18708a', '#21869e', '#2d9cb0'];
    bands.forEach((c, i) => pxRect(ctx, 0, i * 14, VIEW_W, 14, c));

    // 柔和斜向海面透光光柱
    for (let i = 0; i < 4; i++) {
      const sway = Math.round(Math.sin(tick * 0.7 + i * 1.4) * 5);
      const rx = 26 + i * 58 + sway;
      ctx.fillStyle = 'rgba(170,250,250,0.13)';
      ctx.beginPath();
      ctx.moveTo(rx - 6, 0);
      ctx.lineTo(rx + 18, 0);
      ctx.lineTo(rx + 42, 92);
      ctx.lineTo(rx + 8, 92);
      ctx.closePath();
      ctx.fill();
    }

    // 雕金像素龙柱
    for (let i = 0; i < 5; i++) {
      const px = 10 + i * 56;
      pxRect(ctx, px, 2, 12, 84, '#b87e22');
      pxRect(ctx, px + 2, 2, 4, 84, '#f0c45c');
      pxRect(ctx, px + 9, 2, 3, 84, '#7d4c14');
      pxRect(ctx, px - 2, 2, 16, 4, '#f5d278');
      pxRect(ctx, px - 2, 80, 16, 5, '#f5d278');
      pxRect(ctx, px + 1, 82, 10, 2, '#9e6216');
    }

    // 珊瑚粉与金黄海扇点缀
    const drawCoral = (cx: number, cy: number, main: string, hi: string) => {
      pxRect(ctx, cx, cy, 2, 10, main);
      pxRect(ctx, cx - 4, cy + 2, 4, 2, main);
      pxRect(ctx, cx - 4, cy - 2, 2, 4, hi);
      pxRect(ctx, cx + 2, cy + 1, 4, 2, main);
      pxRect(ctx, cx + 4, cy - 3, 2, 4, hi);
    };
    drawCoral(38, 76, '#e05d7c', '#ff9db2');
    drawCoral(92, 78, '#eb8a3b', '#ffd07a');
    drawCoral(194, 75, '#e05d7c', '#ff9db2');
    drawCoral(236, 78, '#58c996', '#a8f0c8');

    // 翡翠玉砖像素地面
    pxRect(ctx, 0, 84, VIEW_W, 34, '#2a8f8a');
    for (let row = 0; row < 4; row++) {
      const fy = 84 + row * 8;
      const col = row % 2 === 0 ? '#38a89f' : '#2f968e';
      pxRect(ctx, 0, fy, VIEW_W, 8, col);
      pxRect(ctx, 0, fy, VIEW_W, 1, '#7de0d4');
      for (let tx = (row % 2) * 16; tx < VIEW_W; tx += 32) {
        pxRect(ctx, tx, fy, 1, 8, '#1e6e6e');
      }
    }
    // 水光焦散亮点
    for (let i = 0; i < 10; i++) {
      const cx = (i * 29 + Math.round(Math.sin(tick * 2 + i) * 6) + VIEW_W) % VIEW_W;
      const cy = 88 + (i % 3) * 8;
      pxRect(ctx, cx, cy, 8, 1.5, 'rgba(210,255,250,0.45)');
    }

    // 清晰像素气泡
    for (let i = 0; i < 9; i++) {
      const bx = Math.round((i * 29 + Math.sin(tick * 1.4 + i * 1.7) * 5 + VIEW_W) % VIEW_W);
      const by = Math.round(104 - ((tick * (10 + (i % 4) * 3) + i * 21) % 98));
      const sz = i % 3 === 0 ? 4 : 3;
      pxRect(ctx, bx, by, sz, sz, 'rgba(215,252,255,0.42)');
      pxRect(ctx, bx, by, 1.5, 1.5, '#ffffff');
    }
    ctx.restore();
    return;
  }

  if (theme === 'town') {
    // 金色黄昏陈塘古镇（星露谷暖阳傍晚）
    const skyBands = ['#d96e52', '#ea8f57', '#f5b56c', '#fae096', '#fff2be'];
    skyBands.forEach((c, i) => pxRect(ctx, 0, i * 14, VIEW_W, 14, c));

    // 温暖落日与像素光环
    pxRect(ctx, 188, 34, 32, 32, 'rgba(255,244,186,0.35)');
    pxRect(ctx, 194, 40, 20, 20, '#ffe896');
    pxRect(ctx, 196, 42, 16, 16, '#fff8d4');

    // 暖霞像素云
    drawPixelCloud(ctx, ((tick * 3.5) % (VIEW_W + 60)) - 30, 20, 1.0, '#fff2d1', '#f2b885');
    drawPixelCloud(ctx, ((tick * 2.2 + 120) % (VIEW_W + 70)) - 35, 34, 0.85, '#ffefd0', '#eba97a');

    // 远景青翠丘陵
    drawPixelRidge(ctx, 74, 8, '#629c52', '#82bd66', 24, 6);
    drawPixelRidge(ctx, 78, 5, '#467a3e', '#5d994e', 88, 4);

    // 暖陶瓦木屋剪影与蜂蜜暖灯窗
    const cottages = [
      { x: 14, w: 46, h: 20 },
      { x: 76, w: 58, h: 24 },
      { x: 174, w: 52, h: 22 },
    ];
    for (const c of cottages) {
      // 米白泥墙 + 深橡木柱
      pxRect(ctx, c.x + 4, 80 - c.h, c.w - 8, c.h, '#edd09e');
      pxRect(ctx, c.x + 4, 80 - c.h, 3, c.h, '#78401c');
      pxRect(ctx, c.x + c.w - 7, 80 - c.h, 3, c.h, '#78401c');
      // 暖红陶瓦阶梯屋顶
      pxRect(ctx, c.x, 80 - c.h - 2, c.w, 6, '#c44b2c');
      pxRect(ctx, c.x + 4, 80 - c.h - 6, c.w - 8, 5, '#d9633e');
      pxRect(ctx, c.x + 10, 80 - c.h - 9, c.w - 20, 4, '#a63a22');
      // 温暖蜂蜜色格窗
      const glow = Math.sin(tick * 2.2 + c.x) > -0.3 ? '#ffe88a' : '#f5c452';
      pxRect(ctx, c.x + 12, 80 - Math.floor(c.h * 0.62), 8, 7, '#5c2c12');
      pxRect(ctx, c.x + 13, 80 - Math.floor(c.h * 0.62) + 1, 6, 5, glow);
      if (c.w > 50) {
        pxRect(ctx, c.x + c.w - 20, 80 - Math.floor(c.h * 0.62), 8, 7, '#5c2c12');
        pxRect(ctx, c.x + c.w - 19, 80 - Math.floor(c.h * 0.62) + 1, 6, 5, glow);
      }
    }

    // 暖色砂岩镇中石板广场
    pxRect(ctx, 0, 78, VIEW_W, 40, '#cfa97a');
    for (let row = 0; row < 5; row++) {
      const fy = 78 + row * 8;
      pxRect(ctx, 0, fy, VIEW_W, 1, '#9c734b');
      pxRect(ctx, 0, fy + 1, VIEW_W, 1, '#e6c89c');
      for (let tx = (row % 2) * 14; tx < VIEW_W; tx += 28) {
        pxRect(ctx, tx, fy, 1, 8, '#a67b52');
      }
    }
    // 两侧翠绿草簇点缀
    for (const gx of [8, 22, 226, 240]) {
      pxRect(ctx, gx, 80, 6, 3, '#5ba63b');
      pxRect(ctx, gx + 2, 78, 3, 2, '#8cd64f');
    }

    // 飘动暖金萤火微粒
    for (let i = 0; i < 6; i++) {
      const fx = Math.round((i * 42 + Math.sin(tick * 1.4 + i) * 10 + VIEW_W) % VIEW_W);
      const fy = Math.round(52 + Math.cos(tick * 1.8 + i * 2) * 12);
      pxRect(ctx, fx, fy, 2, 2, '#fff4b0');
    }
    ctx.restore();
    return;
  }

  // 默认 coast：星露谷晴空碧海沙滩
  const skyBands = ['#3886d6', '#56a4e4', '#7cc0ee', '#a9dcf6', '#d8f1fa'];
  skyBands.forEach((c, i) => pxRect(ctx, 0, i * 13, VIEW_W, 13, c));

  // 蓬松像素积云
  drawPixelCloud(ctx, ((tick * 4.5) % (VIEW_W + 64)) - 32, 16, 1.1);
  drawPixelCloud(ctx, ((tick * 2.8 + 135) % (VIEW_W + 72)) - 36, 29, 1.25);
  drawPixelCloud(ctx, ((tick * 1.9 + 62) % (VIEW_W + 60)) - 30, 42, 0.8);

  // 层叠海岬翠绿山脊
  drawPixelRidge(ctx, 64, 9, '#5e9e7e', '#86c4a0', 12, 6);
  drawPixelRidge(ctx, 64, 6.5, '#3b7d4e', '#62ad60', 96, 4);

  // 碧蓝阳光大海
  pxRect(ctx, 0, 62, VIEW_W, 10, '#1e78bd');
  pxRect(ctx, 0, 72, VIEW_W, 12, '#2489c8');
  pxRect(ctx, 0, 84, VIEW_W, 12, '#3ba4cf');

  // 动画白浪像素闪烁
  for (let row = 0; row < 4; row++) {
    const wy = 66 + row * 7;
    const shift = Math.round((tick * (8 + row * 2)) % 36);
    for (let x = -36; x < VIEW_W + 36; x += 36) {
      const lx = x + (row % 2 === 0 ? shift : -shift);
      pxRect(ctx, lx, wy, 10, 1.5, 'rgba(235,252,255,0.75)');
      pxRect(ctx, lx + 2, wy - 1.5, 6, 1.5, 'rgba(255,255,255,0.55)');
    }
  }

  // 温暖金色沙滩 + 白沫浪花边
  pxRect(ctx, 0, 94, VIEW_W, 24, '#e8c47a');
  pxRect(ctx, 0, 104, VIEW_W, 14, '#d9ab5b');
  for (let x = 0; x < VIEW_W; x += 8) {
    const wave = Math.round(Math.sin(x * 0.08 + tick * 1.4) * 1.5);
    pxRect(ctx, x, 93 + wave, 8, 2.5, '#fffdf0');
    pxRect(ctx, x, 95.5 + wave, 8, 2, '#c89b52');
  }
  // 小贝壳与海边绿草点缀
  pxRect(ctx, 32, 102, 4, 3, '#f7b2be');
  pxRect(ctx, 33, 101, 2, 2, '#fff0f2');
  pxRect(ctx, 212, 105, 4, 3, '#fff0c8');
  pxRect(ctx, 18, 108, 4, 3, '#5da838');
  pxRect(ctx, 232, 100, 4, 3, '#5da838');
  ctx.restore();
}

/** 全屏星露谷阳光海天像素绘卷背景（标题 / 结局画面使用，铺满 256×240） */
export function drawFullOceanBg(ctx: CanvasRenderingContext2D, tick: number): void {
  ctx.save();
  // 晴朗晨曦蓝天 → 奶油暖金地平线
  const skyBands = ['#3278cc', '#4b96de', '#72b8eb', '#a3d8f2', '#d7eff5', '#fce9bc'];
  skyBands.forEach((c, i) => pxRect(ctx, 0, i * 19, VIEW_W, 19, c));

  // 温暖金色像素太阳与光晕
  const sx = 208;
  const sy = 56;
  pxRect(ctx, sx - 24, sy - 24, 48, 48, 'rgba(255,244,190,0.22)');
  pxRect(ctx, sx - 16, sy - 16, 32, 32, 'rgba(255,238,164,0.42)');
  pxRect(ctx, sx - 11, sy - 11, 22, 22, '#ffe582');
  pxRect(ctx, sx - 8, sy - 13, 16, 26, '#ffe582');
  pxRect(ctx, sx - 13, sy - 8, 26, 16, '#ffe582');
  pxRect(ctx, sx - 8, sy - 8, 16, 16, '#fff8d4');

  // 蓬松飘动像素积云
  drawPixelCloud(ctx, ((tick * 4.2) % (VIEW_W + 64)) - 32, 24, 1.15);
  drawPixelCloud(ctx, ((tick * 2.5 + 118) % (VIEW_W + 76)) - 38, 46, 1.3);
  drawPixelCloud(ctx, ((tick * 1.8 + 42) % (VIEW_W + 60)) - 30, 72, 0.85);

  // 小海鸥像素点缀
  for (let i = 0; i < 3; i++) {
    const bx = Math.round(((tick * 12 + i * 74) % (VIEW_W + 40)) - 20);
    const by = 40 + i * 14 + Math.round(Math.sin(tick * 3.5 + i * 2) * 2);
    const flap = Math.sin(tick * 6 + i) > 0 ? -1 : 1;
    pxRect(ctx, bx, by, 2, 1.5, '#3d2a1c');
    pxRect(ctx, bx - 2, by + flap, 2, 1.5, '#3d2a1c');
    pxRect(ctx, bx + 2, by + flap, 2, 1.5, '#3d2a1c');
  }

  // 层叠青翠远山与海岬森林
  drawPixelRidge(ctx, 114, 13, '#5da08c', '#88c4a6', 18, 6);
  drawPixelRidge(ctx, 114, 9, '#3d824d', '#6cb854', 108, 4);

  // 海岸小树尖与远方红瓦农舍点缀
  for (const tx of [12, 24, 44, 66, 98, 134, 162, 188, 232]) {
    pxRect(ctx, tx, 106, 6, 8, '#2f6e34');
    pxRect(ctx, tx + 1, 103, 4, 4, '#56a842');
  }
  // 远景 ChenTang 红瓦小屋
  pxRect(ctx, 32, 106, 12, 8, '#f0d8a8');
  pxRect(ctx, 30, 102, 16, 4, '#c94c2c');
  pxRect(ctx, 33, 100, 10, 3, '#e36a42');

  // 碧蓝闪耀东海
  const seaBands = ['#2482c4', '#1f72b5', '#1a61a0', '#16528c', '#124275', '#0f3662'];
  seaBands.forEach((c, i) => pxRect(ctx, 0, 114 + i * 21, VIEW_W, 22, c));

  // 像素波光与金日倒影
  for (let row = 0; row < 10; row++) {
    const wy = 118 + row * 12;
    const shift = Math.round((tick * (9 + row * 1.6)) % 40);
    for (let x = -40; x < VIEW_W + 40; x += 40) {
      const lx = x + (row % 2 === 0 ? shift : -shift);
      pxRect(ctx, lx, wy, 10, 1.6, row < 4 ? 'rgba(195,246,255,0.52)' : 'rgba(130,220,248,0.34)');
    }
    const rw = Math.round(14 + row * 5 + Math.sin(tick * 2.5 + row) * 4);
    const rx = Math.round(sx - rw / 2 + Math.sin(tick * 1.7 + row) * 2);
    pxRect(ctx, rx, wy + 2, rw, 2, row < 5 ? 'rgba(255,240,168,0.55)' : 'rgba(255,222,130,0.3)');
  }

  ctx.restore();
}

/** 底部温润胡桃木掌机控制底座与暖色调实体按键 */
export function drawControls(ctx: CanvasRenderingContext2D, activeKey: InputAction | null): void {
  ctx.save();
  // 胡桃木/雪松木拉丝底座渐变
  const deck = ctx.createLinearGradient(0, GAME_H, 0, GAME_H + CTRL_H);
  deck.addColorStop(0, '#6e3c1f');
  deck.addColorStop(0.22, '#542c15');
  deck.addColorStop(1, '#3b1c0c');
  ctx.fillStyle = deck;
  ctx.fillRect(0, GAME_H, VIEW_W, CTRL_H);

  // 横向木板纹理
  for (let gy = GAME_H + 8; gy < GAME_H + CTRL_H; gy += 10) {
    ctx.fillStyle = 'rgba(30,12,4,0.28)';
    ctx.fillRect(0, gy, VIEW_W, 1);
    ctx.fillStyle = 'rgba(240,175,100,0.08)';
    ctx.fillRect(0, gy + 1, VIEW_W, 1);
  }

  // 顶部黄铜镶边
  ctx.fillStyle = '#d99346';
  ctx.fillRect(0, GAME_H, VIEW_W, 1.5);
  ctx.fillStyle = '#3b1a0a';
  ctx.fillRect(0, GAME_H + 1.5, VIEW_W, 1);

  // 十字键与 AB 键深木凹槽底座
  ctx.fillStyle = 'rgba(28,12,4,0.48)';
  ctx.beginPath();
  ctx.arc(52, 287, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(245,184,100,0.24)';
  ctx.lineWidth = 0.9;
  ctx.stroke();

  ctx.save();
  ctx.translate(201, 289);
  ctx.rotate(-0.42);
  ctx.fillStyle = 'rgba(28,12,4,0.45)';
  roundRectPath(ctx, -47, -25, 94, 50, 25);
  ctx.fill();
  ctx.strokeStyle = 'rgba(245,184,100,0.22)';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.restore();

  const drawDirArrow = (key: InputAction, dir: 'up' | 'down' | 'left' | 'right') => {
    const r = CTRL[key];
    const pressed = activeKey === key;
    const dy = pressed ? 1 : 0;

    // 投影
    ctx.fillStyle = 'rgba(24,10,4,0.58)';
    roundRectPath(ctx, r.x, r.y + 2, r.w, r.h, 3.5);
    ctx.fill();

    // 暖蜜橡木/羊皮纸键帽
    const bg = ctx.createLinearGradient(0, r.y + dy, 0, r.y + dy + r.h);
    if (pressed) {
      bg.addColorStop(0, '#fff2c2');
      bg.addColorStop(1, '#e8bc72');
    } else {
      bg.addColorStop(0, '#e8be7d');
      bg.addColorStop(1, '#b87d3a');
    }
    ctx.fillStyle = bg;
    roundRectPath(ctx, r.x, r.y + dy, r.w, r.h, 3.5);
    ctx.fill();

    ctx.strokeStyle = pressed ? '#fff6d8' : SDV.woodOutline;
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // 深栗色矢量箭头
    const cx = r.x + r.w / 2;
    const cy = r.y + dy + r.h / 2;
    ctx.fillStyle = '#452212';
    ctx.beginPath();
    if (dir === 'up') {
      ctx.moveTo(cx, cy - 4.5); ctx.lineTo(cx + 4.8, cy + 3.5); ctx.lineTo(cx - 4.8, cy + 3.5);
    } else if (dir === 'down') {
      ctx.moveTo(cx, cy + 4.5); ctx.lineTo(cx + 4.8, cy - 3.5); ctx.lineTo(cx - 4.8, cy - 3.5);
    } else if (dir === 'left') {
      ctx.moveTo(cx - 4.5, cy); ctx.lineTo(cx + 3.5, cy - 4.8); ctx.lineTo(cx + 3.5, cy + 4.8);
    } else {
      ctx.moveTo(cx + 4.5, cy); ctx.lineTo(cx - 3.5, cy - 4.8); ctx.lineTo(cx - 3.5, cy + 4.8);
    }
    ctx.closePath();
    ctx.fill();
  };

  // 十字键中心木座
  ctx.fillStyle = '#a87032';
  roundRectPath(ctx, 36, 274, 32, 26, 2);
  ctx.fill();
  const dimple = ctx.createRadialGradient(52, 287, 1, 52, 287, 8);
  dimple.addColorStop(0, '#6e4219');
  dimple.addColorStop(1, '#c48d4a');
  ctx.fillStyle = dimple;
  ctx.beginPath();
  ctx.arc(52, 287, 8, 0, Math.PI * 2);
  ctx.fill();

  drawDirArrow('up', 'up');
  drawDirArrow('down', 'down');
  drawDirArrow('left', 'left');
  drawDirArrow('right', 'right');

  // START 暖羊皮纸胶囊键
  {
    const r = CTRL.start;
    const pressed = activeKey === 'start';
    const dy = pressed ? 1 : 0;
    ctx.fillStyle = 'rgba(24,10,4,0.52)';
    roundRectPath(ctx, r.x, r.y + 1.8, r.w, r.h, r.h / 2);
    ctx.fill();
    const sg = ctx.createLinearGradient(0, r.y + dy, 0, r.y + dy + r.h);
    sg.addColorStop(0, pressed ? '#fff0b8' : '#e0af66');
    sg.addColorStop(1, pressed ? '#d9a452' : '#ab7232');
    ctx.fillStyle = sg;
    roundRectPath(ctx, r.x, r.y + dy, r.w, r.h, r.h / 2);
    ctx.fill();
    ctx.strokeStyle = pressed ? '#fff6d8' : SDV.woodOutline;
    ctx.lineWidth = 0.85;
    ctx.stroke();
    ctx.fillStyle = SDV.woodOutline;
    ctx.font = `bold 8.5px ${FONT_UI}`;
    ctx.textBaseline = 'middle';
    const tw = ctx.measureText('START').width;
    ctx.fillText('START', r.x + (r.w - tw) / 2, r.y + dy + r.h / 2 + 0.4);
  }

  // 温润陶瓷质感 A（红苹果） / B（海青）圆键
  const drawRoundBtn = (key: InputAction, label: string, topCol: string, midCol: string, botCol: string) => {
    const r = CTRL[key];
    const pressed = activeKey === key;
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2 + (pressed ? 1.2 : 0);
    const rad = r.w / 2;

    ctx.fillStyle = 'rgba(22,10,4,0.58)';
    ctx.beginPath();
    ctx.arc(cx, r.y + r.h / 2 + 2.4, rad, 0, Math.PI * 2);
    ctx.fill();

    const rg = ctx.createRadialGradient(cx - rad * 0.28, cy - rad * 0.34, rad * 0.1, cx, cy, rad);
    rg.addColorStop(0, pressed ? '#fff9e6' : topCol);
    rg.addColorStop(0.35, pressed ? topCol : midCol);
    rg.addColorStop(1, botCol);
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = pressed ? '#fff0b8' : SDV.woodOutline;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,240,0.32)';
    fillEllipse(ctx, cx - rad * 0.14, cy - rad * 0.46, rad * 0.44, rad * 0.19);

    ctx.font = `bold ${key === 'a' ? 13 : 11.5}px ${FONT_UI}`;
    ctx.textBaseline = 'middle';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(40,14,6,0.45)';
    ctx.fillText(label, cx - tw / 2 + 0.5, cy + 1.2);
    ctx.fillStyle = '#fff9eb';
    ctx.fillText(label, cx - tw / 2, cy + 0.6);
  };

  drawRoundBtn('b', 'B', '#6ec4d9', '#2c7d9c', '#184963');
  drawRoundBtn('a', 'A', '#f27457', '#c93b28', '#7d1d12');

  // 暖奶油色功能标签
  ctx.fillStyle = '#f3d7a4';
  ctx.font = `bold 7.5px ${FONT_UI}`;
  ctx.textBaseline = 'top';
  const bTw = ctx.measureText('取消').width;
  const aTw = ctx.measureText('确认').width;
  ctx.fillText('取消', CTRL.b.x + (CTRL.b.w - bTw) / 2, CTRL.b.y - 11.5);
  ctx.fillText('确认', CTRL.a.x + (CTRL.a.w - aTw) / 2, CTRL.a.y - 11.5);

  ctx.restore();
}
