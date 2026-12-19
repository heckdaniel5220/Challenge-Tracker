import { activeProfileId, dbNameFor } from '../lib/profiles';
import Dexie, { type Table } from 'dexie';
import type { Person, Account, ChallengeType, Settlement, HedgeEntry, CashFlow, CopierGroup, Credential, Firm, FxRate, HedgeGroup, Instrument, MetaEntry, Trade } from './types';
import { DEFAULT_INSTRUMENTS } from '../lib/calc/instruments';
import { assignMissingRefIds } from '../lib/refId';

export class PropLedgerDB extends Dexie {
  instruments!: Table<Instrument, string>;
  firms!: Table<Firm, string>;
  accounts!: Table<Account, string>;
  credentials!: Table<Credential, string>;
  cashflows!: Table<CashFlow, string>;
  trades!: Table<Trade, string>;
  hedgeGroups!: Table<HedgeGroup, string>;
  copierGroups!: Table<CopierGroup, string>;
  fxRates!: Table<FxRate, string>;
  meta!: Table<MetaEntry, string>;
  persons!: Table<Person, string>;
  challengeTypes!: Table<ChallengeType, string>;
  settlements!: Table<Settlement, string>;
  hedgeEntries!: Table<HedgeEntry, string>;

  constructor(name = 'prop-ledger') {
    super(name);
    // Schema history. Never edit an old version – add a new one with an upgrade() if needed.
    this.version(1).stores({
      instruments: '&root, category, family',
      firms: 'id, name',
      accounts: 'id, firmId, status, type, platform, parentAccountId, copierGroupId, *tags',
      credentials: 'id, &accountId',
      cashflows: 'id, date, firmId, accountId, type',
      trades: 'id, accountId, sessionDate, rootSymbol, externalId, hedgeGroupId, copierGroupId, entryTime',
      hedgeGroups: 'id',
      copierGroups: 'id',
      fxRates: '&month',
      meta: '&key'
    });
    // v2: compound indexes for duplicate detection & per-day queries, copier cluster index.
    this.version(2)
      .stores({
        trades: 'id, accountId, sessionDate, rootSymbol, externalId, hedgeGroupId, copierGroupId, copierClusterId, entryTime, [accountId+externalId], [accountId+sessionDate]'
      })
      .upgrade(async (tx) => {
        await tx
          .table('trades')
          .toCollection()
          .modify((t: Trade) => {
            if (t.copierClusterId === undefined) t.copierClusterId = null;
          });
      });

    // v3: persons (accounts are registered to a person)
    this.version(3)
      .stores({
        persons: 'id, name',
        accounts: 'id, firmId, personId, status, type, platform, parentAccountId, copierGroupId, *tags'
      })
      .upgrade(async (tx) => {
        await tx
          .table('accounts')
          .toCollection()
          .modify((a: { personId?: string | null }) => {
            if (a.personId === undefined) a.personId = null;
          });
      });

    // v4: challenge types (templates) – accounts reference them
    this.version(4)
      .stores({
        challengeTypes: 'id, firmId',
        accounts: 'id, firmId, personId, challengeTypeId, status, type, platform, parentAccountId, copierGroupId, *tags'
      })
      .upgrade(async (tx) => {
        await tx
          .table('accounts')
          .toCollection()
          .modify((a: { challengeTypeId?: string | null }) => {
            if (a.challengeTypeId === undefined) a.challengeTypeId = null;
          });
      });

    // v5: CRM – settlements between me and clients
    this.version(5).stores({ settlements: 'id, personId, date' });

    // v6: hedge per challenge – account.hedgeAccountId, trade.hedgeForAccountId, manual hedge entries.
    // Old hedge groups are converted: in a 2-account group the trades of the "hedge side" (Own account,
    // else the account with outcome 'failed') hedge the other account.
    this.version(6)
      .stores({
        hedgeEntries: 'id, accountId, date',
        trades: 'id, accountId, sessionDate, rootSymbol, externalId, hedgeGroupId, hedgeForAccountId, copierGroupId, copierClusterId, entryTime, [accountId+externalId], [accountId+sessionDate]'
      })
      .upgrade(async (tx) => {
        const groups = (await tx.table('hedgeGroups').toArray()) as { id: string; outcomes: Record<string, string> }[];
        for (const g of groups) {
          const trades = (await tx.table('trades').where('hedgeGroupId').equals(g.id).toArray()) as Trade[];
          const accIds = [...new Set(trades.map((t) => t.accountId))];
          if (accIds.length !== 2) continue;
          const accs = (await tx.table('accounts').bulkGet(accIds)) as (Account | undefined)[];
          let hedgeIdx = accs.findIndex((a) => a?.type === 'Own');
          if (hedgeIdx < 0) hedgeIdx = accIds.findIndex((id) => g.outcomes?.[id] === 'failed');
          if (hedgeIdx < 0) continue;
          const hedgeAcc = accIds[hedgeIdx];
          const challenge = accIds[1 - hedgeIdx];
          await tx.table('trades').where('hedgeGroupId').equals(g.id).modify((t: Trade) => {
            if (t.accountId === hedgeAcc) t.hedgeForAccountId = challenge;
          });
          await tx.table('accounts').update(challenge, { hedgeAccountId: hedgeAcc });
        }
      });

    // v7: personal challenge id (refId), numbered by purchase date
    this.version(7)
      .stores({ accounts: 'id, refId, firmId, personId, challengeTypeId, status, type, platform, parentAccountId, copierGroupId, *tags' })
      .upgrade(async (tx) => {
        const accs = (await tx.table('accounts').toArray()) as Account[];
        const changed = assignMissingRefIds(accs);
        if (changed.length) await tx.table('accounts').bulkPut(changed);
      });

    this.on('populate', (tx) => {
      tx.table('instruments').bulkAdd(DEFAULT_INSTRUMENTS);
    });
  }
}

export const db = new PropLedgerDB(dbNameFor(activeProfileId()));

export const DATA_TABLES = ['instruments', 'persons', 'firms', 'challengeTypes', 'accounts', 'credentials', 'cashflows', 'settlements', 'hedgeEntries', 'trades', 'hedgeGroups', 'copierGroups', 'fxRates', 'meta'] as const;
export type DataTable = (typeof DATA_TABLES)[number];

export function uid(): string {
  return crypto.randomUUID();
}

export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const e = await db.meta.get(key);
  return e ? (e.value as T) : fallback;
}
export async function setMeta(key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value });
}

export async function ensureInstruments(): Promise<void> {
  if ((await db.instruments.count()) === 0) await db.instruments.bulkAdd(DEFAULT_INSTRUMENTS);
}
