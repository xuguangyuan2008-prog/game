// 高清国风绘卷 UI 组件与动态手绘背景（纯 Canvas 2D，零外部素材，兼容 Web / 微信小游戏）

import type { MapTheme } from '../core/world.ts';
import { CTRL, CTRL_H, GAME_H, VIEW_W, type InputAction } from '../platform/platform.ts';

export const FONT_TITLE = '"Noto Serif CJK SC", "Songti SC", "STSong", "KaiTi", serif';
export const FONT_UI = '"Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif';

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

/** 鎏金漆器回纹面板 */
export function drawPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  accent = '#e8c870',
): void {
  const r = Math.min(3, w / 4, h / 4);
  ctx.save();

  // 柔和落影
  ctx.fillStyle = 'rgba(4,7,18,0.62)';
  roundRectPath(ctx, x + 1, y + 1.5, w, h, r);
  ctx.fill();

  // 藏青漆面垂直渐变
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, '#1d3466');
  grad.addColorStop(0.28, '#13244b');
  grad.addColorStop(1, '#0b152f');
  ctx.fillStyle = grad;
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fill();

  // 顶部丝绸微光带
  const sheen = ctx.createLinearGradient(0, y + 1, 0, y + Math.min(12, h * 0.35));
  sheen.addColorStop(0, 'rgba(255,248,224,0.12)');
  sheen.addColorStop(1, 'rgba(255,248,224,0)');
  ctx.fillStyle = sheen;
  roundRectPath(ctx, x + 1.5, y + 1.5, w - 3, Math.min(12, h * 0.35), Math.max(1, r - 1));
  ctx.fill();

  // 象牙金外框
  ctx.strokeStyle = '#efe3c6';
  ctx.lineWidth = 0.85;
  roundRectPath(ctx, x + 0.4, y + 0.4, w - 0.8, h - 0.8, r);
  ctx.stroke();

  // 鎏金内框
  if (w > 8 && h > 8) {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 0.65;
    roundRectPath(ctx, x + 2, y + 2, w - 4, h - 4, Math.max(1, r - 1));
    ctx.stroke();

    // 四角云纹折角饰
    const cl = Math.min(4.5, Math.min(w, h) * 0.2);
    ctx.strokeStyle = '#ffd966';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    // 左上
    ctx.moveTo(x + 2, y + 2 + cl);
    ctx.lineTo(x + 2, y + 2);
    ctx.lineTo(x + 2 + cl, y + 2);
    // 右上
    ctx.moveTo(x + w - 2 - cl, y + 2);
    ctx.lineTo(x + w - 2, y + 2);
    ctx.lineTo(x + w - 2, y + 2 + cl);
    // 左下
    ctx.moveTo(x + 2, y + h - 2 - cl);
    ctx.lineTo(x + 2, y + h - 2);
    ctx.lineTo(x + 2 + cl, y + h - 2);
    // 右下
    ctx.moveTo(x + w - 2 - cl, y + h - 2);
    ctx.lineTo(x + w - 2, y + h - 2);
    ctx.lineTo(x + w - 2, y + h - 2 - cl);
    ctx.stroke();
  }

  ctx.restore();
}

