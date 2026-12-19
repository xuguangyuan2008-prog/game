// 平台抽象层：web / 微信小游戏共用游戏逻辑
// 逻辑分辨率 256×240（致敬 FC），下方 88px 为触屏控制区；默认 4× 高清渲染（1024×1312）

export const VIEW_W = 256;
export const GAME_H = 240;
export const CTRL_H = 88;
export const VIEW_H = GAME_H + CTRL_H;
export const DEFAULT_RENDER_SCALE = 4;

export type InputAction = 'up' | 'down' | 'left' | 'right' | 'a' | 'b' | 'start';

/** 最小 WebAudio 结构（web AudioContext 与 wx.createWebAudioContext 均满足） */
export interface SynthCtx {
  readonly currentTime: number;
  readonly state: string;
  readonly destination: unknown;
  resume(): Promise<void>;
  createOscillator(): {
    type: string;
    frequency: { value: number };
    connect(target: unknown): void;
    start(when?: number): void;
    stop(when?: number): void;
  };
  createGain(): {
    gain: {
      setValueAtTime(v: number, t: number): void;
      linearRampToValueAtTime(v: number, t: number): void;
      exponentialRampToValueAtTime(v: number, t: number): void;
    };
    connect(target: unknown): void;
  };
}

/** 离屏画布抽象（Web 用 document.createElement('canvas')，微信小游戏用 wx.createCanvas()） */
export interface OffscreenSurface {
  canvas: CanvasImageSource;
  ctx: CanvasRenderingContext2D;
}

export interface Platform {
  readonly renderScale: number;
  getContext(): CanvasRenderingContext2D;
  createOffscreenCanvas(w: number, h: number): OffscreenSurface;
  storageGet(key: string): string | null;
  storageSet(key: string, value: string): void;
  onInput(cb: (action: InputAction) => void): void;
  raf(cb: (t: number) => void): void;
  createAudio(): SynthCtx | null;
}

/** 触屏控制区布局（web 命中检测与绘制共用） */
export const CTRL = {
  up: { x: 36, y: 248, w: 32, h: 26 },
  down: { x: 36, y: 300, w: 32, h: 26 },
  left: { x: 6, y: 274, w: 32, h: 26 },
  right: { x: 66, y: 274, w: 32, h: 26 },
  b: { x: 160, y: 282, w: 34, h: 34 },
  a: { x: 204, y: 262, w: 40, h: 40 },
  start: { x: 110, y: 300, w: 40, h: 18 },
} as const;
