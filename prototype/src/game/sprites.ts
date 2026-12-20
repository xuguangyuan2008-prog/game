// 星露谷田园风纯像素离屏精灵库（零外部素材，色相偏移暖色描边，兼容 Web / 微信小游戏）
// 分辨率：地砖/物件/边缘 64×64 (32×32@2x)，角色/NPC 64×80 (32×40@2x)，
//        肖像 128×128 (64×64@2x)，图标 32×32 (16×16@2x)，小怪 192×192 (48×48@4x)，Boss 256×256 (64×64@4x)

import type { OffscreenSurface, Platform } from '../platform/platform.ts';
import type { Dir } from '../core/types.ts';
import type { MapTheme } from '../core/world.ts';

// 暖色调色相偏移轮廓色（避免死板纯黑）
const INK_WOOD = '#452212';
const INK_GREEN = '#1f4a24';
const INK_BLUE = '#163b5c';
const INK_RED = '#591614';

// ================================================================
// 像素绘制基础原语（严格整数网格，不使用 getImageData/putImageData）
// ================================================================

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: string, s: number): void {
  ctx.fillStyle = col;
  ctx.fillRect(Math.floor(x) * s, Math.floor(y) * s, Math.max(1, Math.floor(w)) * s, Math.max(1, Math.floor(h)) * s);
}

function pxDot(ctx: CanvasRenderingContext2D, x: number, y: number, col: string, s: number): void {
  ctx.fillStyle = col;
  ctx.fillRect(Math.floor(x) * s, Math.floor(y) * s, s, s);
}

function pxGrid(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  rows: string[],
  pal: Record<string, string>,
  s: number,
): void {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const col = pal[ch];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect((ox + x) * s, (oy + y) * s, s, s);
    }
  }
}

function pxEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  col: string,
  s: number,
): void {
  ctx.fillStyle = col;
  const x0 = Math.floor(cx - rx);
  const x1 = Math.ceil(cx + rx);
  const y0 = Math.floor(cy - ry);
  const y1 = Math.ceil(cy + ry);
  for (let y = y0; y <= y1; y++) {
    const dy = (y + 0.5 - cy) / ry;
    const dy2 = dy * dy;
    if (dy2 > 1) continue;
    let start = -1;
    for (let x = x0; x <= x1 + 1; x++) {
      const dx = (x + 0.5 - cx) / rx;
      const inside = x <= x1 && dx * dx + dy2 <= 1;
      if (inside && start < 0) start = x;
      else if (!inside && start >= 0) {
        ctx.fillRect(start * s, y * s, (x - start) * s, s);
        start = -1;
      }
    }
  }
}

function pxEllipseOutline(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  borderCol: string,
  fillCol: string,
  s: number,
): void {
  pxEllipse(ctx, cx, cy, rx + 0.85, ry + 0.85, borderCol, s);
  pxEllipse(ctx, cx, cy, rx, ry, fillCol, s);
}

function pxShadedOval(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  border: string,
  shadow: string,
  mid: string,
  hi: string,
  s: number,
): void {
  pxEllipse(ctx, cx, cy, rx + 0.9, ry + 0.9, border, s);
  pxEllipse(ctx, cx, cy, rx, ry, shadow, s);
  pxEllipse(ctx, cx - rx * 0.1, cy - ry * 0.12, rx * 0.86, ry * 0.84, mid, s);
  pxEllipse(ctx, cx - rx * 0.25, cy - ry * 0.32, Math.max(1.2, rx * 0.45), Math.max(1.2, ry * 0.38), hi, s);
}

function pxBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  border: string,
  fill: string,
  hi: string | null,
  sh: string | null,
  s: number,
): void {
  px(ctx, x, y, w, h, border, s);
  if (w > 2 && h > 2) {
    px(ctx, x + 1, y + 1, w - 2, h - 2, fill, s);
    if (hi) px(ctx, x + 1, y + 1, w - 2, 1, hi, s);
    if (sh) px(ctx, x + 1, y + h - 2, w - 2, 1, sh, s);
  }
}

function pxLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  col: string,
  thick: number,
  s: number,
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
  ctx.fillStyle = col;
  const off = Math.floor(thick / 2);
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(x0 + (dx * i) / steps) - off;
    const y = Math.round(y0 + (dy * i) / steps) - off;
    ctx.fillRect(x * s, y * s, thick * s, thick * s);
  }
}

function pxSparkle(ctx: CanvasRenderingContext2D, x: number, y: number, col: string, s: number): void {
  pxDot(ctx, x, y, '#fffef0', s);
  pxDot(ctx, x - 1, y, col, s);
  pxDot(ctx, x + 1, y, col, s);
  pxDot(ctx, x, y - 1, col, s);
  pxDot(ctx, x, y + 1, col, s);
}

// ================================================================
// 32×32 (@2x = 64×64) 星露谷春季田园地砖（含确定性变体）
// ================================================================

function paintGrass(ctx: CanvasRenderingContext2D, variant: number): void {
  const s = 2;
  // 暖金翡翠春草底色
  px(ctx, 0, 0, 32, 32, '#76b83f', s);

  // 柔和像素草斑肌理（无缝散落）
  const patches: [number, number, number, number, string][] = [
    [2, 4, 8, 4, '#6aa835'],
    [16, 2, 10, 4, '#84c746'],
    [10, 14, 12, 5, '#6aa835'],
    [22, 19, 8, 4, '#84c746'],
    [3, 22, 9, 4, '#84c746'],
    [14, 26, 11, 4, '#62a030'],
    [24, 9, 6, 4, '#6aa835'],
  ];
  for (const [x, y, w, h, c] of patches) px(ctx, x, y, w, h, c, s);

  // 像素草叶小簇
  const tuft = (tx: number, ty: number) => {
    pxDot(ctx, tx, ty, '#4c8a28', s);
    pxDot(ctx, tx + 1, ty, '#4c8a28', s);
    pxDot(ctx, tx - 1, ty - 1, '#5ca132', s);
    pxDot(ctx, tx + 1, ty - 1, '#8dcf4a', s);
    pxDot(ctx, tx + 2, ty - 2, '#a8e05a', s);
    pxDot(ctx, tx - 1, ty - 2, '#8dcf4a', s);
  };
  const v = variant & 3;
  tuft(5 + v, 8);
  tuft(22 - v, 13);
  tuft(11 + (v & 1) * 3, 25);

  if (v === 0) {
    // 日光嫩草亮点
    px(ctx, 13, 6, 2, 1, '#9edb56', s);
    px(ctx, 26, 23, 2, 1, '#9edb56', s);
    pxDot(ctx, 7, 17, '#a8e05a', s);
  } else if (v === 1) {
    // 金黄蒲公英 + 小白雏菊
    const daisy = (fx: number, fy: number, petal: string, core: string) => {
      pxDot(ctx, fx, fy - 1, petal, s);
      pxDot(ctx, fx - 1, fy, petal, s);
      pxDot(ctx, fx + 1, fy, petal, s);
      pxDot(ctx, fx, fy + 1, petal, s);
      pxDot(ctx, fx, fy, core, s);
    };
    daisy(9, 10, '#fff9de', '#f5b836');
    daisy(23, 22, '#ffe14d', '#d97a1c');
    pxDot(ctx, 9, 12, '#3d7a22', s);
    pxDot(ctx, 23, 24, '#3d7a22', s);
  } else if (v === 2) {
    // 幸运三叶草 + 深绿草影
    const clover = (cx: number, cy: number) => {
      pxDot(ctx, cx, cy, '#3e7d26', s);
      pxDot(ctx, cx - 1, cy - 1, '#58a836', s);
      pxDot(ctx, cx + 1, cy - 1, '#58a836', s);
      pxDot(ctx, cx, cy - 2, '#92d650', s);
    };
    clover(18, 10);
    clover(7, 21);
    tuft(26, 27);
  } else {
    // 春日粉蓝小野花
    pxDot(ctx, 15, 9, '#f79ab8', s);
    pxDot(ctx, 14, 10, '#ffbfd3', s);
    pxDot(ctx, 16, 10, '#ffbfd3', s);
    pxDot(ctx, 15, 10, '#ffe878', s);
    pxDot(ctx, 25, 18, '#8ec9f5', s);
    pxDot(ctx, 24, 19, '#c2e6ff', s);
    pxDot(ctx, 26, 19, '#c2e6ff', s);
    pxDot(ctx, 25, 19, '#fff5c2', s);
    pxDot(ctx, 15, 11, '#3d7a22', s);
    pxDot(ctx, 25, 20, '#3d7a22', s);
  }
}

