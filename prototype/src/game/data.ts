// 数据装配：JSON 配置 → 类型化定义（M1 将支持云端热更下发）

import type { CharacterDef, EnemyDef, EquipDef, ItemDef, SkillDef } from '../core/types.ts';
import charactersJson from '../data/characters.json' with { type: 'json' };
import skillsJson from '../data/skills.json' with { type: 'json' };
import itemsJson from '../data/items.json' with { type: 'json' };
import enemiesJson from '../data/enemies.json' with { type: 'json' };
import equipsJson from '../data/equips.json' with { type: 'json' };
import mapJson from '../data/map.json' with { type: 'json' };
import dialogsJson from '../data/dialogs.json' with { type: 'json' };

export const characters = charactersJson as unknown as Record<string, CharacterDef>;
export const skills = skillsJson as unknown as Record<string, SkillDef>;
export const items = itemsJson as unknown as Record<string, ItemDef>;
export const enemyDefs = enemiesJson as unknown as Record<string, EnemyDef>;
export const equips = equipsJson as unknown as Record<string, EquipDef>;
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
