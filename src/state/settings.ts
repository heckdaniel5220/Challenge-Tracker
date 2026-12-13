import { useLiveQuery } from 'dexie-react-hooks';
import { db, setMeta } from '../db/db';
import { DEFAULT_SETTINGS, META_KEYS, type AppSettings } from '../db/settings';

export function useSettings(): AppSettings {
  const s = useLiveQuery(() => db.meta.get(META_KEYS.settings), []);
  return { ...DEFAULT_SETTINGS, ...((s?.value as Partial<AppSettings>) ?? {}) };
}

export async function updateSettings(patch: Partial<AppSettings>): Promise<void> {
  const cur = ((await db.meta.get(META_KEYS.settings))?.value as Partial<AppSettings>) ?? {};
  await setMeta(META_KEYS.settings, { ...DEFAULT_SETTINGS, ...cur, ...patch });
}