function paintSand(ctx: CanvasRenderingContext2D, variant: number): void {
  const s = 2;
  // 温暖蜂蜜赭石沙土底
  px(ctx, 0, 0, 32, 32, '#e8be72', s);

  const bands: [number, number, number, number, string][] = [
    [1, 3, 12, 3, '#f2d08a'],
    [17, 7, 13, 3, '#dba958'],
    [6, 16, 15, 3, '#dba958'],
    [20, 21, 10, 3, '#f2d08a'],
    [2, 26, 13, 3, '#f2d08a'],
    [18, 28, 11, 2, '#d49d4c'],
  ];
  for (const [x, y, w, h, c] of bands) px(ctx, x, y, w, h, c, s);

  // 散落暖色细沙粒与小鹅卵石
  const v = variant & 3;
  pxDot(ctx, 5 + v, 9, '#c48d42', s);
  pxDot(ctx, 24 - v, 14, '#c48d42', s);
  pxDot(ctx, 12, 22 + (v & 1), '#fff2c8', s);
  pxDot(ctx, 27, 5, '#fff2c8', s);

  if (v === 1) {
    // 暖棕小石子
    px(ctx, 10, 12, 3, 2, '#b58448', s);
    pxDot(ctx, 10, 12, '#e6c894', s);
    px(ctx, 22, 25, 2, 1, '#a6743c', s);
  } else if (v === 2) {
    // 粉色小贝壳（海滨风情）
    pxGrid(ctx, 18, 12, [
      '.PP.',
      'PLLP',
      '.DD.',
    ], { P: '#e88aa6', L: '#ffd1df', D: '#b55b72' }, s);
  } else if (v === 3) {
    // 奶油海螺点缀
    pxGrid(ctx, 7, 20, [
      '.CC.',
      'CWDC',
      '.DD.',
    ], { C: '#f5dcb0', W: '#fff9e6', D: '#b8854c' }, s);
  }
}

function paintStone(ctx: CanvasRenderingContext2D, variant: number): void {
  const s = 2;
  // 暖砂岩缝隙泥底
  px(ctx, 0, 0, 32, 32, '#876444', s);

  const pavers = [
    [1, 1, 14, 6, '#d9be94'],
    [16, 1, 15, 6, '#d1b388'],
    [1, 8, 7, 7, '#cfb082'],
    [9, 8, 14, 7, '#e2c89f'],
    [24, 8, 7, 7, '#d5b78c'],
    [1, 16, 13, 7, '#dcbf94'],
    [15, 16, 16, 7, '#e6cea6'],
    [1, 24, 9, 7, '#d4b589'],
    [11, 24, 12, 7, '#dfc49a'],
    [24, 24, 7, 7, '#cdb082'],
  ] as const;

  for (const [x, y, w, h, c] of pavers) {
    px(ctx, x, y, w, h, c, s);
    px(ctx, x, y, w, 1, '#f0dcba', s);
    px(ctx, x, y + h - 1, w, 1, '#b59268', s);
    px(ctx, x + w - 1, y + 1, 1, h - 2, '#bc996e', s);
  }

  // 砖缝小青苔像素
  const v = variant & 1;
  pxDot(ctx, v === 0 ? 15 : 8, 7, '#5da338', s);
  pxDot(ctx, v === 0 ? 16 : 9, 7, '#7ec248', s);
  pxDot(ctx, v === 0 ? 23 : 10, 23, '#5da338', s);
  pxDot(ctx, 4, v === 0 ? 15 : 23, '#7ec248', s);
}

function paintWater(ctx: CanvasRenderingContext2D, frame: number, deep: boolean): void {
  const s = 2;
  const f = frame & 3;
  px(ctx, 0, 0, 32, 32, deep ? '#145875' : '#2688c2', s);

  const stripe = deep ? '#1a6988' : '#2e98d1';
  for (let y = 0; y < 32; y += 8) {
    px(ctx, 0, y + (f & 1), 32, 3, stripe, s);
  }

  // 动画波浪闪光
  const shift = f * 8;
  const drawCrest = (rx: number, ry: number, c1: string, c2: string) => {
    for (const off of [-32, 0, 32]) {
      const x = rx + off;
      px(ctx, x, ry, 5, 1, c1, s);
      px(ctx, x + 1, ry - 1, 3, 1, c2, s);
      px(ctx, x + 5, ry + 1, 3, 1, c1, s);
    }
  };
  const c1 = deep ? '#5cd2e8' : '#80e2ff';
  const c2 = deep ? '#b8f6ff' : '#fffdf0';
  drawCrest((4 + shift) % 32, 6, c1, c2);
  drawCrest((20 + shift) % 32, 16, c1, deep ? '#8aeaff' : '#dcf8ff');
  drawCrest((10 + shift) % 32, 26, c1, c2);

  // 小十字阳光水花
  pxSparkle(ctx, (8 + f * 7) % 28 + 2, (12 + f * 5) % 24 + 4, deep ? '#7ce6ff' : '#c8f5ff', s);
}

function paintTree(ctx: CanvasRenderingContext2D): void {
  const s = 2;
  paintGrass(ctx, 0);
  // 地面暖绿树影
  pxEllipse(ctx, 16, 28, 12, 3.5, 'rgba(24,58,22,0.34)', s);

  // 温暖木纹树干与根部
  px(ctx, 12, 18, 8, 11, INK_WOOD, s);
  px(ctx, 13, 18, 6, 10, '#8c4f26', s);
  px(ctx, 14, 18, 2, 10, '#a86432', s);
  px(ctx, 17, 19, 2, 9, '#5e3014', s);
  // 根须
  px(ctx, 10, 27, 4, 2, INK_WOOD, s);
  px(ctx, 18, 27, 4, 2, INK_WOOD, s);
  px(ctx, 11, 27, 3, 1, '#8c4f26', s);
  px(ctx, 18, 27, 3, 1, '#6e3a18', s);

  // 三层蓬松星露谷橡树冠（色相偏移：暖黄绿高光 → 翠绿 → 冷森林暗绿）
  pxEllipseOutline(ctx, 16, 15, 13, 8.5, INK_GREEN, '#33732c', s);
  pxEllipse(ctx, 10, 14, 7, 5.5, '#468c32', s);
  pxEllipse(ctx, 22, 14, 7, 5.5, '#3d822e', s);
  pxEllipseOutline(ctx, 16, 10, 11, 7.5, INK_GREEN, '#66ab35', s);
  pxEllipse(ctx, 15, 8, 8.5, 5, '#86c942', s);
  pxEllipse(ctx, 13, 6, 5.5, 3, '#a8db4b', s);
  // 顶光嫩叶簇与零星小果实
  px(ctx, 10, 4, 3, 1, '#c8f06e', s);
  px(ctx, 17, 5, 2, 1, '#c8f06e', s);
  pxDot(ctx, 9, 13, '#e85a3c', s); // 小红果
  pxDot(ctx, 21, 11, '#f5c542', s); // 暖金叶
  pxDot(ctx, 15, 16, '#86c942', s);
}

function paintRoof(ctx: CanvasRenderingContext2D): void {
  const s = 2;
  // 暖奶油灰泥墙 + 深橡木梁柱
  px(ctx, 0, 17, 32, 15, '#f0dbb0', s);
  px(ctx, 0, 17, 2, 15, '#7d4622', s);
  px(ctx, 30, 17, 2, 15, '#7d4622', s);
  px(ctx, 15, 17, 2, 15, '#7d4622', s);
  px(ctx, 0, 29, 32, 3, '#8c5a32', s);
  px(ctx, 0, 31, 32, 1, INK_WOOD, s);

  // 温暖蜂蜜色格子窗 + 窗台小花箱
  for (const wx of [4, 20]) {
    pxBox(ctx, wx, 20, 8, 7, INK_WOOD, '#ffe68a', '#fff6c2', '#f5b841', s);
    px(ctx, wx + 3, 21, 1, 5, '#7d4622', s);
    px(ctx, wx + 1, 23, 6, 1, '#7d4622', s);
    // 窗台木花箱与红黄小花
    px(ctx, wx - 1, 27, 10, 2, '#6b3818', s);
    px(ctx, wx, 26, 8, 1, '#4d9632', s);
    pxDot(ctx, wx + 1, 25, '#e84a3c', s);
    pxDot(ctx, wx + 4, 25, '#ffe052', s);
    pxDot(ctx, wx + 6, 25, '#ff9cb8', s);
  }

  // 屋檐投在墙面的柔和阴影
  px(ctx, 0, 17, 32, 2, 'rgba(72,30,14,0.32)', s);

  // 温暖红陶瓦错缝屋顶
  px(ctx, 0, 0, 32, 17, '#c95432', s);
  px(ctx, 0, 0, 32, 2, '#f5c062', s); // 屋脊木梁
  px(ctx, 0, 2, 32, 1, '#8f321e', s);
  for (let row = 0; row < 3; row++) {
    const ry = 3 + row * 4;
    const off = (row % 2) * 3;
    for (let rx = -3; rx < 34; rx += 6) {
      px(ctx, Math.max(0, rx + off), ry, 5, 3, row === 0 ? '#e07046' : '#d45e38', s);
      px(ctx, Math.max(0, rx + off), ry, 4, 1, '#f09260', s);
      px(ctx, Math.max(0, rx + off), ry + 3, 6, 1, '#8f321e', s);
    }
  }
  // 瓦檐滴水边
  px(ctx, 0, 15, 32, 1, '#e88b58', s);
  px(ctx, 0, 16, 32, 1, INK_RED, s);
}

