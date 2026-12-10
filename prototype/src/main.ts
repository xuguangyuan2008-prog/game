import { Game } from './game/game.ts';
import { createWebPlatform } from './platform/web.ts';
import { createWxPlatform } from './platform/wx.ts';

declare const wx: unknown;

const platform = typeof wx !== 'undefined' ? createWxPlatform() : createWebPlatform();
const game = new Game(platform);
// 调试钩子（自动化冒烟测试用，发布构建可移除）
(globalThis as Record<string, unknown>).__game = game;
