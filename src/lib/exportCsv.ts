import type { CashFlow, FxRate, Trade } from '../db/types';
import type { AppData } from '../state/data';
import { accountLabel, firmName } from '../state/data';
import { toCsv } from './import/csv';
import { cashflowEur, rateFor } from './calc/fx';
import { isIncome } from './calc/metrics';
import { formatBerlin } from './calc/time';

const de = (n: number) => n.toFixed(2).replace('.', ',');

/** Cashflows for tax purposes: signed amounts, EUR amount and rate used. */
export function cashflowsCsv(rows: CashFlow[], d: AppData, rates: FxRate[]): string {
  const sorted = [...rows].sort((a, b) => (a.date < b.date ? -1 : 1));
  return toCsv(
    ['Datum', 'Typ', 'Richtung', 'Firma', 'Meine ID', 'Account', 'Betrag', 'Währung', 'Kurs EUR/USD', 'Betrag EUR', 'EUR manuell', 'Bezahlt aus', 'Notiz'],
    sorted.map((c) => {
      const sign = isIncome(c.type) ? 1 : -1;
      const rate = c.currency === 'EUR' ? 1 : rateFor(c.date, rates);
      return [
        c.date,
        c.type,
        sign > 0 ? 'Einnahme' : 'Ausgabe',
        firmName(d, c.firmId),
        (c.accountId && d.accountById.get(c.accountId)?.refId) || '',
        c.accountId ? accountLabel(d, c.accountId) : '',
        de(sign * c.amount),
        c.currency,
        rate === null ? '' : String(rate).replace('.', ','),
        de(sign * cashflowEur(c, rates)),
        c.eurAmount !== null && c.eurAmount !== undefined ? 'ja' : 'nein',
        c.type === 'Payout' || c.type === 'Refund' ? '' : c.fundedFrom === 'payout' ? `Payout${c.fundedFromAccountId ? ' ' + (d.accountById.get(c.fundedFromAccountId)?.label ?? '') : ''}` : 'Startinvestment',
        c.notes ?? ''
      ];
    })
  );
}

export function tradesCsv(rows: Trade[], d: AppData): string {
  return toCsv(
    ['Handelstag', 'Entry (UTC)', 'Exit (UTC)', 'Entry (Berlin)', 'Meine ID', 'Account', 'Firma', 'Kontrakt', 'Root', 'Richtung', 'Kontrakte', 'Entry-Preis', 'Exit-Preis', 'Punkte', 'Ticks', 'Brutto', 'Commission', 'Fees', 'Netto', 'MAE', 'MFE', 'Strategie', 'Externe ID', 'Hedge', 'Copier', 'Markiert', 'Notiz'],
    [...rows]
      .sort((a, b) => (a.entryTime < b.entryTime ? -1 : 1))
      .map((t) => [
        t.sessionDate,
        t.entryTime,
        t.exitTime,
        formatBerlin(t.entryTime, true),
        d.accountById.get(t.accountId)?.refId ?? '',
        accountLabel(d, t.accountId),
        firmName(d, d.accountById.get(t.accountId)?.firmId),
        t.contract,
        t.rootSymbol,
        t.direction,
        t.contracts,
        t.entryPrice,
        t.exitPrice,
        t.points,
        t.ticks,
        de(t.grossPnl),
        de(t.commission),
        de(t.fees),
        de(t.netPnl),
        t.mae ?? '',
        t.mfe ?? '',
        t.strategyTag ?? '',
        t.externalId ?? '',
        t.hedgeForAccountId && t.hedgeForAccountId !== '-' ? d.accountById.get(t.hedgeForAccountId)?.label ?? '' : '',
        t.copierGroupId ? d.copierGroups.find((h) => h.id === t.copierGroupId)?.name ?? '' : '',
        t.flagged ? 'ja' : '',
        t.notes ?? ''
      ])
  );
}
