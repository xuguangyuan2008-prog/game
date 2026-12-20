// 微信小游戏平台适配（M4 在开发者工具中真机验证）
// 构建：npm run build:wx → dist/wx/game.js，配合 game.json / project.config.json 导入

import { CTRL, VIEW_H, VIEW_W, type InputAction, type Platform, type SynthCtx } from './platform.ts';

declare const wx: {
  createCanvas(): HTMLCanvasElement;
  createWebAudioContext(): SynthCtx;
  getStorageSync(key: string): string;
  setStorageSync(key: string, value: string): void;
  onTouchStart(cb: (e: { touches: { clientX: number; clientY: number }[] }) => void): void;
  onTouchEnd(cb: () => void): void;
  onTouchCancel?(cb: () => void): void;
  onHide?(cb: () => void): void;
  getSystemInfoSync(): { windowWidth: number; windowHeight: number; pixelRatio: number };
};

export function createWxPlatform(): Platform {
  const canvas = wx.createCanvas();
  const info = wx.getSystemInfoSync();
  // 逻辑分辨率 256×328，按屏宽与 DPR 高清放大（2×~4×）
  const dpr = Math.min(3, Math.max(2, info.pixelRatio || 2));
  const cssScale = info.windowWidth / VIEW_W;
  const renderScale = Math.min(4, Math.max(2, (info.windowWidth * dpr) / VIEW_W));
  canvas.width = Math.round(VIEW_W * renderScale);
  canvas.height = Math.round(VIEW_H * renderScale);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  let inputCb: (a: InputAction) => void = () => {};
  let repeatTimer: ReturnType<typeof setInterval> | null = null;
  const stopRepeat = () => {
    if (repeatTimer) { clearInterval(repeatTimer); repeatTimer = null; }
  };

  wx.onTouchStart((e) => {
    const t = e.touches[0];
    if (!t) return;
    const x = t.clientX / cssScale;
    const y = t.clientY / cssScale;
    let action: InputAction | null = null;
    for (const [name, r] of Object.entries(CTRL)) {
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) { action = name as InputAction; break; }
    }
    if (!action && y < 240) action = 'a';
    if (!action) return;
    inputCb(action);
    stopRepeat();
    if (action === 'up' || action === 'down' || action === 'left' || action === 'right') {
      repeatTimer = setInterval(() => inputCb(action!), 130);
    }
  });
  wx.onTouchEnd(stopRepeat);
  if (typeof wx.onTouchCancel === 'function') wx.onTouchCancel(stopRepeat);
  if (typeof wx.onHide === 'function') wx.onHide(stopRepeat);

  return {
    renderScale,
    getContext: () => ctx,
    createOffscreenCanvas: (w, h) => {
      const c = wx.createCanvas();
      c.width = w;
      c.height = h;
      const octx = c.getContext('2d')!;
      octx.imageSmoothingEnabled = false;
      return { canvas: c as unknown as CanvasImageSource, ctx: octx };
    },
    storageGet: (k) => wx.getStorageSync(k) || null,
    storageSet: (k, v) => wx.setStorageSync(k, v),
    onInput: (cb) => { inputCb = cb; },
    raf: (cb) => requestAnimationFrame(cb),
    createAudio: () => {
      try { return wx.createWebAudioContext(); } catch { return null; }
    },
  };
}
