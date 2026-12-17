import type { Account } from '../db/types';

export const REF_PREFIX = 'C-';

/** Next personal challenge id: highest trailing number of existing ids + 1, e.g. C-0042. */
export function nextRefId(accounts: Pick<Account, 'refId'>[], prefix = REF_PREFIX): string {
  let max = 0;
  for (const a of accounts) {
    const m = a.refId?.match(/(\d+)\s*$/);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}${String(max + 1).padStart(4, '0')}`;
}

/** Assign ids to accounts without one, oldest purchase first. Returns changed accounts. */
export function assignMissingRefIds<T extends Pick<Account, 'id' | 'refId' | 'purchaseDate' | 'label'>>(accounts: T[]): T[] {
  const sorted = [...accounts].sort((a, b) => a.purchaseDate.localeCompare(b.purchaseDate) || a.label.localeCompare(b.label));
  const all = [...accounts];
  const changed: T[] = [];
  for (const a of sorted) {
    if (a.refId) continue;
    a.refId = nextRefId(all);
    changed.push(a);
  }
  return changed;
}

export const normRef = (s: string) => s.trim().toUpperCase();

/** Option label for account selects: "C-0007 · Apex 50k #1" */
export const accountOption = (a: Pick<Account, 'refId' | 'label'>) => (a.refId ? `${a.refId} · ${a.label}` : a.label);
