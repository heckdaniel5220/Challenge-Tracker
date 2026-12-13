import { db, DATA_TABLES, type DataTable } from './db';
import { decryptWithPassword, encryptWithPassword, type CryptoParams, type PasswordEnvelope } from '../lib/crypto/crypto';
import { META_KEYS } from './settings';

export interface BackupFile {
  format: 'prop-ledger-backup';
  version: 1;
  schemaVersion: number;
  exportedAt: string;
  tables: Partial<Record<DataTable, unknown[]>>;
}

export async function exportBackup(): Promise<BackupFile> {
  const tables: BackupFile['tables'] = {};
  for (const t of DATA_TABLES) tables[t] = await db.table(t).toArray();
  return { format: 'prop-ledger-backup', version: 1, schemaVersion: db.verno, exportedAt: new Date().toISOString(), tables };
}

export async function exportBackupString(encryptPassword?: string): Promise<string> {
  const data = JSON.stringify(await exportBackup());
  if (!encryptPassword) return data;
  return JSON.stringify(await encryptWithPassword(encryptPassword, data));
}

export function isEncryptedBackup(obj: unknown): obj is PasswordEnvelope {
  return !!obj && typeof obj === 'object' && (obj as PasswordEnvelope).format === 'prop-ledger-encrypted-backup';
}

export async function parseBackup(text: string, password?: string): Promise<BackupFile> {
  let obj = JSON.parse(text);
  if (isEncryptedBackup(obj)) {
    if (!password) throw new Error('Backup ist verschlüsselt – Passwort erforderlich');
    obj = JSON.parse(await decryptWithPassword(password, obj));
  }
  if (obj?.format !== 'prop-ledger-backup') throw new Error('Keine Prop-Ledger-Backup-Datei');
  return obj as BackupFile;
}

/**
 * Restore a backup.
 *  - overwrite: all tables are replaced (incl. crypto params → master password of the backup applies)
 *  - merge: records are upserted by primary key; local crypto params are kept. Credentials from the backup
 *    are only merged if the backup was made with the same master key.
 */
export async function restoreBackup(file: BackupFile, mode: 'merge' | 'overwrite'): Promise<{ credentialsSkipped: boolean }> {
  let credentialsSkipped = false;
  const backupCrypto = (file.tables.meta as { key: string; value: unknown }[] | undefined)?.find((m) => m.key === META_KEYS.crypto)?.value as CryptoParams | undefined;
  if (mode === 'merge' && file.tables.credentials?.length) {
    // Credentials can only be merged when they were encrypted with the same master key (same salt + verifier).
    const local = (await db.meta.get(META_KEYS.crypto))?.value as CryptoParams | undefined;
    const same = !!local && !!backupCrypto && local.salt === backupCrypto.salt && local.verifier.ct === backupCrypto.verifier.ct;
    if (!same) credentialsSkipped = true;
  }
  await db.transaction('rw', DATA_TABLES.map((t) => db.table(t)), async () => {
    for (const t of DATA_TABLES) {
      const rows = (file.tables[t] ?? []) as Record<string, unknown>[];
      const table = db.table(t);
      if (mode === 'overwrite') {
        await table.clear();
        if (rows.length) await table.bulkPut(rows);
      } else {
        let r = rows;
        if (t === 'meta') r = rows.filter((m) => m.key !== META_KEYS.crypto && m.key !== META_KEYS.settings);
        if (t === 'credentials' && credentialsSkipped) r = [];
        if (t === 'credentials') {
          // unique accountId: drop local entries that would collide
          for (const c of r) await db.credentials.where('accountId').equals(c.accountId as string).delete();
        }
        if (r.length) await table.bulkPut(r);
      }
    }
  });
  return { credentialsSkipped };
}
