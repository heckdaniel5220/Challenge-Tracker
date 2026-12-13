import { describe, expect, it } from 'vitest';
import type { Account, CashFlow, Trade } from '../../db/types';
import { NO_PERSON, summarizeByPerson } from './persons';

const acc = (id: string, personId: string | null, type: Account['type'], status: Account['status'], size = 50000) =>
  ({ id, personId, type, status, accountSize: size, firmId: 'F', tags: [] }) as unknown as Account;
const cf = (accountId: string | null, type: CashFlow['type'], amount: number) => ({ id: Math.random() + '', accountId, type, amount, firmId: 'F', date: '2026-01-01', currency: 'USD' }) as CashFlow;
const tr = (accountId: string, netPnl: number) => ({ accountId, netPnl }) as Trade;

describe('summarizeByPerson', () => {
  const accounts = [acc('a1', 'max', 'Eval', 'active'), acc('a2', 'max', 'PA', 'funded', 100000), acc('a3', 'lisa', 'Eval', 'failed'), acc('a4', null, 'Own', 'active')];
  const flows = [cf('a1', 'Eval-Kauf', 100), cf('a2', 'Payout', 1000), cf('a3', 'Eval-Kauf', 150), cf('a3', 'Reset', 80), cf(null, 'Datenfeed-Gebühr', 20)];
  const trades = [tr('a1', 200), tr('a2', -50), tr('a3', -400), tr('a4', 30)];
  const r = Object.fromEntries(summarizeByPerson(accounts, flows, trades).map((s) => [s.personId, s]));
  it('attributes accounts, cashflows and trades to persons', () => {
    expect(r.max).toMatchObject({ accounts: 2, active: 2, evalActive: 1, paActive: 1, invested: 100, payouts: 1000, net: 900, tradingPnl: 150, fundedCapital: 100000 });
    expect(r.lisa).toMatchObject({ accounts: 1, active: 0, blown: 1, invested: 230, net: -230, tradingPnl: -400 });
  });
  it('collects unassigned items', () => {
    expect(r[NO_PERSON]).toMatchObject({ accounts: 1, invested: 20, tradingPnl: 30 });
  });
});
