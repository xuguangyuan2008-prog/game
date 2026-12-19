// 数据装配：JSON 配置 → 类型化定义（保留原有 mapData/dialogs 兼容 M0/M1 测试）

import type { CharacterDef, EnemyDef, EquipDef, ItemDef, SkillDef } from '../core/types.ts';
import type { DialogTree } from '../core/dialog.ts';
import type { ShopDef, WorldMap } from '../core/world.ts';
import charactersJson from '../data/characters.json' with { type: 'json' };
import skillsJson from '../data/skills.json' with { type: 'json' };
import itemsJson from '../data/items.json' with { type: 'json' };
import enemiesJson from '../data/enemies.json' with { type: 'json' };
import equipsJson from '../data/equips.json' with { type: 'json' };
import mapJson from '../data/map.json' with { type: 'json' };
import dialogsJson from '../data/dialogs.json' with { type: 'json' };
import mapsJson from '../data/maps.json' with { type: 'json' };
import shopsJson from '../data/shops.json' with { type: 'json' };
import dialogTreesJson from '../data/dialogTrees.json' with { type: 'json' };

export const characters = charactersJson as unknown as Record<string, CharacterDef>;
export const skills = skillsJson as unknown as Record<string, SkillDef>;
export const items = itemsJson as unknown as Record<string, ItemDef>;
export const enemyDefs = enemiesJson as unknown as Record<string, EnemyDef>;
export const equips = equipsJson as unknown as Record<string, EquipDef>;
export const maps = mapsJson as unknown as Record<string, WorldMap>;
export const shops = shopsJson as unknown as Record<string, ShopDef>;
export const dialogTrees = dialogTreesJson as unknown as DialogTree;

// 向后兼容导出（供旧版单测使用）
export const dialogs = dialogsJson as unknown as Record<string, string[]>;

export interface MapEvent {
  type: 'inn' | 'npc' | 'chest' | 'boss' | 'exit';
  cost?: number;
  dialog?: string;
  altDialog?: string;
  altFlag?: string;
  once?: boolean;
  join?: string;
  item?: string;
  qty?: number;
  enemy?: string;
  flag?: string;
  requires?: string;
  lockedDialog?: string;
}

export interface EncounterZone {
  rate: number;
  groups: string[][];
}

export interface MapData {
  w: number;
  h: number;
  rows: string[];
  start: { x: number; y: number };
  events: Record<string, MapEvent>;
  encounters: Record<string, EncounterZone>;
}

export const mapData = mapJson as unknown as MapData;