/** 圆角高光进度条（可选扣血暖金拖尾缓冲条） */
export function drawBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  fg: string,
  bg = '#1b1424',
  trailRatio?: number,
  trailColor = '#f5a623',
): void {
  const r = Math.max(0, Math.min(1, ratio));
  const rad = h / 2;
  ctx.save();

  // 凹槽底
  ctx.fillStyle = bg;
  roundRectPath(ctx, x, y, w, h, rad);
  ctx.fill();

  // 拖尾缓冲条
  if (trailRatio !== undefined && trailRatio > r) {
    const tr = Math.max(r, Math.min(1, trailRatio));
    const tw = w * tr;
    if (tw > 0.5) {
      ctx.fillStyle = trailColor;
      roundRectPath(ctx, x, y, tw, h, Math.min(rad, tw / 2));
      ctx.fill();
    }
  }

  // 主体渐变条
  const fw = w * r;
  if (fw > 0.5) {
    const grad = ctx.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, fg);
    grad.addColorStop(1, 'rgba(0,0,0,0.32)');
    ctx.fillStyle = fg;
    roundRectPath(ctx, x, y, fw, h, Math.min(rad, fw / 2));
    ctx.fill();
    ctx.fillStyle = grad;
    roundRectPath(ctx, x, y, fw, h, Math.min(rad, fw / 2));
    ctx.fill();

    // 顶部细高光
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.fillRect(x + rad * 0.6, y + 0.5, Math.max(0, fw - rad * 1.2), Math.max(0.7, h * 0.28));
  }

  // 精细外描边
  ctx.strokeStyle = 'rgba(240,228,195,0.45)';
  ctx.lineWidth = 0.55;
  roundRectPath(ctx, x, y, w, h, rad);
  ctx.stroke();

  ctx.restore();
}

/** 地图切换顶部渐隐丝绸鎏金横幅（进图 2.0s 淡入淡出） */
export function drawAreaBanner(ctx: CanvasRenderingContext2D, title: string, alpha: number): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.font = `bold 11.5px ${FONT_TITLE}`;
  const tw = ctx.measureText(title).width;
  const w = Math.max(128, tw + 68);
  const h = 23;
  const x = (VIEW_W - w) / 2;
  const y = 26;

  // 渐隐墨蓝绸带
  const bg = ctx.createLinearGradient(x, 0, x + w, 0);
  bg.addColorStop(0, 'rgba(7,12,28,0)');
  bg.addColorStop(0.2, 'rgba(9,16,38,0.88)');
  bg.addColorStop(0.8, 'rgba(9,16,38,0.88)');
  bg.addColorStop(1, 'rgba(7,12,28,0)');
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);

  // 上下双金线
  const lineGrad = ctx.createLinearGradient(x, 0, x + w, 0);
  lineGrad.addColorStop(0, 'rgba(232,200,112,0)');
  lineGrad.addColorStop(0.25, 'rgba(245,197,66,0.95)');
  lineGrad.addColorStop(0.75, 'rgba(245,197,66,0.95)');
  lineGrad.addColorStop(1, 'rgba(232,200,112,0)');
  ctx.fillStyle = lineGrad;
  ctx.fillRect(x, y, w, 1);
  ctx.fillRect(x, y + h - 1, w, 1);

  // 左右菱形金饰
  const drawDiamond = (dx: number, dy: number) => {
    ctx.fillStyle = '#f5c542';
    ctx.beginPath();
    ctx.moveTo(dx, dy - 2.6);
    ctx.lineTo(dx + 2.6, dy);
    ctx.lineTo(dx, dy + 2.6);
    ctx.lineTo(dx - 2.6, dy);
    ctx.closePath();
    ctx.fill();
  };
  drawDiamond(VIEW_W / 2 - tw / 2 - 11, y + h / 2);
  drawDiamond(VIEW_W / 2 + tw / 2 + 11, y + h / 2);

  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.fillText(title, (VIEW_W - tw) / 2 + 0.6, y + h / 2 + 0.9);
  ctx.fillStyle = '#ffe9a0';
  ctx.fillText(title, (VIEW_W - tw) / 2, y + h / 2 + 0.3);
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
  const pulse = Math.sin(tick * 8) * 1.4;
  const rx = x - 3 - pulse;
  const ry = y - 3 - pulse;
  const rw = w + 6 + pulse * 2;
  const rh = h + 6 + pulse * 2;
  const len = 8;

  const strokeCorners = () => {
    ctx.beginPath();
    // 左上
    ctx.moveTo(rx, ry + len); ctx.lineTo(rx, ry); ctx.lineTo(rx + len, ry);
    // 右上
    ctx.moveTo(rx + rw - len, ry); ctx.lineTo(rx + rw, ry); ctx.lineTo(rx + rw, ry + len);
    // 左下
    ctx.moveTo(rx, ry + rh - len); ctx.lineTo(rx, ry + rh); ctx.lineTo(rx + len, ry + rh);
    // 右下
    ctx.moveTo(rx + rw - len, ry + rh); ctx.lineTo(rx + rw, ry + rh); ctx.lineTo(rx + rw, ry + rh - len);
    ctx.stroke();
  };

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // 外金光晕
  ctx.strokeStyle = 'rgba(245,197,66,0.38)';
  ctx.lineWidth = 4;
  strokeCorners();
  // 深色描边
  ctx.strokeStyle = 'rgba(9,12,24,0.85)';
  ctx.lineWidth = 2.4;
  strokeCorners();
  // 亮金主线
  ctx.strokeStyle = '#ffe27a';
  ctx.lineWidth = 1.25;
  strokeCorners();
  ctx.restore();
}

