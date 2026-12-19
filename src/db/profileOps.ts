import Dexie from 'dexie';
import { PropLedgerDB } from './db';
import { META_KEYS } from './settings';
import { unlockMasterKey, type CryptoParams } from '../lib/crypto/crypto';
import { dbNameFor, removeProfile } from '../lib/profiles';

async function paramsOf(id: string): Promise<CryptoParams | null> {
  if (!(await Dexie.exists(dbNameFor(id)))) return null;
  const other = new PropLedgerDB(dbNameFor(id));
  try {
    const e = await other.meta.get(META_KEYS.crypto);
    return (e?.value as CryptoParams) ?? null;
  } finally {
    other.close();
  }
}

export async function profileHasPassword(id: string): Promise<boolean> {
  return !!(await paramsOf(id));
}

export async function verifyProfilePassword(id: string, pw: string): Promise<boolean> {
  const p = await paramsOf(id);
  return !p || !!(await unlockMasterKey(pw, p));
}

/** Deletes the profile's database and its registry entry. */
export async function deleteProfile(id: string): Promise<void> {
  await Dexie.delete(dbNameFor(id));
  removeProfile(id);
}
