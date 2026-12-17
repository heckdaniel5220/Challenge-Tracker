import type { CashFlow } from '../db/types';
import type { AppData } from '../state/data';
import { reinvestedFrom } from '../lib/calc/funding';
import { money0 } from '../lib/format';
import { Select } from './ui';

type Funding = Pick<CashFlow, 'fundedFrom' | 'fundedFromAccountId'>;

/** "Bezahlt aus": start investment, any payout, or the payout of a specific challenge (with remaining amount). */
export function FundingSelect({ value, onChange, d, className = '', excludeCashflowId }: { value: Funding; onChange: (v: Funding) => void; d: AppData; className?: string; excludeCashflowId?: string }) {
  const cfs = excludeCashflowId ? d.cashflows.filter((c) => c.id !== excludeCashflowId) : d.cashflows;
  const sources = d.accounts
    .map((a) => ({ a, r: reinvestedFrom(a.id, cfs) }))
    .filter((x) => x.r.payouts > 0 || x.a.id === value.fundedFromAccountId)
    .sort((x, y) => y.r.available - x.r.available);
  const v = value.fundedFrom === 'payout' ? (value.fundedFromAccountId ? `payout:${value.fundedFromAccountId}` : 'payout') : 'capital';
  return (
    <Select
      className={className}
      value={v}
      onChange={(e) => {
        const x = e.target.value;
        if (x === 'capital') onChange({ fundedFrom: 'capital', fundedFromAccountId: null });
        else if (x === 'payout') onChange({ fundedFrom: 'payout', fundedFromAccountId: null });
        else onChange({ fundedFrom: 'payout', fundedFromAccountId: x.slice(7) });
      }}
      options={[
        { value: 'capital', label: 'Startinvestment (eigenes Geld)' },
        { value: 'payout', label: 'Payout (ohne Zuordnung)' },
        ...sources.map(({ a, r }) => ({ value: `payout:${a.id}`, label: `Payout von ${a.refId ? a.refId + ' ' : ''}${a.label} – frei ${money0(r.available)}` }))
      ]}
    />
  );
}