function paintBridge(ctx: CanvasRenderingContext2D, crystal: boolean): void {
  const s = 2;
  const top = crystal ? '#9ef0f5' : '#cfa062';
  const mid = crystal ? '#58bfcc' : '#a8743c';
  const sh = crystal ? '#2f8296' : '#73481e';
  const rail = crystal ? '#f5d26b' : '#c95432';
  const railOut = crystal ? '#8a5c14' : INK_WOOD;

  for (let y = 0; y < 32; y += 4) {
    px(ctx, 0, y, 32, 4, mid, s);
    px(ctx, 2, y, 28, 1, top, s);
    px(ctx, 0, y + 3, 32, 1, sh, s);
    // 木钉
    pxDot(ctx, 4, y + 1, railOut, s);
    pxDot(ctx, 27, y + 1, railOut, s);
  }
  // 两侧扶手栏杆
  for (const rx of [0, 29]) {
    px(ctx, rx, 0, 3, 32, railOut, s);
    px(ctx, rx + 1, 0, 1, 32, rail, s);
    px(ctx, rx + 1, 6, 1, 2, '#fff0b0', s);
    px(ctx, rx + 1, 22, 1, 2, '#fff0b0', s);
  }
}

function paintPalaceFloor(ctx: CanvasRenderingContext2D): void {
  const s = 2;
  px(ctx, 0, 0, 32, 32, '#247575', s);
  for (let ty = 0; ty < 2; ty++) {
    for (let tx = 0; tx < 2; tx++) {
      const ox = tx * 16 + 1;
      const oy = ty * 16 + 1;
      px(ctx, ox, oy, 14, 14, '#3fa8a0', s);
      px(ctx, ox, oy, 14, 1, '#84e8dc', s);
      px(ctx, ox, oy, 1, 14, '#6ad1c8', s);
      px(ctx, ox, oy + 13, 14, 1, '#267878', s);
      // 中央金纹小菱形
      pxDot(ctx, ox + 6, oy + 6, '#f5d278', s);
      pxDot(ctx, ox + 7, oy + 5, '#fff2b2', s);
      pxDot(ctx, ox + 8, oy + 6, '#e6b248', s);
      pxDot(ctx, ox + 7, oy + 7, '#d99e32', s);
    }
  }
}

function paintPalaceWall(ctx: CanvasRenderingContext2D): void {
  const s = 2;
  px(ctx, 0, 0, 32, 32, '#134a66', s);
  px(ctx, 0, 0, 32, 2, '#62d4e8', s);
  // 珊瑚浮雕镶带
  px(ctx, 0, 3, 32, 9, '#1f6c8a', s);
  px(ctx, 0, 12, 32, 1, '#f5d278', s);
  for (let x = 4; x < 32; x += 8) {
    pxBox(ctx, x - 2, 5, 5, 5, '#0f3850', '#eb7a96', '#ffbfd0', '#b54c68', s);
  }
  // 珍珠青砖墙体
  for (let x = 0; x < 32; x += 8) {
    px(ctx, x, 13, 1, 15, '#0e364d', s);
    px(ctx, x + 2, 15, 4, 2, '#2d82a0', s);
  }
  // 黄金踢脚线
  px(ctx, 0, 28, 32, 3, '#f0c45c', s);
  px(ctx, 0, 28, 32, 1, '#fff0b2', s);
  px(ctx, 0, 31, 32, 1, INK_BLUE, s);
}

function paintPalacePillar(ctx: CanvasRenderingContext2D): void {
  const s = 2;
  paintPalaceFloor(ctx);
  pxEllipse(ctx, 16, 28, 10, 3, 'rgba(10,36,44,0.42)', s);
  // 柱身黄金圆柱像素
  px(ctx, 9, 4, 14, 24, INK_WOOD, s);
  px(ctx, 10, 4, 12, 24, '#c98e26', s);
  px(ctx, 11, 4, 4, 24, '#f5ce66', s);
  px(ctx, 12, 4, 2, 24, '#fff2b2', s);
  px(ctx, 19, 4, 3, 24, '#8f5b14', s);
  // 盘柱红龙纹
  pxLine(ctx, 11, 22, 20, 17, '#c93828', 2, s);
  pxLine(ctx, 20, 17, 11, 11, '#c93828', 2, s);
  pxDot(ctx, 14, 14, '#ff9c6e', s);
  // 柱顶与底座
  pxBox(ctx, 6, 2, 20, 5, INK_WOOD, '#f0c45c', '#fff2b2', '#9e6216', s);
  pxBox(ctx, 6, 25, 20, 5, INK_WOOD, '#f0c45c', '#fff2b2', '#9e6216', s);
}

function paintVortex(ctx: CanvasRenderingContext2D, frame: number): void {
  const s = 2;
  paintWater(ctx, frame, false);
  pxEllipse(ctx, 16, 16, 13, 13, '#104e85', s);
  pxEllipse(ctx, 16, 16, 9, 9, '#092d5c', s);
  pxEllipse(ctx, 16, 16, 4.5, 4.5, '#041638', s);

  const f = frame & 3;
  for (let arm = 0; arm < 4; arm++) {
    const ang = arm * (Math.PI / 2) + f * 0.45;
    for (let r = 3; r <= 12; r += 2) {
      const a = ang + r * 0.14;
      const vx = Math.round(16 + Math.cos(a) * r);
      const vy = Math.round(16 + Math.sin(a) * r);
      px(ctx, vx, vy, 2, 2, r < 7 ? '#d8fbff' : '#6fe4ff', s);
    }
  }
  pxSparkle(ctx, 16, 16, '#8aefff', s);
}

function paintGate(ctx: CanvasRenderingContext2D): void {
  const s = 2;
  paintStone(ctx, 0);
  // 朱红牌坊双柱
  pxBox(ctx, 3, 10, 5, 21, INK_RED, '#c93e2c', '#f0785a', '#7d1c14', s);
  pxBox(ctx, 24, 10, 5, 21, INK_RED, '#c93e2c', '#f0785a', '#7d1c14', s);
  // 温暖发光拱门
  px(ctx, 8, 12, 16, 18, 'rgba(255,244,180,0.45)', s);
  // 飞檐屋顶与金匾
  px(ctx, 1, 6, 30, 5, INK_RED, s);
  px(ctx, 2, 7, 28, 3, '#d95432', s);
  px(ctx, 4, 4, 24, 3, '#c93e2c', s);
  px(ctx, 2, 6, 28, 1, '#f09260', s);
  pxBox(ctx, 9, 8, 14, 6, INK_WOOD, '#f5c85c', '#fff2b2', '#a87018', s);
  px(ctx, 12, 10, 8, 2, '#6b1a12', s);
}

function paintDoor(ctx: CanvasRenderingContext2D): void {
  const s = 2;
  paintPalaceFloor(ctx);
  pxBox(ctx, 4, 4, 24, 26, INK_WOOD, '#f0c45c', '#fff2b2', '#9e6216', s);
  pxBox(ctx, 8, 8, 16, 22, INK_BLUE, '#4ad2eb', '#c8fbff', '#166ea0', s);
  pxSparkle(ctx, 16, 17, '#ffffff', s);
}

// ================================================================
// 32×32 (@2x = 64×64) 自动拼接边缘与投影（无缝过渡草地/沙滩/水面）
// ================================================================

function paintGrassEdge(ctx: CanvasRenderingContext2D, side: 'n' | 's' | 'e' | 'w'): void {
  const s = 2;
  const jag = [3, 4, 2, 5, 3, 2, 4, 3, 5, 2, 3, 4, 2, 4, 3, 2];
  for (let i = 0; i < 16; i++) {
    const pos = i * 2;
    const len = jag[i];
    if (side === 'n') {
      px(ctx, pos, len, 2, 1, 'rgba(62,36,16,0.28)', s);
      px(ctx, pos, 0, 2, len, '#62a332', s);
      px(ctx, pos, len - 1, 2, 1, '#498225', s);
      if (i % 2 === 0) pxDot(ctx, pos, 0, '#8dcf4a', s);
    } else if (side === 's') {
      px(ctx, pos, 32 - len, 2, len, '#62a332', s);
      px(ctx, pos, 32 - len, 2, 1, '#98db50', s);
    } else if (side === 'w') {
      px(ctx, len, pos, 1, 2, 'rgba(62,36,16,0.24)', s);
      px(ctx, 0, pos, len, 2, '#62a332', s);
      px(ctx, len - 1, pos, 1, 2, '#498225', s);
    } else {
      px(ctx, 32 - len, pos, len, 2, '#62a332', s);
      px(ctx, 32 - len, pos, 1, 2, '#98db50', s);
    }
  }
}

function paintShoreEdge(ctx: CanvasRenderingContext2D, side: 'n' | 's' | 'e' | 'w', frame: number): void {
  const s = 2;
  const f = frame & 3;
  const waveShift = (f === 1 || f === 2) ? 1 : 0;
  for (let i = 0; i < 16; i++) {
    const pos = i * 2;
    const wobble = ((i + f) % 3 === 0 ? 1 : 0) + waveShift;
    const sandW = 2 + (i % 2);
    const foamW = 1 + wobble;
    if (side === 'n') {
      px(ctx, pos, 0, 2, sandW, '#d9ab5b', s);
      px(ctx, pos, sandW, 2, foamW, '#fffdf0', s);
      px(ctx, pos, sandW + foamW, 2, 1, '#9ce8ff', s);
    } else if (side === 's') {
      px(ctx, pos, 32 - sandW, 2, sandW, '#d9ab5b', s);
      px(ctx, pos, 32 - sandW - foamW, 2, foamW, '#fffdf0', s);
    } else if (side === 'w') {
      px(ctx, 0, pos, sandW, 2, '#d9ab5b', s);
      px(ctx, sandW, pos, foamW, 2, '#fffdf0', s);
      px(ctx, sandW + foamW, pos, 1, 2, '#9ce8ff', s);
    } else {
      px(ctx, 32 - sandW, pos, sandW, 2, '#d9ab5b', s);
      px(ctx, 32 - sandW - foamW, pos, foamW, 2, '#fffdf0', s);
    }
  }
}