/** 统一滚动列表的矢量 ▲/▼ 提示与 当前/总数 */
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
    ctx.fillStyle = '#f5c542';
    ctx.beginPath();
    ctx.moveTo(cx, topY);
    ctx.lineTo(cx + 3.5, topY + 5);
    ctx.lineTo(cx - 3.5, topY + 5);
    ctx.closePath();
    ctx.fill();
  }
  if (canDown) {
    ctx.fillStyle = '#f5c542';
    ctx.beginPath();
    ctx.moveTo(cx, botY + 5);
    ctx.lineTo(cx + 3.5, botY);
    ctx.lineTo(cx - 3.5, botY);
    ctx.closePath();
    ctx.fill();
  }
  ctx.font = `7.5px ${FONT_UI}`;
  ctx.textBaseline = 'middle';
  const label = `${idx + 1}/${total}`;
  const lw = ctx.measureText(label).width;
  ctx.fillStyle = '#a0b8d8';
  ctx.fillText(label, cx + 4 - lw, (topY + botY + 5) / 2);
  ctx.restore();
}

/** 绘制柔和祥云 */
function drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, alpha: number): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#eef8ff';
  fillEllipse(ctx, x, y, 16 * scale, 4.5 * scale);
  fillEllipse(ctx, x - 7 * scale, y - 2 * scale, 8 * scale, 4 * scale);
  fillEllipse(ctx, x + 5 * scale, y - 3.2 * scale, 10 * scale, 5 * scale);
  fillEllipse(ctx, x + 13 * scale, y - 0.5 * scale, 7 * scale, 3 * scale);
  ctx.restore();
}

