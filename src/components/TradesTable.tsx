import { useMemo } from 'react';
import { RefTag } from './RefTag';
import type { Trade } from '../db/types';
import type { AppData } from '../state/data';
import { accountLabel, personName, useHedge } from '../state/data';
import { hedgeTradeIndex } from '../lib/calc/hedgeLink';
import { formatBerlin, formatDateDe } from '../lib/calc/time';
import { money, num } from '../lib/format';
import { Badge, DataTable, type Column } from './ui';

export function TradesTable({
  trades,
  d,
  selected,
  onSelect,
  onEdit,
  showAccount = true,
  maxHeight,
  pageSize = 200
}: {
  trades: Trade[];
  d: AppData;
  selected?: Set<string>;
  onSelect?: (s: Set<string>) => void;
  onEdit?: (t: Trade) => void;
  showAccount?: boolean;
  maxHeight?: string;
  pageSize?: number;
}) {
  const hedge = useHedge(d);
  const hedgeIdx = useMemo(() => hedgeTradeIndex(hedge), [hedge]);
  const copierName = (id?: string | null) => (id ? d.copierGroups.find((h) => h.id === id)?.name ?? 'Copier' : '');
  const allSel = !!selected && trades.length > 0 && trades.every((t) => selected.has(t.id));
  const cols: Column<Trade>[] = [];
  if (selected && onSelect)
    cols.push({
      key: 'sel',
      label: (
        <input
          type="checkbox"
          checked={allSel}
          onChange={(e) => {
            const s = new Set(selected);
            trades.forEach((t) => (e.target.checked ? s.add(t.id) : s.delete(t.id)));
            onSelect(s);
          }}
        />
      ),
      render: (t) => (
        <input
          type="checkbox"
          checked={selected.has(t.id)}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => {
            const s = new Set(selected);
            if (e.target.checked) s.add(t.id);
            else s.delete(t.id);
            onSelect(s);
          }}
        />
      )
    });
  cols.push(
    { key: 'day', label: 'Handelstag', sort: (t) => t.entryTime, render: (t) => <span className="whitespace-nowrap">{formatDateDe(t.sessionDate)}</span> },
    { key: 'entry', label: 'Entry (Berlin)', sort: (t) => t.entryTime, render: (t) => <span className="num whitespace-nowrap text-xs">{formatBerlin(t.entryTime, true)}</span> }
  );
  if (showAccount) cols.push({ key: 'acc', label: 'Account', sort: (t) => accountLabel(d, t.accountId), render: (t) => {
        const pid = d.accountById.get(t.accountId)?.personId;
        return (
          <div className="whitespace-nowrap">
            <RefTag id={d.accountById.get(t.accountId)?.refId} className="mr-1.5" />
            {accountLabel(d, t.accountId)}
            {pid && <div className="text-[11px] text-muted">{personName(d, pid)}</div>}
          </div>
        );
      } });
  cols.push(
    { key: 'contract', label: 'Kontrakt', sort: (t) => t.contract, render: (t) => <span className="font-mono text-xs">{t.contract}</span> },
    { key: 'dir', label: 'Richtung', sort: (t) => t.direction, render: (t) => <Badge tone={t.direction === 'Long' ? 'pos' : 'neg'}>{t.direction}</Badge> },
    { key: 'qty', label: 'Kontr.', align: 'right', sort: (t) => t.contracts, render: (t) => t.contracts },
    { key: 'ep', label: 'Entry', align: 'right', sort: (t) => t.entryPrice, render: (t) => num(t.entryPrice, 4) },
    { key: 'xp', label: 'Exit', align: 'right', sort: (t) => t.exitPrice, render: (t) => num(t.exitPrice, 4) },
    { key: 'pts', label: 'Pkt.', align: 'right', sort: (t) => t.points, render: (t) => num(t.points, 2) },
    { key: 'ticks', label: 'Ticks', align: 'right', sort: (t) => t.ticks, render: (t) => num(t.ticks, 1) },
    {
      key: 'gross',
      label: 'Brutto',
      align: 'right',
      sort: (t) => t.grossPnl,
      render: (t) => (
        <span title={t.flagged ? `Berechnet: ${money(t.calcGrossPnl)}` : undefined} className={t.flagged ? 'text-warn' : ''}>
          {t.flagged ? '⚑ ' : ''}
          {money(t.grossPnl)}
        </span>
      )
    },
    { key: 'fees', label: 'Komm.+Fees', align: 'right', sort: (t) => t.commission + t.fees, render: (t) => <span className="text-muted">{money(t.commission + t.fees)}</span> },
    { key: 'net', label: 'Netto', align: 'right', sort: (t) => t.netPnl, render: (t) => <span className={t.netPnl >= 0 ? 'text-pos' : 'text-neg'}>{money(t.netPnl)}</span> },
    { key: 'tag', label: 'Strategie', sort: (t) => t.strategyTag ?? '', render: (t) => <span className="text-xs text-muted">{t.strategyTag}</span> },
    {
      key: 'grp',
      label: 'Gruppen',
      render: (t) => (
        <div className="flex gap-1">
          {hedgeIdx.has(t.id) && <Badge tone="warn" title={`Hedge für ${d.accountById.get(hedgeIdx.get(t.id)!)?.label ?? ''}`}>H</Badge>}
          {t.copierGroupId && <Badge tone="accent" title={copierName(t.copierGroupId)}>C</Badge>}
        </div>
      )
    }
  );
  return <DataTable rows={trades} columns={cols} rowKey={(t) => t.id} onRowClick={onEdit} initialSort={{ key: 'entry', dir: 'desc' }} maxHeight={maxHeight} pageSize={pageSize} empty="Keine Trades" />;
}