function paintCastShadow(ctx: CanvasRenderingContext2D): void {
  const s = 2;
  px(ctx, 0, 0, 32, 3, 'rgba(42,24,10,0.28)', s);
  for (let x = 0; x < 32; x += 2) {
    px(ctx, x, 3, 1, 1, 'rgba(42,24,10,0.22)', s);
    px(ctx, x + 1, 4, 1, 1, 'rgba(42,24,10,0.14)', s);
  }
}

// ================================================================
// 32×32 (@2x = 64×64) 宝箱与木船
// ================================================================

function paintChest(ctx: CanvasRenderingContext2D, open: boolean): void {
  const s = 2;
  pxEllipse(ctx, 16, 27, 11, 3, 'rgba(42,20,8,0.34)', s);
  pxBox(ctx, 5, 14, 22, 13, INK_WOOD, '#a8642e', '#cc8442', '#6e3814', s);
  // 铜金箍带
  px(ctx, 8, 15, 2, 11, '#f0c050', s);
  px(ctx, 22, 15, 2, 11, '#f0c050', s);
  if (open) {
    pxBox(ctx, 5, 6, 22, 9, INK_WOOD, '#7d441b', '#a8642e', '#4f280e', s);
    px(ctx, 7, 12, 18, 5, '#ffe88a', s);
    px(ctx, 8, 13, 16, 3, '#fff9d6', s);
    pxSparkle(ctx, 16, 10, '#ffe878', s);
    pxSparkle(ctx, 11, 13, '#8aefff', s);
  } else {
    pxBox(ctx, 4, 8, 24, 9, INK_WOOD, '#c47b38', '#e69f52', '#82461b', s);
    px(ctx, 8, 9, 2, 8, '#f0c050', s);
    px(ctx, 22, 9, 2, 8, '#f0c050', s);
    pxBox(ctx, 13, 14, 6, 6, INK_WOOD, '#ffe07d', '#fff6c2', '#b88218', s);
    pxDot(ctx, 15, 16, INK_WOOD, s);
    pxDot(ctx, 16, 16, INK_WOOD, s);
    pxDot(ctx, 15, 17, INK_WOOD, s);
    pxSparkle(ctx, 10, 11, '#fff8c8', s);
  }
}

function paintBoat(ctx: CanvasRenderingContext2D): void {
  const s = 2;
  pxEllipse(ctx, 16, 27, 13, 3, 'rgba(18,54,82,0.32)', s);
  px(ctx, 4, 26, 24, 1, '#e8fbff', s);
  // 橡木船体
  pxBox(ctx, 3, 19, 26, 6, INK_WOOD, '#9e5d28', '#c98242', '#663612', s);
  px(ctx, 5, 25, 22, 2, INK_WOOD, s);
  px(ctx, 6, 24, 20, 2, '#663612', s);
  px(ctx, 4, 21, 24, 1, '#f0c45c', s);
  // 桅杆与奶油帆布
  px(ctx, 13, 3, 2, 16, '#5e3214', s);
  pxBox(ctx, 15, 4, 11, 13, INK_WOOD, '#fbf0d4', '#fffcf0', '#d9c096', s);
  // 红日徽纹
  pxEllipse(ctx, 20, 10, 2.2, 2.2, '#d9442e', s);
  // 帆顶三角彩旗
  px(ctx, 8, 4, 5, 3, '#d9442e', s);
  px(ctx, 6, 5, 2, 1, '#d9442e', s);
}

// ================================================================
// 32×40 (@2x = 64×80) 星露谷比例 Q版主角与 NPC
// ================================================================

function paintChibi(
  ctx: CanvasRenderingContext2D,
  opts: {
    dir: Dir;
    step: number;
    robeTop: string;
    robeBot: string;
    accent: string;
    hair: string;
    hairHi: string;
    skin?: string;
    skinSh?: string;
    isNezha?: boolean;
    hat?: 'elder' | 'inn' | 'merchant' | 'smith' | 'longnv' | 'villager' | 'aobing' | 'longwang';
  },
): void {
  const s = 2;
  const { dir, step, robeTop, robeBot, accent, hair, hairHi, skin = '#fbd4b0', skinSh = '#e0a97e', isNezha, hat } = opts;
  const f = step & 1;
  const bob = f ? -1 : 0;

  // 柔和地面脚影
  pxEllipse(ctx, 16, 37, 7.5, 2.2, 'rgba(36,18,6,0.34)', s);

  ctx.save();
  ctx.translate(0, bob * s);
  if (dir === 'right') {
    ctx.translate(32 * s, 0);
    ctx.scale(-1, 1);
  }

  // 哪吒身后混天绫红绸
  if (isNezha) {
    pxLine(ctx, 9, 24, 4, f ? 21 : 27, '#d93828', 2, s);
    pxLine(ctx, 23, 24, 28, f ? 27 : 21, '#d93828', 2, s);
    pxDot(ctx, 5, f ? 21 : 26, '#ffb866', s);
    pxDot(ctx, 27, f ? 26 : 21, '#ffb866', s);
  }

  // 双靴
  const lY = dir === 'left' || dir === 'right' ? (f ? 32 : 34) : (f ? 33 : 34);
  const rY = dir === 'left' || dir === 'right' ? (f ? 34 : 32) : (f ? 34 : 33);
  pxBox(ctx, 10, lY, 5, 4, INK_WOOD, isNezha ? '#d93c28' : '#5e3820', isNezha ? '#ff7a5c' : '#8c5a32', null, s);
  pxBox(ctx, 17, rY, 5, 4, INK_WOOD, isNezha ? '#d93c28' : '#5e3820', isNezha ? '#ff7a5c' : '#8c5a32', null, s);

  // 身体袍服
  pxBox(ctx, 9, 22, 14, 12, INK_WOOD, robeTop, robeTop, robeBot, s);
  px(ctx, 10, 28, 12, 5, robeBot, s);
  px(ctx, 10, 27, 12, 2, accent, s); // 腰带
  if (isNezha) {
    // 莲花肚兜 + 翠绿荷叶裙 + 乾坤圈
    px(ctx, 11, 22, 10, 2, '#f5c542', s);
    px(ctx, 10, 29, 12, 4, '#3fa84e', s);
    px(ctx, 10, 32, 12, 1, '#267332', s);
    pxDot(ctx, 15, 25, '#ffe07d', s);
    pxDot(ctx, 16, 25, '#ffe07d', s);
  }

  // 双手
  pxBox(ctx, 7, 24, 3, 5, INK_WOOD, skin, skin, skinSh, s);
  pxBox(ctx, 22, 24, 3, 5, INK_WOOD, skin, skin, skinSh, s);

  // 手持道具
  if (hat === 'elder') {
    px(ctx, 5, 16, 2, 21, '#78441e', s);
    pxBox(ctx, 4, 14, 4, 4, INK_WOOD, '#f5c542', '#fff2b2', '#b87e18', s);
  } else if (hat === 'smith') {
    px(ctx, 24, 19, 2, 10, '#6e421e', s);
    pxBox(ctx, 21, 16, 7, 4, '#2f3644', '#8e9eb0', '#d0dce8', '#525f70', s);
  }

  // 头部（星露谷大头可爱比例）
  pxShadedOval(ctx, 16, 14, 8, 7.5, INK_WOOD, skinSh, skin, '#ffe6cc', s);

  // 头发
  if (dir === 'up') {
    pxShadedOval(ctx, 16, 13, 8.6, 8, INK_WOOD, hair, hair, hairHi, s);
  } else {
    pxEllipseOutline(ctx, 16, 10, 8.6, 5.2, INK_WOOD, hair, s);
    px(ctx, 8, 10, 3, 5, hair, s);
    px(ctx, 21, 10, 3, 5, hair, s);
    px(ctx, 11, 6, 10, 2, hairHi, s);
    px(ctx, 10, 10, 12, 2, hair, s);
  }

  // 哪吒标志性双髻 + 红绸发绳
  if (isNezha) {
    pxShadedOval(ctx, 8, 6, 3.6, 3.6, INK_WOOD, '#1c182a', hair, hairHi, s);
    pxShadedOval(ctx, 24, 6, 3.6, 3.6, INK_WOOD, '#1c182a', hair, hairHi, s);
    px(ctx, 9, 8, 3, 2, '#e83e2f', s);
    px(ctx, 20, 8, 3, 2, '#e83e2f', s);
  }

  // 角色特色头饰
  if (hat === 'elder') {
    pxEllipseOutline(ctx, 16, 6, 5.5, 2.8, '#6e7c8c', '#f0f5fa', s);
  } else if (hat === 'inn') {
    pxBox(ctx, 9, 3, 14, 5, INK_WOOD, '#3b4a62', '#62789a', '#242e40', s);
    px(ctx, 14, 4, 4, 2, '#f5c542', s);
  } else if (hat === 'merchant') {
    pxEllipseOutline(ctx, 16, 5, 6.5, 2.8, INK_BLUE, '#2e7ba8', s);
    pxDot(ctx, 15, 4, '#f5c542', s);
    pxDot(ctx, 16, 4, '#fff0a0', s);
  } else if (hat === 'villager') {
    // 暖金斗笠草帽
    px(ctx, 5, 7, 22, 3, '#d9a446', s);
    px(ctx, 8, 4, 16, 4, '#f0c86e', s);
    px(ctx, 12, 2, 8, 2, '#fae29c', s);
    px(ctx, 5, 10, 22, 1, INK_WOOD, s);
  } else if (hat === 'longnv') {
    pxLine(ctx, 10, 6, 7, 2, '#7fe7ff', 2, s);
    pxLine(ctx, 22, 6, 25, 2, '#7fe7ff', 2, s);
    px(ctx, 14, 6, 4, 2, '#ff8cb2', s);
  } else if (hat === 'aobing') {
    pxLine(ctx, 10, 6, 7, 1, '#a8f2ff', 2, s);
    pxLine(ctx, 22, 6, 25, 1, '#a8f2ff', 2, s);
  } else if (hat === 'longwang') {
    pxLine(ctx, 10, 6, 6, 1, '#ffd95c', 2, s);
    pxLine(ctx, 22, 6, 26, 1, '#ffd95c', 2, s);
    pxBox(ctx, 11, 2, 10, 5, INK_WOOD, '#f5c542', '#fff2b2', '#a87014', s);
  }

  // 五官
  if (dir !== 'up') {
    const drawEye = (ex: number, ey: number) => {
      px(ctx, ex, ey, 2, 3, '#fffdf5', s);
      px(ctx, ex, ey + 1, 2, 2, hat === 'longwang' ? '#d98a18' : INK_WOOD, s);
      pxDot(ctx, ex, ey, '#ffffff', s);
    };
    if (dir === 'left') {
      drawEye(11, 14);
      pxDot(ctx, 10, 17, '#f0948c', s);
    } else {
      drawEye(12, 14);
      drawEye(18, 14);
      // 温暖腮红
      pxDot(ctx, 10, 17, '#f0948c', s);
      pxDot(ctx, 21, 17, '#f0948c', s);
    }
    if (isNezha) {
      pxDot(ctx, dir === 'left' ? 11 : 15, 12, '#e83e2f', s);
    }
    if (hat === 'elder') {
      pxEllipseOutline(ctx, 16, 20, 4.5, 3.8, '#8a9aad', '#f4f8fc', s);
    } else {
      px(ctx, dir === 'left' ? 11 : 15, 18, 2, 1, '#a84438', s);
    }
  }

  ctx.restore();
}

