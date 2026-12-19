/**
 * Local access profiles ("Zugänge"). Each profile has its own IndexedDB database and its own
 * master password, so data of different people never mixes. Registry lives in localStorage.
 * The original single-user database keeps its name and becomes the profile "default".
 */
export interface Profile {
  id: string;
  name: string;
  color: string;
  createdAt: string;
}

const REG_KEY = 'pl-profiles';
const ACTIVE_KEY = 'pl-active-profile';
export const DEFAULT_PROFILE_ID = 'default';
export const PROFILE_COLORS = ['#f5f5f5', '#34d378', '#4b8bff', '#f5b301', '#b45cff', '#ff8a3d', '#ff4d4f', '#19c3c3'];

const store = (): Storage | null => (typeof localStorage === 'undefined' ? null : localStorage);

export function dbNameFor(id: string): string {
  return id === DEFAULT_PROFILE_ID ? 'prop-ledger' : `prop-ledger-${id}`;
}

export function listProfiles(): Profile[] {
  const s = store();
  let list: Profile[] = [];
  try {
    list = JSON.parse(s?.getItem(REG_KEY) ?? '[]');
  } catch {
    list = [];
  }
  if (!Array.isArray(list) || !list.length) list = [{ id: DEFAULT_PROFILE_ID, name: 'Mein Zugang', color: PROFILE_COLORS[0], createdAt: new Date(0).toISOString() }];
  return list;
}

function save(list: Profile[]) {
  store()?.setItem(REG_KEY, JSON.stringify(list));
}

export function activeProfileId(): string {
  const id = store()?.getItem(ACTIVE_KEY);
  const list = listProfiles();
  return id && list.some((p) => p.id === id) ? id : list[0].id;
}

export function activeProfile(): Profile {
  const id = activeProfileId();
  return listProfiles().find((p) => p.id === id)!;
}

export function normName(n: string) {
  return n.trim().replace(/\s+/g, ' ');
}

export function addProfile(name: string, color?: string): Profile {
  const list = listProfiles();
  const nm = normName(name);
  if (!nm) throw new Error('Name fehlt.');
  if (list.some((p) => p.name.toLowerCase() === nm.toLowerCase())) throw new Error(`„${nm}“ gibt es schon.`);
  const id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const p: Profile = { id, name: nm, color: color ?? PROFILE_COLORS[list.length % PROFILE_COLORS.length], createdAt: new Date().toISOString() };
  save([...list, p]);
  return p;
}

export function updateProfile(id: string, patch: Partial<Pick<Profile, 'name' | 'color'>>) {
  const list = listProfiles();
  if (patch.name !== undefined) {
    const nm = normName(patch.name);
    if (!nm) throw new Error('Name fehlt.');
    if (list.some((p) => p.id !== id && p.name.toLowerCase() === nm.toLowerCase())) throw new Error(`„${nm}“ gibt es schon.`);
    patch = { ...patch, name: nm };
  }
  save(list.map((p) => (p.id === id ? { ...p, ...patch } : p)));
}

/** Removes the registry entry only; deleting the database is the caller's job. */
export function removeProfile(id: string) {
  const list = listProfiles().filter((p) => p.id !== id);
  if (!list.length) throw new Error('Mindestens ein Zugang muss bleiben.');
  save(list);
  if (store()?.getItem(ACTIVE_KEY) === id) store()?.setItem(ACTIVE_KEY, list[0].id);
}

/** Switch and reload: every data hook re-binds to the other database. */
export function switchProfile(id: string) {
  store()?.setItem(ACTIVE_KEY, id);
  // persist the default registry on first switch so it shows up consistently
  if (!store()?.getItem(REG_KEY)) save(listProfiles());
  window.location.reload();
}

export function ensureRegistry() {
  if (!store()?.getItem(REG_KEY)) save(listProfiles());
}
