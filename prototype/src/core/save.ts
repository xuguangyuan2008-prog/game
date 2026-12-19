// 多槽位存档管理（槽 0=自动存档，槽 1~3=手动/客栈槽），兼容旧版 v1 单槽存档

export const SAVE_SLOTS = 4;
export const LEGACY_SAVE_KEY = 'nezha_m0_save_v1';

export interface SaveMeta {
  slot: number;
  mapId: string;
  mapName: string;
  leaderName: string;
  leaderLevel: number;
  partyCount: number;
  gold: number;
  savedAt: string;
}

export interface SaveBundle<T> {
  v: 2;
  meta: SaveMeta;
  state: T;
}

export interface StorageLike {
  storageGet(key: string): string | null;
  storageSet(key: string, value: string): void;
}

export function saveKey(slot: number): string {
  return `nezha_save_v2_slot_${slot}`;
}

export function writeSaveSlot<T>(
  store: StorageLike,
  slot: number,
  meta: Omit<SaveMeta, 'slot' | 'savedAt'>,
  state: T,
  now = new Date(),
): SaveMeta {
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const fullMeta: SaveMeta = {
    slot,
    ...meta,
    savedAt: `${now.getMonth() + 1}/${now.getDate()} ${hh}:${mm}`,
  };
  const bundle: SaveBundle<T> = { v: 2, meta: fullMeta, state };
  store.storageSet(saveKey(slot), JSON.stringify(bundle));
  return fullMeta;
}

export function readSaveSlot<T>(store: StorageLike, slot: number): SaveBundle<T> | null {
  const raw = store.storageGet(saveKey(slot));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SaveBundle<T>;
    if (parsed && parsed.v === 2 && parsed.state && parsed.meta) return parsed;
    return null;
  } catch {
    return null;
  }
}

export function listSaveMetas(store: StorageLike): (SaveMeta | null)[] {
  const out: (SaveMeta | null)[] = [];
  for (let i = 0; i < SAVE_SLOTS; i++) {
    out.push(readSaveSlot(store, i)?.meta ?? null);
  }
  return out;
}

export function hasAnySave(store: StorageLike): boolean {
  for (let i = 0; i < SAVE_SLOTS; i++) {
    if (readSaveSlot(store, i)) return true;
  }
  return !!store.storageGet(LEGACY_SAVE_KEY);
}

/** 兼容旧版 v1 单槽存档：若存在且槽 0 为空，迁移进槽 0 并补齐新字段 */
export function migrateV1IfNeeded<T extends {
  party?: Array<{ name?: string; level?: number; agiBonus?: number; equips?: Record<string, string> }>;
  gold?: number;
  mapId?: string;
  equipBag?: Record<string, number>;
  wardSteps?: number;
  sound?: boolean;
}>(
  store: StorageLike,
  defaultMapId = 'coast',
  mapName = '东海之滨',
): boolean {
  if (readSaveSlot(store, 0)) return false;
  const raw = store.storageGet(LEGACY_SAVE_KEY);
  if (!raw) return false;
  try {
    const old = JSON.parse(raw) as { v?: number; state?: T };
    if (old?.v !== 1 || !old.state) return false;
    const st = old.state;
    st.mapId ??= defaultMapId;
    st.equipBag ??= {};
    st.wardSteps ??= 0;
    st.sound ??= true;
    for (const u of st.party ?? []) {
      u.agiBonus ??= 0;
      u.equips ??= {};
    }
    const leader = st.party?.[0];
    writeSaveSlot(store, 0, {
      mapId: st.mapId,
      mapName,
      leaderName: leader?.name ?? '哪吒',
      leaderLevel: leader?.level ?? 12,
      partyCount: st.party?.length ?? 1,
      gold: st.gold ?? 0,
    }, st);
    return true;
  } catch {
    return false;
  }
}