// ================================================================
// 64×64 (@2x = 128×128) 星露谷温暖田园像素肖像（全部 9 人）
// ================================================================

function paintPortrait(ctx: CanvasRenderingContext2D, name: string): void {
  const s = 2;
  const cfgs: Record<string, {
    bg1: string; bg2: string; hair: string; hairHi: string; skin: string; skinSh: string;
    robe1: string; robe2: string; accent: string; eye: string; outline: string;
    buns?: boolean; horns?: string; crown?: boolean; beard?: boolean; mark?: boolean;
  }> = {
    nezha: {
      bg1: '#fce6b8', bg2: '#f2ba7e', hair: '#2e2438', hairHi: '#5a4468', skin: '#fdd7b4', skinSh: '#e0a57c',
      robe1: '#e04230', robe2: '#a82218', accent: '#f5c542', eye: '#3b1e16', outline: INK_RED, buns: true, mark: true,
    },
    longnv: {
      bg1: '#d4f2f7', bg2: '#8ecde0', hair: '#2472b5', hairHi: '#62b8f0', skin: '#fde2cc', skinSh: '#e0b08a',
      robe1: '#52d1ed', robe2: '#2482a8', accent: '#ffe48a', eye: '#184e78', outline: INK_BLUE, horns: '#a8f4ff',
    },
    elder: {
      bg1: '#e8f0d4', bg2: '#b8cc92', hair: '#f2f5f8', hairHi: '#ffffff', skin: '#efc098', skinSh: '#cf966c',
      robe1: '#4aa854', robe2: '#286e34', accent: '#f5c542', eye: '#3b2414', outline: INK_GREEN, beard: true,
    },
    innkeeper: {
      bg1: '#fce2c4', bg2: '#e8ae78', hair: '#4a2e20', hairHi: '#7d5038', skin: '#f5c8a2', skinSh: '#d49a70',
      robe1: '#d95436', robe2: '#962c1c', accent: '#faecc8', eye: '#3b2012', outline: INK_WOOD,
    },
    merchant: {
      bg1: '#dcf0f0', bg2: '#9ec8c8', hair: '#303848', hairHi: '#58667e', skin: '#f5c8a2', skinSh: '#d49a70',
      robe1: '#2e90b0', robe2: '#1a5a75', accent: '#f5c542', eye: '#2a221c', outline: INK_BLUE,
    },
    blacksmith: {
      bg1: '#f5d4b8', bg2: '#cf946a', hair: '#36221c', hairHi: '#664234', skin: '#e8b088', skinSh: '#c4865e',
      robe1: '#6e7a8c', robe2: '#3f4858', accent: '#f08238', eye: '#2e1c14', outline: INK_WOOD,
    },
    villager: {
      bg1: '#f2ecd2', bg2: '#d4c28e', hair: '#543a24', hairHi: '#8a623c', skin: '#f2c49c', skinSh: '#cf966c',
      robe1: '#a8703a', robe2: '#6e421c', accent: '#f0c86e', eye: '#3b2212', outline: INK_WOOD,
    },
    aobing: {
      bg1: '#d6ecfa', bg2: '#8dbce8', hair: '#42a4e8', hairHi: '#9ad8ff', skin: '#fae0cb', skinSh: '#d8ab8a',
      robe1: '#3b82d6', robe2: '#1a4282', accent: '#c4f2ff', eye: '#1854a8', outline: INK_BLUE, horns: '#b8f6ff',
    },
    longwang: {
      bg1: '#faecc2', bg2: '#e0ad58', hair: '#1d6cb8', hairHi: '#62b4f0', skin: '#3b92d4', skinSh: '#1c568c',
      robe1: '#d93c28', robe2: '#821c14', accent: '#f5c542', eye: '#ffe66e', outline: INK_WOOD, horns: '#ffd95c', crown: true,
    },
  };
  const c = cfgs[name] ?? cfgs.villager;

  // 温暖明亮田园底色 + 像素棋盘纹理过渡
  px(ctx, 0, 0, 64, 64, c.bg1, s);
  px(ctx, 0, 42, 64, 22, c.bg2, s);
  for (let x = 0; x < 64; x += 2) {
    pxDot(ctx, x, 41, c.bg2, s);
    pxDot(ctx, x + 1, 40, c.bg2, s);
  }
  // 角落像素小装饰光点
  pxSparkle(ctx, 9, 10, '#fff9e6', s);
  pxDot(ctx, 54, 14, '#fff9e6', s);

  // 双肩衣袍
  pxEllipseOutline(ctx, 32, 62, 24, 18, c.outline, c.robe2, s);
  pxEllipse(ctx, 32, 60, 21, 16, c.robe1, s);
  // 交领暖金饰边
  pxLine(ctx, 21, 46, 32, 58, c.accent, 3, s);
  pxLine(ctx, 43, 46, 32, 58, c.accent, 3, s);

  // 颈部
  pxBox(ctx, 27, 40, 10, 9, c.outline, c.skinSh, c.skin, null, s);

  // 龙角
  if (c.horns) {
    pxLine(ctx, 18, 17, 10, 4, c.outline, 4, s);
    pxLine(ctx, 18, 17, 10, 4, c.horns, 2, s);
    pxLine(ctx, 46, 17, 54, 4, c.outline, 4, s);
    pxLine(ctx, 46, 17, 54, 4, c.horns, 2, s);
  }

  // 龙女垂发鬓角
  if (name === 'longnv') {
    pxShadedOval(ctx, 15, 36, 5, 11, INK_BLUE, '#164c80', c.hair, c.hairHi, s);
    pxShadedOval(ctx, 49, 36, 5, 11, INK_BLUE, '#164c80', c.hair, c.hairHi, s);
    pxBox(ctx, 13, 41, 4, 4, INK_BLUE, '#7fe7ff', '#e0fcff', null, s);
    pxBox(ctx, 47, 41, 4, 4, INK_BLUE, '#7fe7ff', '#e0fcff', null, s);
  }

  // 哪吒双髻
  if (c.buns) {
    pxShadedOval(ctx, 14, 13, 8, 8, c.outline, '#1a1220', c.hair, c.hairHi, s);
    pxShadedOval(ctx, 50, 13, 8, 8, c.outline, '#1a1220', c.hair, c.hairHi, s);
    px(ctx, 16, 18, 7, 3, '#e83e2f', s);
    px(ctx, 41, 18, 7, 3, '#e83e2f', s);
  }

  // 后发 + 脸庞
  pxShadedOval(ctx, 32, 27, 18, 17, c.outline, c.hair, c.hair, c.hairHi, s);
  pxShadedOval(ctx, 32, 30, 14.5, 14.5, c.outline, c.skinSh, c.skin, name === 'longwang' ? '#62bcf5' : '#ffe8d2', s);

  // 前刘海（层次像素）
  pxEllipse(ctx, 32, 18, 15, 7, c.hair, s);
  px(ctx, 17, 19, 6, 8, c.hair, s);
  px(ctx, 41, 19, 6, 8, c.hair, s);
  px(ctx, 21, 13, 22, 3, c.hairHi, s);
  px(ctx, 27, 19, 10, 4, c.hair, s);
  px(ctx, 29, 23, 6, 2, c.hair, s);

  if (c.crown) {
    pxBox(ctx, 19, 7, 26, 9, INK_WOOD, '#f5c542', '#fff4b8', '#a87014', s);
    pxBox(ctx, 30, 9, 4, 4, INK_RED, '#e84430', '#ff8c70', null, s);
  }

  // 明亮星露谷像素双眼
  const drawEye = (ex: number, ey: number) => {
    px(ctx, ex, ey, 7, 7, '#fffdf5', s);
    px(ctx, ex, ey - 1, 7, 1, c.outline, s);
    px(ctx, ex + 1, ey + 1, 5, 5, c.eye, s);
    px(ctx, ex + 1, ey + 1, 2, 2, '#ffffff', s);
    pxDot(ctx, ex + 4, ey + 4, '#ffffff', s);
  };
  drawEye(22, 27);
  drawEye(35, 27);

  // 眉毛
  const browCol = name === 'elder' ? '#d4dce6' : c.hair;
  if (name === 'aobing' || name === 'longwang') {
    pxLine(ctx, 21, 23, 29, 25, browCol, 2, s);
    pxLine(ctx, 43, 23, 35, 25, browCol, 2, s);
  } else {
    px(ctx, 21, 23, 8, 2, browCol, s);
    px(ctx, 35, 23, 8, 2, browCol, s);
  }

  // 温暖腮红
  if (name !== 'longwang' && name !== 'elder') {
    px(ctx, 19, 34, 4, 2, 'rgba(238,118,108,0.45)', s);
    px(ctx, 41, 34, 4, 2, 'rgba(238,118,108,0.45)', s);
  }

  if (c.mark) {
    px(ctx, 31, 22, 2, 3, '#e83628', s);
    pxDot(ctx, 30, 23, '#e83628', s);
    pxDot(ctx, 33, 23, '#e83628', s);
  }

  if (name === 'longwang') {
    pxLine(ctx, 24, 37, 11, 50, '#ffd95c', 3, s);
    pxLine(ctx, 40, 37, 53, 50, '#ffd95c', 3, s);
  }

  if (c.beard) {
    pxShadedOval(ctx, 32, 44, 10, 10, '#8a9aad', '#d0dce8', '#f0f5fa', '#ffffff', s);
  } else {
    px(ctx, 29, 37, 6, 1, '#a84438', s);
    pxDot(ctx, 28, 36, '#a84438', s);
    pxDot(ctx, 35, 36, '#a84438', s);
  }
}

