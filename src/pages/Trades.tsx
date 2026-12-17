import { useMemo, useState } from 'react';
import { accountOption } from '../lib/refId';
import { useData, useHedge } from '../state/data';
import { hedgeTradeIndex, NO_HEDGE } from '../lib/calc/hedgeLink';
import { useFiltered } from '../state/filters';
import { FilterBar } from '../components/FilterBar';
import { TradesTable } from '../components/TradesTable';
import { TradeForm } from '../components/TradeForm';
import { Card, Input, PageHeader, Select } from '../components/ui';
import type { Trade } from '../db/types';
import { db } from '../db/db';
import { downloadText } from '../lib/download';
import { tradesCsv } from '../lib/exportCsv';
import { money } from '../lib/format';
import { todayBerlin } from '../lib/calc/time';

export default function TradesPage() {
  const d = useData();
  const f = useFiltered(d);
  const [q, setQ] = useState('');
  const [dir, setDir] = useState('');
  const [special, setSpecial] = useState('');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [edit, setEdit] = useState<Trade | 'new' | null>(null);
  const hedge = useHedge(d);
  const hedgeIdx = useMemo(() => hedgeTradeIndex(hedge), [hedge]);
  const [hedgeTarget, setHedgeTarget] = useState('');
  const [copierTarget, setCopierTarget] = useState('');

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return f.trades.filter((t) => {
      if (dir && t.direction !== dir) return false;
      if (special === 'flagged' && !t.flagged) return false;
      if (special === 'hedge' && !hedgeIdx.has(t.id)) return false;
      if (special === 'copier' && !t.copierGroupId) return false;
      if (special === 'win' && t.netPnl <= 0) return false;
      if (special === 'loss' && t.netPnl >= 0) return false;
      if (!s) return true;
      const acc = d.accountById.get(t.accountId);
      return [t.contract, t.strategyTag, t.notes, t.externalId, acc?.label, acc?.accountId, acc?.refId].some((x) => x && x.toLowerCase().includes(s));
    });
  }, [f.trades, q, dir, special, d.accountById, hedgeIdx]);

  const selTrades = rows.filter((t) => sel.has(t.id));
  const sum = rows.reduce((a, t) => a + t.netPnl, 0);
  const wins = rows.filter((t) => t.netPnl > 0).length;

  return (
    <div>
      <PageHeader
        title="Trade-Journal"
        sub={`${rows.length} Trades · Netto ${money(sum)} · Winrate ${rows.length ? Math.round((wins / rows.length) * 100) : 0} %`}
        actions={
          <>
            <button className="btn" onClick={() => downloadText(`prop-ledger-trades-${todayBerlin()}.csv`, tradesCsv(rows, d), 'text/csv')}>CSV-Export</button>
            <button className="btn btn-primary" onClick={() => setEdit('new')} disabled={!d.accounts.length}>+ Trade manuell</button>
          </>
        }
      />
      <FilterBar d={d} />
      <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-4">
        <Input placeholder="Suche: Kontrakt, Account, Strategie, Notiz, ID …" value={q} onChange={(e) => setQ(e.target.value)} className="sm:col-span-2" />
        <Select value={dir} onChange={(e) => setDir(e.target.value)} options={[{ value: '', label: 'Long + Short' }, { value: 'Long', label: 'Long' }, { value: 'Short', label: 'Short' }]} />
        <Select
          value={special}
          onChange={(e) => setSpecial(e.target.value)}
          options={[
            { value: '', label: 'Alle' },
            { value: 'win', label: 'Gewinner' },
            { value: 'loss', label: 'Verlierer' },
            { value: 'flagged', label: '⚑ PnL-Abweichung' },
            { value: 'hedge', label: 'Hedge-Trades' },
            { value: 'copier', label: 'Copier-Trades' }
          ]}
        />
      </div>
      {sel.size > 0 && (
        <div className="card mb-3 flex flex-wrap items-center gap-2 p-2">
          <span className="px-2 text-sm">{selTrades.length} ausgewählt · Netto {money(selTrades.reduce((a, t) => a + t.netPnl, 0))}</span>
          <Select className="!w-56 !py-1 text-xs" value={hedgeTarget} onChange={(e) => setHedgeTarget(e.target.value)} options={[{ value: '', label: 'Hedge für Challenge …' }, ...d.openAccounts.filter((a) => a.type !== 'Own').map((a) => ({ value: a.id, label: accountOption(a) })), { value: NO_HEDGE, label: '– kein Hedge –' }, { value: '__auto__', label: '– automatisch –' }]} />
          <button className="btn btn-sm" disabled={!hedgeTarget} onClick={async () => { await db.trades.where('id').anyOf([...sel]).modify({ hedgeForAccountId: hedgeTarget === '__auto__' ? null : hedgeTarget }); }}>Hedge zuweisen</button>
          <Select className="!w-48 !py-1 text-xs" value={copierTarget} onChange={(e) => setCopierTarget(e.target.value)} options={[{ value: '', label: 'Copier-Gruppe …' }, ...d.copierGroups.map((g) => ({ value: g.id, label: g.name }))]} />
          <button className="btn btn-sm" disabled={!copierTarget} onClick={async () => { await db.trades.where('id').anyOf([...sel]).modify({ copierGroupId: copierTarget }); }}>Copier zuweisen</button>
          <button className="btn btn-sm" onClick={async () => { await db.trades.where('id').anyOf([...sel]).modify({ copierGroupId: null, copierClusterId: null }); }}>Copier lösen</button>
          <button className="btn btn-danger btn-sm" onClick={async () => { if (confirm(`${sel.size} Trades löschen?`)) { await db.trades.bulkDelete([...sel]); setSel(new Set()); } }}>Löschen</button>
          <button className="btn btn-sm ml-auto" onClick={() => setSel(new Set())}>Auswahl aufheben</button>
        </div>
      )}
      <Card bodyClass="p-0">
        <TradesTable trades={rows} d={d} selected={sel} onSelect={setSel} onEdit={(t) => setEdit(t)} maxHeight="70vh" />
      </Card>
      {edit && <TradeForm initial={edit === 'new' ? undefined : edit} d={d} onClose={() => setEdit(null)} />}
    </div>
  );
}
