// Web 平台实现：键盘 + 触屏虚拟按键

import { CTRL, DEFAULT_RENDER_SCALE, VIEW_H, VIEW_W, type InputAction, type Platform, type SynthCtx } from './platform.ts';

export function createWebPlatform(): Platform {
  const renderScale = DEFAULT_RENDER_SCALE;
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  canvas.width = VIEW_W * renderScale;
  canvas.height = VIEW_H * renderScale;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  let inputCb: (a: InputAction) => void = () => {};

  const keyMap: Record<string, InputAction> = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    w: 'up', s: 'down', a: 'left', d: 'right',
    z: 'a', ' ': 'a', Z: 'a', Enter: 'start',
    x: 'b', Escape: 'b', X: 'b',
  };
  const isDir = (a: InputAction) => a === 'up' || a === 'down' || a === 'left' || a === 'right';
  let heldDir: InputAction | null = null;
  let heldDirTimer: ReturnType<typeof setInterval> | null = null;
  const clearHeldDir = () => {
    heldDir = null;
    if (heldDirTimer) { clearInterval(heldDirTimer); heldDirTimer = null; }
  };

  window.addEventListener('keydown', (e) => {
    const action = keyMap[e.key];
    if (!action) return;
    e.preventDefault();
    if (e.repeat) return;
    if (isDir(action)) {
      clearHeldDir();
      heldDir = action;
      inputCb(action);
      heldDirTimer = setInterval(() => {
        if (heldDir) inputCb(heldDir);
      }, 130);
    } else {
      inputCb(action);
    }
  });
  window.addEventListener('keyup', (e) => {
    const action = keyMap[e.key];
    if (action && action === heldDir) clearHeldDir();
  });
  window.addEventListener('blur', clearHeldDir);

  // 触屏：命中控制区；按住方向键连发
  let repeatTimer: ReturnType<typeof setInterval> | null = null;
  const hit = (px: number, py: number): InputAction | null => {
    for (const [name, r] of Object.entries(CTRL)) {
      if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) return name as InputAction;
    }
    // 点击游戏画面任意处 = A（对话/确认更顺手）
    if (py < 240) return 'a';
    return null;
  };
  const toLogical = (e: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * VIEW_W,
      y: ((e.clientY - rect.top) / rect.height) * VIEW_H,
    };
  };
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const { x, y } = toLogical(e);
    const action = hit(x, y);
    if (!action) return;
    inputCb(action);
    if (isDir(action)) {
      if (repeatTimer) clearInterval(repeatTimer);
      repeatTimer = setInterval(() => inputCb(action), 130);
    }
  });
  const stopRepeat = () => {
    if (repeatTimer) { clearInterval(repeatTimer); repeatTimer = null; }
  };
  canvas.addEventListener('pointerup', stopRepeat);
  canvas.addEventListener('pointercancel', stopRepeat);
  canvas.addEventListener('pointerleave', stopRepeat);

  return {
    renderScale,
    getContext: () => ctx,
    createOffscreenCanvas: (w, h) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const octx = c.getContext('2d')!;
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = 'high';
      return { canvas: c, ctx: octx };
    },
    storageGet: (k) => localStorage.getItem(k),
    storageSet: (k, v) => localStorage.setItem(k, v),
    onInput: (cb) => { inputCb = cb; },
    raf: (cb) => requestAnimationFrame(cb),
    createAudio: (): SynthCtx | null => {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      try { return new AC() as unknown as SynthCtx; } catch { return null; }
    },
  };
}