// ================================================================
// 16×16 (@2x = 32×32) 星露谷道具小图标（ASCII 逐像素精细绘）
// ================================================================

function paintIcon(ctx: CanvasRenderingContext2D, name: string): void {
  const s = 2;
  if (name === 'weapon') {
    pxGrid(ctx, 0, 0, [
      '............OO..',
      '...........OFO..',
      '..........OFWO..',
      '.........OFWO...',
      '........OOFWO...',
      '.......OGOOFO...',
      '......OGHO..O...',
      '.....OGHO.......',
      '....OGHO........',
      '...OGHO.........',
      '..OGHO..........',
      '.OGHO...........',
      '.OHO............',
      '..O.............',
      '................',
      '................',
    ], { O: INK_WOOD, F: '#ff7030', W: '#fff2a0', G: '#a86228', H: '#6e3814' }, s);
  } else if (name === 'armor') {
    pxGrid(ctx, 0, 0, [
      '................',
      '..OOO......OOO..',
      '.ORRROOOOOORRRO.',
      '.ORGGGRRRRGGGRO.',
      '..OORRRRRRRRRO..',
      '...ORGGGGGGRO...',
      '...ORGRYYRGRO...',
      '...ORGRYYRGRO...',
      '...ORRRRRRRRO...',
      '...ORGGGGGGR0...',
      '...ORRRRRRRRO...',
      '...OORRRRRROO...',
      '....OYYYYYYO....',
      '.....OOOOOO.....',
      '................',
      '................',
    ], { O: INK_RED, R: '#de4430', G: '#f5c542', Y: '#fff0a0', '0': INK_RED }, s);
  } else if (name === 'shoes') {
    pxGrid(ctx, 0, 0, [
      '................',
      '.....OOOOOO.....',
      '...OOFYYYYFOO...',
      '..OFYYOOOOYYFO..',
      '..OYO..OO..OYO..',
      '.OFY...OO...YFO.',
      '.OYO..OYYO..OYO.',
      '.OYOOOYWWYOOOYO.',
      '.OYO..OYYO..OYO.',
      '.OFY...OO...YFO.',
      '..OYO..OO..OYO..',
      '..OFYYOOOOYYFO..',
      '...OOFYYYYFOO...',
      '.....OOOOOO.....',
      '................',
      '................',
    ], { O: INK_RED, F: '#f2782e', Y: '#ffd852', W: '#fffbe0' }, s);
  } else if (name === 'potion') {
    pxGrid(ctx, 0, 0, [
      '................',
      '......OOOO......',
      '.....OCCCCO.....',
      '......ODDO......',
      '......OWWO......',
      '....OOOLLOOO....',
      '...OLWLLLLGGO...',
      '..OLWLLLLLLGGO..',
      '..OLWLLLLLLGGO..',
      '..OLLLLLLLLGGO..',
      '..OLLLLLLLLGGO..',
      '...OGGGGGGGGO...',
      '....OOGGGGOO....',
      '......OOOO......',
      '................',
      '................',
    ], { O: INK_WOOD, C: '#cfa062', D: '#8c5a2c', W: '#e6fff0', L: '#58d46e', G: '#268a3e' }, s);
  } else if (name === 'treasure') {
    pxGrid(ctx, 0, 0, [
      '................',
      '.....OOOOOO.....',
      '...OOBWWWWBOO...',
      '..OBWWBBBBBBBO..',
      '..OWWBBBBBBBBO..',
      '.OOBBBCCCCBBBOO.',
      '.OBBBCCCCCCBBBO.',
      '.OBBBCCCCCCBBBO.',
      '.OBBBCCCCBBBBBO.',
      '.OOBBBBBBBDDDOO.',
      '..OBBBBBDDDDDO..',
      '..OBBDDDDDDDDO..',
      '...OODDDDDDOO...',
      '.....OOOOOO.....',
      '................',
      '................',
    ], { O: INK_BLUE, B: '#4ad2eb', W: '#f0fdff', C: '#8af2ff', D: '#1d6aa8' }, s);
  } else {
    pxGrid(ctx, 0, 0, [
      '................',
      '.....OOOOOO.....',
      '...OOYYYYYYOO...',
      '..OYYWWWWWWYYO..',
      '..OYWYYYYYYDYO..',
      '.OOYWWOOOOYYDOO.',
      '.OYYYYO..OYYDDO.',
      '.OYYYYO..OYYDDO.',
      '.OYYYYOOOOYYDDO.',
      '.OOYYYYYYYYDDOO.',
      '..OYYYYYYYYDDO..',
      '..OODDDDDDDDOO..',
      '...OODDDDDDOO...',
      '.....OOOOOO.....',
      '................',
      '................',
    ], { O: INK_WOOD, Y: '#f5c542', W: '#fff5b8', D: '#b87a14' }, s);
  }
}

// ================================================================
// 48×48 (@4x = 192×192) 杂兵 & 64×64 (@4x = 256×256) Boss 纯像素立绘
// ================================================================

