import { db, setMeta, uid, DATA_TABLES, ensureInstruments } from './db';
import type { Account, ChallengeType, CredentialFields, Direction, Firm, Instrument, Trade } from './types';
import { calcTrade, roundTurnCommission } from '../lib/calc/pnl';
import { parseContract } from '../lib/calc/instruments';
import { tradingDay } from '../lib/calc/time';
import { createMasterKey, decryptJson, encryptJson, type CryptoParams } from '../lib/crypto/crypto';
import { META_KEYS } from './settings';
import { syncRulesFromType } from '../lib/challengeType';

export interface TradeInput {
  id?: string;
  accountId: string;
  externalId?: string | null;
  contract: string;
  direction: Direction;
  contracts: number;
  entryTime: string;
  exitTime: string;
  entryPrice: number;
  exitPrice: number;
  importedGross?: number | null;
  /** If null/undefined, commission is derived from the firm's per-side rate */
  commission?: number | null;
  fees?: number | null;
  mae?: number | null;
  mfe?: number | null;
  strategyTag?: string;
  notes?: string;
  hedgeGroupId?: string | null;
  hedgeForAccountId?: string | null;
  copierGroupId?: string | null;
  copierClusterId?: string | null;
  source?: string;
}

export class UnknownInstrumentError extends Error {}

/** Build a complete Trade with all derived values. */
export function buildTrade(input: TradeInput, instruments: Instrument[], firm?: Firm | null): Trade {
  const roots = instruments.map((i) => i.root);
  const root = parseContract(input.contract, roots).root;
  const inst = instruments.find((i) => i.root === root);
  if (!inst) throw new UnknownInstrumentError(`Unbekanntes Instrument: ${input.contract} (Root ${root})`);
  const commission =
    input.commission !== null && input.commission !== undefined
      ? input.commission
      : roundTurnCommission(firm?.commissions?.[root] ?? 0, input.contracts);
  const c = calcTrade(
    {
      direction: input.direction,
      contracts: input.contracts,
      entryPrice: input.entryPrice,
      exitPrice: input.exitPrice,
      importedGross: input.importedGross,
      commission,
      fees: input.fees
    },
    inst
  );
  return {
    id: input.id ?? uid(),
    accountId: input.accountId,
    externalId: input.externalId ?? null,
    contract: input.contract.toUpperCase(),
    rootSymbol: root,
    direction: input.direction,
    contracts: input.contracts,
    entryTime: input.entryTime,
    exitTime: input.exitTime,
    entryPrice: input.entryPrice,
    exitPrice: input.exitPrice,
    points: c.points,
    ticks: c.ticks,
    grossPnl: c.grossPnl,
    calcGrossPnl: c.calcGrossPnl,
    commission: c.commission,
    fees: c.fees,
    netPnl: c.netPnl,
    flagged: c.flagged,
    mae: input.mae ?? null,
    mfe: input.mfe ?? null,
    strategyTag: input.strategyTag ?? '',
    sessionDate: tradingDay(input.entryTime),
    notes: input.notes ?? '',
    hedgeGroupId: input.hedgeGroupId ?? null,
    hedgeForAccountId: input.hedgeForAccountId ?? null,
    copierGroupId: input.copierGroupId ?? null,
    copierClusterId: input.copierClusterId ?? null,
    source: input.source ?? 'manual'
  };
}

export function tradeToInput(t: Trade): TradeInput {
  return { ...t, importedGross: t.flagged || t.grossPnl !== t.calcGrossPnl ? t.grossPnl : null };
}

export async function deleteAccountCascade(id: string): Promise<void> {
  await db.transaction('rw', [db.accounts, db.trades, db.credentials, db.cashflows, db.hedgeEntries], async () => {
    await db.trades.where('accountId').equals(id).delete();
    await db.hedgeEntries.where('accountId').equals(id).delete();
    await db.accounts.filter((a) => a.hedgeAccountId === id).modify({ hedgeAccountId: null });
    await db.credentials.where('accountId').equals(id).delete();
    await db.cashflows.where('accountId').equals(id).modify({ accountId: null });
    await db.accounts.where('parentAccountId').equals(id).modify({ parentAccountId: null });
    await db.accounts.delete(id);
  });
}

