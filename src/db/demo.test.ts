import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { db } from './db';
import { loadDemoData } from './demo';
import { changeMasterPassword, clearAllData, loadCredential, saveCredential, setCryptoParams } from './repo';
import { createMasterKey, unlockMasterKey } from '../lib/crypto/crypto';
import { exportBackupString, parseBackup, restoreBackup } from './backup';

describe('demo data & backup (IndexedDB)', () => {
  it('creates the specified demo set', async () => {
    await loadDemoData();
    expect(await db.firms.count()).toBe(4);
    expect(await db.persons.count()).toBe(4);
    expect(await db.settlements.count()).toBe(1);
    expect(await db.challengeTypes.count()).toBe(7);
    expect((await db.accounts.toArray()).every((a) => !!a.personId)).toBe(true);
    expect(await db.accounts.count()).toBe(10);
    expect(await db.trades.count()).toBe(120);
    expect(await db.hedgeEntries.count()).toBe(7);
    expect(await db.copierGroups.count()).toBe(1);
    const copierId = (await db.copierGroups.toArray())[0].id;
    expect(await db.accounts.where('copierGroupId').equals(copierId).count()).toBe(3);
    const roots = new Set((await db.trades.toArray()).map((t) => t.rootSymbol));
    expect([...roots].every((r) => ['NQ', 'MNQ', 'ES', 'MES'].includes(r))).toBe(true);
    expect((await db.accounts.toArray()).filter((a) => a.type === 'Own')).toHaveLength(1);
    expect(await db.instruments.count()).toBe(12);
  });

  it('round-trips an encrypted backup (overwrite) and merges', async () => {
    const text = await exportBackupString('pw');
    expect(text).toContain('prop-ledger-encrypted-backup');
    await clearAllData();
    expect(await db.trades.count()).toBe(0);
    const file = await parseBackup(text, 'pw');
    await restoreBackup(file, 'overwrite');
    expect(await db.trades.count()).toBe(120);
    await restoreBackup(file, 'merge');
    expect(await db.trades.count()).toBe(120);
  }, 60000);

  it('re-encrypts credentials on master password change', async () => {
    const { key, params } = await createMasterKey('old-password', 1000);
    await setCryptoParams(params);
    await saveCredential(key, 'acc-1', { platformLogin: 'me', platformPassword: 's3cret' });
    const before = (await db.credentials.toArray())[0].data.ct;
    const newKey = await changeMasterPassword(key, 'new-password');
    expect((await db.credentials.toArray())[0].data.ct).not.toBe(before);
    expect(await loadCredential(newKey, 'acc-1')).toEqual({ platformLogin: 'me', platformPassword: 's3cret' });
    await expect(loadCredential(key, 'acc-1')).rejects.toBeTruthy();
    const p = (await db.meta.get('crypto'))!.value as Parameters<typeof unlockMasterKey>[1];
    expect(p.iterations).toBe(600000);
    expect(await unlockMasterKey('new-password', p)).not.toBeNull();
  }, 60000);
});