function paintHaizu(ctx: CanvasRenderingContext2D): void {
  const s = 4;
  // 钢叉
  pxLine(ctx, 38, 6, 36, 44, INK_WOOD, 2, s);
  pxLine(ctx, 38, 3, 38, 12, '#d8e8f5', 1, s);
  px(ctx, 34, 6, 9, 2, '#d8e8f5', s);
  px(ctx, 34, 3, 2, 5, '#d8e8f5', s);
  px(ctx, 41, 3, 2, 5, '#d8e8f5', s);

  // 双腿
  pxBox(ctx, 15, 34, 7, 10, INK_GREEN, '#3fa858', '#68d47a', '#1f6e34', s);
  pxBox(ctx, 26, 34, 7, 10, INK_GREEN, '#3fa858', '#68d47a', '#1f6e34', s);
  // 躯干与青铜甲
  pxShadedOval(ctx, 24, 29, 11, 9, INK_GREEN, '#24753a', '#4cb864', '#84e08a', s);
  pxBox(ctx, 16, 25, 16, 8, INK_WOOD, '#d9a44a', '#fae096', '#8c5e1c', s);
  // 臂膀
  pxShadedOval(ctx, 11, 28, 3.8, 6, INK_GREEN, '#24753a', '#4cb864', '#84e08a', s);
  pxShadedOval(ctx, 36, 26, 3.8, 5.5, INK_GREEN, '#24753a', '#4cb864', '#84e08a', s);
  // 鱼人头与背鳍
  px(ctx, 22, 4, 4, 6, '#3b964c', s);
  px(ctx, 23, 3, 2, 2, '#86de6e', s);
  pxShadedOval(ctx, 24, 17, 9, 7.5, INK_GREEN, '#287a3c', '#58c96e', '#94eb94', s);
  // 凶目与利齿
  pxBox(ctx, 18, 15, 4, 3, INK_WOOD, '#ffe45c', '#fff6b8', null, s);
  pxBox(ctx, 26, 15, 4, 3, INK_WOOD, '#ffe45c', '#fff6b8', null, s);
  pxDot(ctx, 19, 16, INK_WOOD, s);
  pxDot(ctx, 27, 16, INK_WOOD, s);
  px(ctx, 20, 21, 8, 2, INK_WOOD, s);
  pxDot(ctx, 21, 21, '#fffdf5', s);
  pxDot(ctx, 26, 21, '#fffdf5', s);
}

function paintXiejiang(ctx: CanvasRenderingContext2D): void {
  const s = 4;
  // 蟹足
  for (const dir of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      pxLine(ctx, 24 + dir * 10, 29 + i * 3, 24 + dir * (18 + i), 34 + i * 3, INK_RED, 2, s);
      pxLine(ctx, 24 + dir * (18 + i), 34 + i * 3, 24 + dir * (16 + i * 2), 43, '#b83220', 2, s);
    }
  }
  // 巨螯
  for (const dir of [-1, 1]) {
    const cx = 24 + dir * 14;
    pxShadedOval(ctx, cx, 19, 7, 8, INK_RED, '#a82218', '#ed583c', '#ff9675', s);
    px(ctx, cx - dir * 1, 12, 3, 6, INK_RED, s);
  }
  // 甲壳
  pxShadedOval(ctx, 24, 28, 13, 10, INK_RED, '#961e16', '#f05a3e', '#ff9e7d', s);
  pxBox(ctx, 16, 28, 16, 7, INK_WOOD, '#f5c85c', '#fff2b2', '#b87a14', s);
  // 眼柄
  pxLine(ctx, 19, 19, 18, 13, '#b83220', 2, s);
  pxLine(ctx, 29, 19, 30, 13, '#b83220', 2, s);
  pxBox(ctx, 16, 10, 4, 4, INK_RED, '#fff6c2', '#ffffff', null, s);
  pxBox(ctx, 28, 10, 4, 4, INK_RED, '#fff6c2', '#ffffff', null, s);
  pxDot(ctx, 18, 12, INK_WOOD, s);
  pxDot(ctx, 29, 12, INK_WOOD, s);
}

function paintYecha(ctx: CanvasRenderingContext2D): void {
  const s = 4;
  // 月牙钢叉
  pxLine(ctx, 40, 5, 37, 44, INK_WOOD, 2, s);
  px(ctx, 37, 4, 7, 2, '#f5c85c', s);
  px(ctx, 39, 2, 2, 8, '#fff0a0', s);
  // 烈焰红发与双角
  pxShadedOval(ctx, 22, 13, 10, 8, INK_RED, '#961c14', '#e84430', '#ff8c66', s);
  pxLine(ctx, 15, 11, 11, 3, '#f5e6c4', 2, s);
  pxLine(ctx, 29, 11, 33, 3, '#f5e6c4', 2, s);
  // 身体
  pxBox(ctx, 15, 33, 6, 11, INK_BLUE, '#2b6cb0', '#589ce0', '#163d6e', s);
  pxBox(ctx, 24, 33, 6, 11, INK_BLUE, '#2b6cb0', '#589ce0', '#163d6e', s);
  pxShadedOval(ctx, 22, 28, 10, 8, INK_BLUE, '#1a4c8c', '#3c86d4', '#72b4f2', s);
  pxBox(ctx, 14, 31, 16, 4, INK_WOOD, '#f5c542', '#fff0a0', '#a87014', s);
  // 面庞与獠牙
  pxShadedOval(ctx, 22, 18, 8, 6.5, INK_BLUE, '#1e5498', '#4a94e0', '#84c4ff', s);
  px(ctx, 17, 16, 4, 2, '#ffe45c', s);
  px(ctx, 24, 16, 4, 2, '#ffe45c', s);
  pxDot(ctx, 18, 17, INK_WOOD, s);
  pxDot(ctx, 25, 17, INK_WOOD, s);
  pxDot(ctx, 18, 22, '#fffdf5', s);
  pxDot(ctx, 26, 22, '#fffdf5', s);
}

function paintGuibing(ctx: CanvasRenderingContext2D): void {
  const s = 4;
  // 重型金边龟甲盾
  pxShadedOval(ctx, 24, 26, 15, 13, INK_GREEN, '#1f5e32', '#3c9c52', '#7ad16e', s);
  pxEllipseOutline(ctx, 24, 26, 10, 8, '#f5c542', '#2d8244', s);
  px(ctx, 23, 18, 2, 16, '#f5c542', s);
  px(ctx, 14, 25, 20, 2, '#f5c542', s);
  // 长枪
  pxLine(ctx, 41, 6, 39, 44, INK_WOOD, 2, s);
  px(ctx, 39, 2, 4, 7, '#dce8f5', s);
  px(ctx, 40, 1, 2, 2, '#ffffff', s);
  // 龟足与头盔
  pxBox(ctx, 13, 36, 7, 8, INK_GREEN, '#4fb868', '#84e08a', '#24753a', s);
  pxBox(ctx, 28, 36, 7, 8, INK_GREEN, '#4fb868', '#84e08a', '#24753a', s);
  pxShadedOval(ctx, 24, 17, 7, 6.5, INK_GREEN, '#2d8244', '#5cc96e', '#94eb94', s);
  pxBox(ctx, 17, 10, 14, 5, INK_WOOD, '#f5c85c', '#fff2b2', '#b87a14', s);
  px(ctx, 20, 16, 3, 2, '#fff5c2', s);
  px(ctx, 25, 16, 3, 2, '#fff5c2', s);
  pxDot(ctx, 21, 17, INK_WOOD, s);
  pxDot(ctx, 26, 17, INK_WOOD, s);
}

function paintAobing(ctx: CanvasRenderingContext2D): void {
  const s = 4;
  // 柔和冰蓝光晕
  pxEllipse(ctx, 32, 32, 26, 26, 'rgba(130,228,255,0.22)', s);

  // 寒霜披风
  px(ctx, 14, 24, 36, 32, INK_BLUE, s);
  px(ctx, 16, 26, 32, 29, '#1e5ba8', s);
  px(ctx, 20, 26, 24, 29, '#2e78c8', s);

  // 银蓝画戟
  pxLine(ctx, 54, 6, 48, 58, '#9fd8f5', 2, s);
  px(ctx, 50, 4, 8, 8, '#e8faff', s);
  px(ctx, 52, 2, 4, 4, '#ffffff', s);
  px(ctx, 48, 8, 4, 5, '#62b4f0', s);

  // 银甲双腿
  pxBox(ctx, 21, 44, 9, 14, INK_BLUE, '#4ea0e0', '#8ad2ff', '#1a4c8c', s);
  pxBox(ctx, 34, 44, 9, 14, INK_BLUE, '#4ea0e0', '#8ad2ff', '#1a4c8c', s);

  // 龙鳞胸甲与护肩
  pxBox(ctx, 18, 27, 28, 18, INK_BLUE, '#62c4f5', '#b8f2ff', '#246ab0', s);
  pxShadedOval(ctx, 17, 29, 6, 4.5, INK_BLUE, '#3c90d4', '#8ae0ff', '#e0fcff', s);
  pxShadedOval(ctx, 47, 29, 6, 4.5, INK_BLUE, '#3c90d4', '#8ae0ff', '#e0fcff', s);
  pxBox(ctx, 21, 37, 22, 4, INK_WOOD, '#f5c85c', '#fff2b2', '#a87014', s);
  // 冰晶徽章
  px(ctx, 30, 30, 4, 4, '#e8fcff', s);
  pxDot(ctx, 31, 29, '#ffffff', s);

  // 冰晶龙角
  pxLine(ctx, 24, 14, 16, 3, INK_BLUE, 4, s);
  pxLine(ctx, 24, 14, 16, 3, '#c4f6ff', 2, s);
  pxLine(ctx, 40, 14, 48, 3, INK_BLUE, 4, s);
  pxLine(ctx, 40, 14, 48, 3, '#c4f6ff', 2, s);

  // 发丝与英气面部
  pxShadedOval(ctx, 32, 17, 11.5, 11, INK_BLUE, '#1a5498', '#42a4e8', '#9ad8ff', s);
  pxShadedOval(ctx, 32, 20, 8.5, 8.5, INK_WOOD, '#d8a482', '#f7d8c0', '#fff0e0', s);
  px(ctx, 23, 12, 18, 5, '#42a4e8', s);
  px(ctx, 26, 11, 12, 2, '#9ad8ff', s);
  // 剑眉蓝眼
  pxLine(ctx, 25, 16, 30, 17, '#1a4c8a', 1, s);
  pxLine(ctx, 39, 16, 34, 17, '#1a4c8a', 1, s);
  px(ctx, 26, 18, 4, 3, '#fffdf5', s);
  px(ctx, 34, 18, 4, 3, '#fffdf5', s);
  px(ctx, 27, 19, 2, 2, '#1868c4', s);
  px(ctx, 35, 19, 2, 2, '#1868c4', s);
  pxDot(ctx, 27, 18, '#ffffff', s);
  pxDot(ctx, 35, 18, '#ffffff', s);
  px(ctx, 30, 24, 4, 1, '#a84438', s);
}