/** 三套原创高清国风动态战斗背景 */
export function drawBattleBg(ctx: CanvasRenderingContext2D, theme: MapTheme, tick: number): void {
  ctx.save();
  if (theme === 'palace') {
    // 深海水晶龙宫背景
    const bg = ctx.createLinearGradient(0, 0, 0, 116);
    bg.addColorStop(0, '#041024');
    bg.addColorStop(0.35, '#092244');
    bg.addColorStop(0.75, '#113863');
    bg.addColorStop(1, '#184b7a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, VIEW_W, 116);

    // 柔和斜向海面丁达尔光束
    for (let i = 0; i < 4; i++) {
      const sway = Math.sin(tick * 0.7 + i * 1.4) * 6;
      const rx = 28 + i * 58 + sway;
      const rayGrad = ctx.createLinearGradient(rx, 0, rx + 24, 96);
      rayGrad.addColorStop(0, 'rgba(120,228,255,0.16)');
      rayGrad.addColorStop(0.7, 'rgba(80,190,235,0.06)');
      rayGrad.addColorStop(1, 'rgba(80,190,235,0)');
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(rx - 8, 0);
      ctx.lineTo(rx + 18, 0);
      ctx.lineTo(rx + 46, 98);
      ctx.lineTo(rx + 6, 98);
      ctx.closePath();
      ctx.fill();
    }

    // 远景弱对比度龙柱
    for (let i = 0; i < 5; i++) {
      const px = 8 + i * 58;
      const pg = ctx.createLinearGradient(px, 0, px + 14, 0);
      pg.addColorStop(0, '#071832');
      pg.addColorStop(0.35, '#1c4d78');
      pg.addColorStop(0.65, '#0e2d52');
      pg.addColorStop(1, '#06152c');
      ctx.fillStyle = pg;
      ctx.fillRect(px, 2, 14, 86);
      ctx.fillStyle = 'rgba(232,200,112,0.22)';
      ctx.fillRect(px - 2, 82, 18, 4);
      ctx.fillRect(px - 2, 2, 18, 4);
    }

    // 远景拱门暗影
    ctx.strokeStyle = 'rgba(110,210,240,0.12)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(VIEW_W / 2, 88, 66, Math.PI, 0);
    ctx.stroke();

    // 翡翠玉砖透视地面
    const floor = ctx.createLinearGradient(0, 86, 0, 118);
    floor.addColorStop(0, '#12465e');
    floor.addColorStop(0.5, '#1a6178');
    floor.addColorStop(1, '#0f394c');
    ctx.fillStyle = floor;
    ctx.fillRect(0, 86, VIEW_W, 32);

    // 透视经纬线
    ctx.strokeStyle = 'rgba(127,231,255,0.24)';
    ctx.lineWidth = 0.6;
    for (let i = 0; i < 5; i++) {
      const fy = 88 + i * i * 1.9 + i * 2;
      ctx.beginPath();
      ctx.moveTo(0, fy);
      ctx.lineTo(VIEW_W, fy);
      ctx.stroke();
    }
    for (let i = -4; i <= 4; i++) {
      ctx.beginPath();
      ctx.moveTo(VIEW_W / 2 + i * 22, 86);
      ctx.lineTo(VIEW_W / 2 + i * 54, 118);
      ctx.stroke();
    }

    // 地面水光倒影
    const refl = ctx.createRadialGradient(VIEW_W / 2, 92, 6, VIEW_W / 2, 94, 72);
    refl.addColorStop(0, 'rgba(127,231,255,0.22)');
    refl.addColorStop(1, 'rgba(127,231,255,0)');
    ctx.fillStyle = refl;
    ctx.fillRect(0, 86, VIEW_W, 30);

    // 上浮玻璃气泡（带高光月牙）
    for (let i = 0; i < 11; i++) {
      const bx = (i * 27 + Math.sin(tick * 1.3 + i * 1.7) * 6 + VIEW_W) % VIEW_W;
      const by = 108 - ((tick * (11 + (i % 4) * 3.5) + i * 23) % 104);
      const rad = 1.1 + (i % 3) * 0.7;
      ctx.fillStyle = 'rgba(160,242,255,0.22)';
      ctx.beginPath();
      ctx.arc(bx, by, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(220,252,255,0.55)';
      ctx.lineWidth = 0.5;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(bx - rad * 0.3, by - rad * 0.3, rad * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (theme === 'town') {
    // 暮色陈塘古镇
    const sky = ctx.createLinearGradient(0, 0, 0, 84);
    sky.addColorStop(0, '#1a1236');
    sky.addColorStop(0.32, '#4a2352');
    sky.addColorStop(0.68, '#9d414e');
    sky.addColorStop(1, '#e89552');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW_W, 84);

    // 落日余晖
    const sun = ctx.createRadialGradient(204, 62, 4, 204, 62, 46);
    sun.addColorStop(0, 'rgba(255,244,196,0.95)');
    sun.addColorStop(0.28, 'rgba(255,180,92,0.55)');
    sun.addColorStop(1, 'rgba(232,120,66,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, VIEW_W, 84);

    // 远景飞檐剪影
    ctx.fillStyle = '#23162f';
    const roofs = [
      { x: 18, w: 48, h: 16 },
      { x: 82, w: 62, h: 22 },
      { x: 178, w: 56, h: 18 },
    ];
    for (const rf of roofs) {
      ctx.fillRect(rf.x + 6, 84 - rf.h, rf.w - 12, rf.h);
      ctx.beginPath();
      ctx.moveTo(rf.x - 4, 84 - rf.h + 4);
      ctx.quadraticCurveTo(rf.x + rf.w / 2, 84 - rf.h - 10, rf.x + rf.w + 4, 84 - rf.h + 4);
      ctx.closePath();
      ctx.fill();
    }

    // 温暖灯笼光点
    for (const lx of [34, 96, 128, 198]) {
      const pulse = 0.7 + 0.3 * Math.sin(tick * 2.5 + lx);
      const lg = ctx.createRadialGradient(lx, 76, 0.5, lx, 76, 7);
      lg.addColorStop(0, `rgba(255,220,120,${pulse})`);
      lg.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(lx, 76, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    // 青石广场地面
    const floor = ctx.createLinearGradient(0, 82, 0, 118);
    floor.addColorStop(0, '#362c42');
    floor.addColorStop(1, '#20192b');
    ctx.fillStyle = floor;
    ctx.fillRect(0, 82, VIEW_W, 36);
    ctx.strokeStyle = 'rgba(180,165,200,0.16)';
    ctx.lineWidth = 0.6;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(0, 88 + i * 7);
      ctx.lineTo(VIEW_W, 88 + i * 7);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // 默认 coast：东海碧浪晴空
  const sky = ctx.createLinearGradient(0, 0, 0, 68);
  sky.addColorStop(0, '#10326b');
  sky.addColorStop(0.42, '#286db6');
  sky.addColorStop(0.8, '#6bbde5');
  sky.addColorStop(1, '#bce5f5');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, 68);

  // 两层视差祥云
  drawCloud(ctx, ((tick * 5) % (VIEW_W + 60)) - 30, 16, 0.95, 0.82);
  drawCloud(ctx, ((tick * 3.1 + 135) % (VIEW_W + 70)) - 35, 29, 1.15, 0.72);
  drawCloud(ctx, ((tick * 2.1 + 65) % (VIEW_W + 60)) - 30, 42, 0.7, 0.55);

  // 远山薄雾轮廓（双层水墨青）
  const drawRange = (baseY: number, amp: number, color: string, offset: number) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, baseY);
    for (let x = 0; x <= VIEW_W; x += 8) {
      const h = Math.sin((x + offset) * 0.042) * amp + Math.cos((x + offset) * 0.095) * amp * 0.45;
      ctx.lineTo(x, baseY - Math.max(2, amp + h));
    }
    ctx.lineTo(VIEW_W, baseY);
    ctx.closePath();
    ctx.fill();
  };
  drawRange(66, 9, '#5e96ba', 10);
  drawRange(66, 6.5, '#2b6182', 95);

  // 碧蓝大海渐变
  const sea = ctx.createLinearGradient(0, 64, 0, 100);
  sea.addColorStop(0, '#16589e');
  sea.addColorStop(0.45, '#1d6db0');
  sea.addColorStop(1, '#3296c8');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 64, VIEW_W, 36);

  // 柔波白浪线条
  ctx.strokeStyle = 'rgba(220,250,255,0.52)';
  ctx.lineWidth = 0.8;
  for (let row = 0; row < 4; row++) {
    const wy = 70 + row * 7;
    const shift = (tick * (9 + row * 2)) % 36;
    ctx.beginPath();
    for (let x = -36; x < VIEW_W + 36; x += 36) {
      const lx = x + (row % 2 === 0 ? shift : -shift);
      ctx.moveTo(lx, wy);
      ctx.quadraticCurveTo(lx + 9, wy - 1.6, lx + 18, wy);
    }
    ctx.stroke();
  }

  // 弧形沙滩与白沫浪边
  const sand = ctx.createLinearGradient(0, 93, 0, 118);
  sand.addColorStop(0, '#f2dfa8');
  sand.addColorStop(0.45, '#dab875');
  sand.addColorStop(1, '#b89250');
  ctx.fillStyle = sand;
  ctx.beginPath();
  ctx.moveTo(0, 97);
  for (let x = 0; x <= VIEW_W; x += 16) {
    ctx.lineTo(x, 95 + Math.sin(x * 0.035 + tick * 0.6) * 2.2);
  }
  ctx.lineTo(VIEW_W, 118);
  ctx.lineTo(0, 118);
  ctx.closePath();
  ctx.fill();

  // 浪花白边
  ctx.strokeStyle = 'rgba(255,255,255,0.68)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let x = 0; x <= VIEW_W; x += 16) {
    const fy = 95 + Math.sin(x * 0.035 + tick * 0.6) * 2.2;
    if (x === 0) ctx.moveTo(x, fy);
    else ctx.lineTo(x, fy);
  }
  ctx.stroke();

  ctx.restore();
}

/** 全屏海天国风绘卷背景（标题 / 结局画面使用，铺满 256×240） */
export function drawFullOceanBg(ctx: CanvasRenderingContext2D, tick: number): void {
  ctx.save();
  // 天空多段暮蓝→碧晴渐变
  const sky = ctx.createLinearGradient(0, 0, 0, 112);
  sky.addColorStop(0, '#0a1f4a');
  sky.addColorStop(0.32, '#163f80');
  sky.addColorStop(0.68, '#2b73b8');
  sky.addColorStop(0.9, '#6ab8e0');
  sky.addColorStop(1, '#b5e3f2');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, 112);

  // 柔光金日与大气光晕
  const sx = 216;
  const sy = 52;
  const halo = ctx.createRadialGradient(sx, sy, 4, sx, sy, 52);
  halo.addColorStop(0, 'rgba(255,246,204,0.95)');
  halo.addColorStop(0.22, 'rgba(255,214,120,0.52)');
  halo.addColorStop(0.55, 'rgba(255,190,100,0.14)');
  halo.addColorStop(1, 'rgba(255,190,100,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(sx, sy, 52, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fff5d1';
  ctx.beginPath();
  ctx.arc(sx, sy, 12.5, 0, Math.PI * 2);
  ctx.fill();

  // 祥云漂移
  drawCloud(ctx, ((tick * 4.5) % (VIEW_W + 64)) - 32, 22, 1.05, 0.85);
  drawCloud(ctx, ((tick * 2.8 + 128) % (VIEW_W + 76)) - 38, 48, 1.25, 0.65);
  drawCloud(ctx, ((tick * 1.9 + 45) % (VIEW_W + 60)) - 30, 74, 0.8, 0.45);

  // 双层水墨远山
  const drawMountain = (baseY: number, amp: number, color: string, offset: number) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, baseY);
    for (let x = 0; x <= VIEW_W; x += 6) {
      const h = Math.sin((x + offset) * 0.036) * amp + Math.cos((x + offset) * 0.088) * amp * 0.42;
      ctx.lineTo(x, baseY - Math.max(2, amp + h));
    }
    ctx.lineTo(VIEW_W, baseY);
    ctx.closePath();
    ctx.fill();
  };
  drawMountain(110, 12, '#3a6f96', 18);
  drawMountain(110, 8, '#1a4264', 110);

  // 辽阔海面渐变
  const sea = ctx.createLinearGradient(0, 108, 0, GAME_H);
  sea.addColorStop(0, '#1f6bb0');
  sea.addColorStop(0.28, '#164d8c');
  sea.addColorStop(0.68, '#0f3366');
  sea.addColorStop(1, '#081b3b');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 108, VIEW_W, GAME_H - 108);

  // 波光纹理
  for (let row = 0; row < 9; row++) {
    const wy = 114 + row * 14;
    const shift = (tick * (10 + row * 1.6)) % 36;
    ctx.strokeStyle = `rgba(140,228,255,${Math.max(0.16, 0.46 - row * 0.03)})`;
    ctx.lineWidth = 0.8 + row * 0.08;
    ctx.beginPath();
    for (let x = -36; x < VIEW_W + 36; x += 36) {
      const lx = x + (row % 2 === 0 ? shift : -shift);
      ctx.moveTo(lx, wy);
      ctx.quadraticCurveTo(lx + 10, wy - 1.5, lx + 20, wy);
    }
    ctx.stroke();
  }

  // 海面金色日影反光带
  for (let row = 0; row < 10; row++) {
    const ry = 112 + row * 11;
    const rw = 16 + row * 5.2 + Math.sin(tick * 2.6 + row * 0.9) * 4;
    const rx = sx - rw / 2 + Math.sin(tick * 1.8 + row) * 2.2;
    const rg = ctx.createLinearGradient(rx, 0, rx + rw, 0);
    rg.addColorStop(0, 'rgba(255,226,150,0)');
    rg.addColorStop(0.5, `rgba(255,232,160,${Math.max(0.08, 0.45 - row * 0.035)})`);
    rg.addColorStop(1, 'rgba(255,226,150,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(rx, ry, rw, 2.2);
  }

  ctx.restore();
}

/** 底部精致掌机风格虚拟按键 */
export function drawControls(ctx: CanvasRenderingContext2D, activeKey: InputAction | null): void {
  ctx.save();
  // 拉丝深岩底座渐变
  const deck = ctx.createLinearGradient(0, GAME_H, 0, GAME_H + CTRL_H);
  deck.addColorStop(0, '#222738');
  deck.addColorStop(0.18, '#171a26');
  deck.addColorStop(1, '#10121c');
  ctx.fillStyle = deck;
  ctx.fillRect(0, GAME_H, VIEW_W, CTRL_H);

  // 顶部金属高光边线
  ctx.fillStyle = '#3c435a';
  ctx.fillRect(0, GAME_H, VIEW_W, 1.4);
  ctx.fillStyle = 'rgba(232,200,112,0.28)';
  ctx.fillRect(0, GAME_H + 1.4, VIEW_W, 0.7);

  // 十字键与 AB 键凹槽底座
  ctx.fillStyle = 'rgba(8,10,16,0.52)';
  ctx.beginPath();
  ctx.arc(52, 287, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  ctx.save();
  ctx.translate(201, 289);
  ctx.rotate(-0.42);
  ctx.fillStyle = 'rgba(8,10,16,0.48)';
  roundRectPath(ctx, -47, -25, 94, 50, 25);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.restore();

  const drawDirArrow = (key: InputAction, dir: 'up' | 'down' | 'left' | 'right') => {
    const r = CTRL[key];
    const pressed = activeKey === key;
    const dy = pressed ? 1 : 0;

    // 投影
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRectPath(ctx, r.x, r.y + 2, r.w, r.h, 3.5);
    ctx.fill();

    // 键帽渐变
    const bg = ctx.createLinearGradient(0, r.y + dy, 0, r.y + dy + r.h);
    if (pressed) {
      bg.addColorStop(0, '#6a7496');
      bg.addColorStop(1, '#4b5270');
    } else {
      bg.addColorStop(0, '#444b66');
      bg.addColorStop(1, '#2b3042');
    }
    ctx.fillStyle = bg;
    roundRectPath(ctx, r.x, r.y + dy, r.w, r.h, 3.5);
    ctx.fill();

    ctx.strokeStyle = pressed ? '#ffe28a' : 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 0.7;
    ctx.stroke();

    // 矢量箭头
    const cx = r.x + r.w / 2;
    const cy = r.y + dy + r.h / 2;
    ctx.fillStyle = pressed ? '#fff6d6' : '#d5dce8';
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

  // 十字键中心座与凹圆
  ctx.fillStyle = '#2d3246';
  roundRectPath(ctx, 36, 274, 32, 26, 2);
  ctx.fill();
  const dimple = ctx.createRadialGradient(52, 287, 1, 52, 287, 8);
  dimple.addColorStop(0, '#1c202e');
  dimple.addColorStop(1, '#30364c');
  ctx.fillStyle = dimple;
  ctx.beginPath();
  ctx.arc(52, 287, 8, 0, Math.PI * 2);
  ctx.fill();

  drawDirArrow('up', 'up');
  drawDirArrow('down', 'down');
  drawDirArrow('left', 'left');
  drawDirArrow('right', 'right');

  // START 胶囊键
  {
    const r = CTRL.start;
    const pressed = activeKey === 'start';
    const dy = pressed ? 1 : 0;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    roundRectPath(ctx, r.x, r.y + 1.8, r.w, r.h, r.h / 2);
    ctx.fill();
    const sg = ctx.createLinearGradient(0, r.y + dy, 0, r.y + dy + r.h);
    sg.addColorStop(0, pressed ? '#5c6686' : '#3a425c');
    sg.addColorStop(1, pressed ? '#3b4259' : '#252b3d');
    ctx.fillStyle = sg;
    roundRectPath(ctx, r.x, r.y + dy, r.w, r.h, r.h / 2);
    ctx.fill();
    ctx.strokeStyle = pressed ? '#ffe28a' : 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 0.7;
    ctx.stroke();
    ctx.fillStyle = pressed ? '#fff6d6' : '#d8deeb';
    ctx.font = `bold 8.5px ${FONT_UI}`;
    ctx.textBaseline = 'middle';
    const tw = ctx.measureText('START').width;
    ctx.fillText('START', r.x + (r.w - tw) / 2, r.y + dy + r.h / 2 + 0.4);
  }

  // 3D 质感圆形 A/B 键
  const drawRoundBtn = (key: InputAction, label: string, topCol: string, midCol: string, botCol: string) => {
    const r = CTRL[key];
    const pressed = activeKey === key;
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2 + (pressed ? 1.2 : 0);
    const rad = r.w / 2;

    // 投影
    ctx.fillStyle = 'rgba(0,0,0,0.58)';
    ctx.beginPath();
    ctx.arc(cx, r.y + r.h / 2 + 2.4, rad, 0, Math.PI * 2);
    ctx.fill();

    // 球面径向渐变
    const rg = ctx.createRadialGradient(cx - rad * 0.28, cy - rad * 0.34, rad * 0.1, cx, cy, rad);
    rg.addColorStop(0, pressed ? '#ffffff' : topCol);
    rg.addColorStop(0.32, pressed ? topCol : midCol);
    rg.addColorStop(1, botCol);
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();

    // 精致外圈
    ctx.strokeStyle = pressed ? '#fff1b8' : 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 0.85;
    ctx.stroke();

    // 镜面月牙高光
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    fillEllipse(ctx, cx - rad * 0.14, cy - rad * 0.46, rad * 0.46, rad * 0.2);

    ctx.font = `bold ${key === 'a' ? 13 : 11.5}px ${FONT_UI}`;
    ctx.textBaseline = 'middle';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillText(label, cx - tw / 2 + 0.5, cy + 1.2);
    ctx.fillStyle = '#fff';
    ctx.fillText(label, cx - tw / 2, cy + 0.6);
  };

  drawRoundBtn('b', 'B', '#79a8f2', '#3563ad', '#1d3768');
  drawRoundBtn('a', 'A', '#ff7b6b', '#c4362c', '#731a16');

  // 清晰功能标签
  ctx.fillStyle = '#8b95ad';
  ctx.font = `7.5px ${FONT_UI}`;
  ctx.textBaseline = 'top';
  const bTw = ctx.measureText('取消').width;
  const aTw = ctx.measureText('确认').width;
  ctx.fillText('取消', CTRL.b.x + (CTRL.b.w - bTw) / 2, CTRL.b.y - 11.5);
  ctx.fillText('确认', CTRL.a.x + (CTRL.a.w - aTw) / 2, CTRL.a.y - 11.5);

  ctx.restore();
}
