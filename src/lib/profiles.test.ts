import { beforeEach, describe, expect, it } from 'vitest';
import { activeProfileId, addProfile, dbNameFor, DEFAULT_PROFILE_ID, listProfiles, removeProfile, updateProfile } from './profiles';

class Mem {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
  key() { return null; }
  get length() { return this.m.size; }
}

describe('profiles', () => {
  beforeEach(() => {
    (globalThis as unknown as { localStorage: Mem }).localStorage = new Mem();
  });
  it('starts with the default profile on the legacy database', () => {
    expect(listProfiles().map((p) => p.id)).toEqual([DEFAULT_PROFILE_ID]);
    expect(activeProfileId()).toBe(DEFAULT_PROFILE_ID);
    expect(dbNameFor(DEFAULT_PROFILE_ID)).toBe('prop-ledger');
  });
  it('adds profiles with their own database and rejects duplicate names', () => {
    const p = addProfile('  Max  Mustermann ');
    expect(p.name).toBe('Max Mustermann');
    expect(dbNameFor(p.id)).toBe(`prop-ledger-${p.id}`);
    expect(listProfiles()).toHaveLength(2);
    expect(() => addProfile('max mustermann')).toThrow();
    expect(() => updateProfile(p.id, { name: 'Mein Zugang' })).toThrow();
    updateProfile(p.id, { name: 'Max' });
    expect(listProfiles()[1].name).toBe('Max');
  });
  it('falls back to the first profile when the active one is removed', () => {
    const p = addProfile('Lisa');
    localStorage.setItem('pl-active-profile', p.id);
    expect(activeProfileId()).toBe(p.id);
    removeProfile(p.id);
    expect(activeProfileId()).toBe(DEFAULT_PROFILE_ID);
    expect(() => removeProfile(DEFAULT_PROFILE_ID)).toThrow();
  });
});