function paintLongwang(ctx: CanvasRenderingContext2D): void {
  const s = 4;
  // 帝王金青神光
  pxEllipse(ctx, 32, 32, 28, 28, 'rgba(255,224,120,0.22)', s);

  // 左右悬浮夜明珠
  for (const [bx, by] of [[8, 27], [56, 27]]) {
    pxShadedOval(ctx, bx, by, 4, 4, INK_BLUE, '#1a60a0', '#6fe4ff', '#e8fcff', s);
  }

  // 朱红帝王龙袍
  px(ctx, 13, 28, 38, 30, INK_RED, s);
  px(ctx, 15, 30, 34, 26, '#a82218', s);
  px(ctx, 18, 30, 28, 24, '#d93e28', s);

  // 金鳞护肩
  pxShadedOval(ctx, 16, 30, 7, 5, INK_WOOD, '#a86e14', '#f5c542', '#fff2b2', s);
  pxShadedOval(ctx, 48, 30, 7, 5, INK_WOOD, '#a86e14', '#f5c542', '#fff2b2', s);

  // 胸前金甲玉带
  pxBox(ctx, 22, 28, 20, 26, INK_WOOD, '#f5c85c', '#fff2b2', '#a86e14', s);
  for (let row = 0; row < 3; row++) {
    px(ctx, 24, 33 + row * 4, 16, 1, '#b87a14', s);
  }
  pxBox(ctx, 19, 42, 26, 5, INK_RED, '#e03c2f', '#ff7a5c', '#821410', s);
  pxBox(ctx, 30, 42, 4, 5, INK_WOOD, '#fff2b2', '#ffffff', null, s);

  // 霸气金龙角
  pxLine(ctx, 22, 13, 12, 3, INK_WOOD, 4, s);
  pxLine(ctx, 22, 13, 12, 3, '#ffe066', 2, s);
  pxLine(ctx, 16, 9, 10, 11, '#ffe066', 2, s);
  pxLine(ctx, 42, 13, 52, 3, INK_WOOD, 4, s);
  pxLine(ctx, 42, 13, 52, 3, '#ffe066', 2, s);
  pxLine(ctx, 48, 9, 54, 11, '#ffe066', 2, s);

  // 苍蓝龙首
  pxShadedOval(ctx, 32, 19, 13, 10, INK_BLUE, '#1a5090', '#48a4e4', '#8cd8ff', s);
  // 帝王冠冕
  pxBox(ctx, 22, 7, 20, 7, INK_WOOD, '#f5c85c', '#fff2b2', '#a87014', s);
  pxBox(ctx, 30, 8, 4, 4, INK_RED, '#e84430', '#ff8c70', null, s);
  // 耀眼金瞳
  pxBox(ctx, 24, 16, 6, 4, INK_RED, '#ffe66e', '#fffbd0', null, s);
  pxBox(ctx, 34, 16, 6, 4, INK_RED, '#ffe66e', '#fffbd0', null, s);
  px(ctx, 26, 17, 2, 3, '#8c1810', s);
  px(ctx, 36, 17, 2, 3, '#8c1810', s);

  // 龙吻獠牙与金须
  pxBox(ctx, 25, 21, 14, 6, INK_BLUE, '#62c4f5', '#b8f2ff', '#1d6aa8', s);
  px(ctx, 27, 26, 2, 3, '#fffdf5', s);
  px(ctx, 35, 26, 2, 3, '#fffdf5', s);
  pxLine(ctx, 24, 24, 10, 38, '#9c680c', 3, s);
  pxLine(ctx, 24, 24, 10, 38, '#ffe066', 2, s);
  pxLine(ctx, 40, 24, 54, 38, '#9c680c', 3, s);
  pxLine(ctx, 40, 24, 54, 38, '#ffe066', 2, s);
}

// ================================================================
// SpriteAtlas 公开类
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
    surf.ctx.imageSmoothingEnabled = false;
    draw(surf.ctx);
    this.cache.set(key, surf);
    return surf.canvas;
  }

  tile(theme: MapTheme, ch: string, animFrame: number, variant = 0): CanvasImageSource {
    const f = animFrame & 3;
    const v = variant & 3;
    if (theme === 'town') {
      if (ch === '#') return this.bake('t_tree', 64, 64, paintTree);
      if (ch === '=') return this.bake('t_roof', 64, 64, paintRoof);
      if (ch === '.') return this.bake(`t_grass_v${v}`, 64, 64, (c) => paintGrass(c, v));
      if (ch === ':') return this.bake('t_bridge', 64, 64, (c) => paintBridge(c, false));
      return this.bake(`t_stone_v${v & 1}`, 64, 64, (c) => paintStone(c, v & 1));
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
    if (ch === ',') return this.bake(`t_sand_v${v}`, 64, 64, (c) => paintSand(c, v));
    if (ch === ':') return this.bake('t_bridge', 64, 64, (c) => paintBridge(c, false));
    return this.bake(`t_grass_v${v}`, 64, 64, (c) => paintGrass(c, v));
  }

  grassEdge(side: 'n' | 's' | 'e' | 'w'): CanvasImageSource {
    return this.bake(`edge_grass_${side}`, 64, 64, (c) => paintGrassEdge(c, side));
  }

  shoreEdge(side: 'n' | 's' | 'e' | 'w', animFrame: number): CanvasImageSource {
    const f = animFrame & 3;
    return this.bake(`edge_shore_${side}_${f}`, 64, 64, (c) => paintShoreEdge(c, side, f));
  }

  castShadow(): CanvasImageSource {
    return this.bake('tile_cast_shadow', 64, 64, paintCastShadow);
  }

  warpTile(style: 'gate' | 'vortex' | 'door' | undefined, animFrame: number): CanvasImageSource {
    const f = animFrame & 3;
    if (style === 'vortex') return this.bake(`vortex${f}`, 64, 64, (c) => paintVortex(c, f));
    if (style === 'door') return this.bake('door', 64, 64, paintDoor);
    return this.bake('gate', 64, 64, paintGate);
  }

  player(dir: Dir, step: number): CanvasImageSource {
    const f = step & 1;
    return this.bake(`p_${dir}_${f}`, 64, 80, (c) => paintChibi(c, {
      dir,
      step: f,
      robeTop: '#e04230',
      robeBot: '#a82218',
      accent: '#f5c542',
      hair: '#2e2438',
      hairHi: '#5a4468',
      isNezha: true,
    }));
  }

  npc(name: string): CanvasImageSource {
    return this.bake(`npc_${name}`, 64, 80, (c) => {
      switch (name) {
        case 'elder':
          return paintChibi(c, { dir: 'down', step: 0, robeTop: '#4aa854', robeBot: '#286e34', accent: '#f5c542', hair: '#edf2f7', hairHi: '#ffffff', hat: 'elder' });
        case 'innkeeper':
          return paintChibi(c, { dir: 'down', step: 0, robeTop: '#d95436', robeBot: '#962c1c', accent: '#faecc8', hair: '#4a2e20', hairHi: '#7d5038', hat: 'inn' });
        case 'merchant':
          return paintChibi(c, { dir: 'down', step: 0, robeTop: '#2e90b0', robeBot: '#1a5a75', accent: '#f5c542', hair: '#303848', hairHi: '#58667e', hat: 'merchant' });
        case 'blacksmith':
          return paintChibi(c, { dir: 'down', step: 0, robeTop: '#6e7a8c', robeBot: '#3f4858', accent: '#f08238', hair: '#36221c', hairHi: '#664234', hat: 'smith' });
        case 'longnv':
          return paintChibi(c, { dir: 'down', step: 0, robeTop: '#52d1ed', robeBot: '#2482a8', accent: '#ffe48a', hair: '#2472b5', hairHi: '#62b8f0', hat: 'longnv' });
        case 'aobing':
          return paintChibi(c, { dir: 'down', step: 0, robeTop: '#3b82d6', robeBot: '#1a4282', accent: '#c4f2ff', hair: '#42a4e8', hairHi: '#9ad8ff', hat: 'aobing' });
        case 'longwang':
          return paintChibi(c, { dir: 'down', step: 0, robeTop: '#d93c28', robeBot: '#821c14', accent: '#f5c542', hair: '#1d6cb8', hairHi: '#62b4f0', skin: '#3b92d4', skinSh: '#1c568c', hat: 'longwang' });
        default:
          return paintChibi(c, { dir: 'down', step: 0, robeTop: '#a8703a', robeBot: '#6e421c', accent: '#f0c86e', hair: '#543a24', hairHi: '#8a623c', hat: 'villager' });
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