export async function deleteFirmCascade(id: string): Promise<void> {
  const accounts = await db.accounts.where('firmId').equals(id).toArray();
  for (const a of accounts) await deleteAccountCascade(a.id);
  await db.cashflows.where('firmId').equals(id).delete();
  await db.challengeTypes.where('firmId').equals(id).delete();
  await db.firms.delete(id);
}

export async function saveAccount(a: Account): Promise<void> {
  await db.accounts.put(a);
}

// ---------- credentials ----------
export async function loadCredential(key: CryptoKey, accountId: string): Promise<CredentialFields | null> {
  const c = await db.credentials.where('accountId').equals(accountId).first();
  if (!c) return null;
  return decryptJson<CredentialFields>(key, c.data);
}

export async function saveCredential(key: CryptoKey, accountId: string, fields: CredentialFields): Promise<void> {
  const existing = await db.credentials.where('accountId').equals(accountId).first();
  const data = await encryptJson(key, fields);
  await db.credentials.put({ id: existing?.id ?? uid(), accountId, data, updatedAt: new Date().toISOString() });
}

/** Re-encrypt every credential with a key derived from the new password. */
export async function changeMasterPassword(oldKey: CryptoKey, newPassword: string): Promise<CryptoKey> {
  const all = await db.credentials.toArray();
  const plain = await Promise.all(all.map(async (c) => ({ c, fields: await decryptJson<CredentialFields>(oldKey, c.data) })));
  const { key, params } = await createMasterKey(newPassword);
  const reenc = await Promise.all(plain.map(async ({ c, fields }) => ({ ...c, data: await encryptJson(key, fields), updatedAt: new Date().toISOString() })));
  await db.transaction('rw', [db.credentials, db.meta], async () => {
    await db.credentials.bulkPut(reenc);
    await db.meta.put({ key: META_KEYS.crypto, value: params });
  });
  return key;
}

export async function getCryptoParams(): Promise<CryptoParams | null> {
  const e = await db.meta.get(META_KEYS.crypto);
  return (e?.value as CryptoParams) ?? null;
}

export async function setCryptoParams(p: CryptoParams): Promise<void> {
  await setMeta(META_KEYS.crypto, p);
}

/** Delete all user data. Keeps crypto params (master password) and re-seeds instruments. */
export async function clearAllData(): Promise<void> {
  await db.transaction('rw', DATA_TABLES.map((t) => db.table(t)), async () => {
    for (const t of DATA_TABLES) {
      if (t === 'meta') {
        const keep = await db.meta.get(META_KEYS.crypto);
        await db.meta.clear();
        if (keep) await db.meta.put(keep);
      } else await db.table(t).clear();
    }
  });
  await ensureInstruments();
}

// ---------- challenge types ----------
/** Save a type and push its rules to all linked accounts. Returns number of updated accounts. */
export async function saveChallengeType(ct: ChallengeType): Promise<number> {
  return db.transaction('rw', db.challengeTypes, db.accounts, async () => {
    await db.challengeTypes.put(ct);
    const linked = await db.accounts.where('challengeTypeId').equals(ct.id).toArray();
    if (linked.length) await db.accounts.bulkPut(linked.map((a) => syncRulesFromType(a, ct)));
    return linked.length;
  });
}

/** Delete a type; linked accounts keep their copied rules. */
export async function deleteChallengeType(id: string): Promise<void> {
  await db.transaction('rw', db.challengeTypes, db.accounts, async () => {
    await db.accounts.where('challengeTypeId').equals(id).modify({ challengeTypeId: null });
    await db.challengeTypes.filter((c) => c.nextTypeId === id).modify({ nextTypeId: null });
    await db.challengeTypes.delete(id);
  });
}

// ---------- archive / CRM ----------
export async function setAccountArchived(id: string, archived: boolean): Promise<void> {
  await db.accounts.update(id, { archived });
}

/** Delete a client: accounts stay (without person), settlements are removed. */
export async function deletePerson(id: string): Promise<void> {
  await db.transaction('rw', db.accounts, db.persons, db.settlements, async () => {
    await db.accounts.where('personId').equals(id).modify({ personId: null });
    await db.settlements.where('personId').equals(id).delete();
    await db.persons.delete(id);
  });
}
