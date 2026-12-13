import { useMemo, useState } from 'react';
import { useData, accountLabel, type AppData } from '../state/data';
import { Badge, Card, Empty, Input, Kpi, PageHeader, Select } from '../components/ui';
import { TradesTable } from '../components/TradesTable';
import { createHedgeGroup } from '../components/HedgeCreate';
import { hedgeExpectedValue, suggestHedges, summarizeHedge } from '../lib/calc/hedge';
import { isIncome } from '../lib/calc/metrics';
import { round2 } from '../lib/calc/pnl';
import { db } from '../db/db';
import type { HedgeGroup, HedgeOutcome } from '../db/types';
import { formatBerlin } from '../lib/calc/time';
import { money, num } from '../lib/format';

/** Account costs split evenly across all hedge groups the account takes part in. */
function costShares(d: AppData): Map<string, Record<string, number>> {
  const groupsPerAcc = new Map<string, Set<string>>();
  for (const t of d.trades) {
    if (!t.hedgeGroupId) continue;
    const s = groupsPerAcc.get(t.accountId) ?? new Set();
    s.add(t.hedgeGroupId);
    groupsPerAcc.set(t.accountId, s);
  }
  const out = new Map<string, Record<string, number>>();
  for (const [acc, groups] of groupsPerAcc) {
    const cost = d.cashflows.filter((c) => c.accountId === acc && !isIncome(c.type)).reduce((a, c) => a + c.amount, 0);
    for (const g of groups) {
      const r = out.get(g) ?? {};
      r[acc] = round2(cost / groups.size);
      out.set(g, r);
    }
  }
  return out;
}

export default function HedgesPage() {
  const d = useData();
  const [open, setOpen] = useState<string | null>(null);
  const shares = useMemo(() => costShares(d), [d]);
  const groups = d.hedgeGroups.slice().sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  const summaries = useMemo(
    () => new Map(groups.map((g) => [g.id, summarizeHedge(d.trades.filter((t) => t.hedgeGroupId === g.id), d.instruments, shares.get(g.id) ?? {})])),
    [groups, d, shares]
  );
  const closed = groups.filter((g) => g.closed);
  const ev = hedgeExpectedValue(closed.map((g) => summaries.get(g.id)!.result));
  const suggestions = useMemo(() => suggestHedges(d.trades, d.instruments), [d.trades, d.instruments]);
  const totalNet = round2([...summaries.values()].reduce((a, s) => a + s.netPnl, 0));
  const passedAccs = closed.flatMap((g) => Object.values(g.outcomes)).filter((o) => o === 'passed').length;

  const update = (g: HedgeGroup, p: Partial<HedgeGroup>) => db.hedgeGroups.put({ ...g, ...p });

  return (
    <div>
      <PageHeader title="Hedge-Gruppen" sub="Trades über Accounts/Firmen hinweg gegeneinander; Mini/Micro normalisiert über den Point Value (1 NQ = 10 MNQ)" />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Gruppen" value={groups.length} sub={`${closed.length} abgeschlossen`} />
        <Kpi label="Trading-Netto aller Gruppen" value={money(totalNet)} tone={totalNet >= 0 ? 'pos' : 'neg'} />
        <Kpi label="Netto-Erwartungswert / Gruppe" value={money(ev.ev)} tone={ev.ev >= 0 ? 'pos' : 'neg'} sub={`über ${ev.count} abgeschlossene, inkl. anteiliger Eval-Kosten`} />
        <Kpi label="Bestandene Seiten" value={passedAccs} sub="in abgeschlossenen Gruppen" />
      </div>

      <Card title={`Auto-Vorschläge (${suggestions.length})`} className="mb-4" bodyClass="p-0">
        {suggestions.length === 0 ? (
          <Empty>Keine Vorschläge – gleiche Familie (NQ↔MNQ, ES↔MES …), Gegenrichtung, Entry ±2 min, verschiedene Accounts.</Empty>
        ) : (
          <table className="tbl">
            <thead><tr><th>Familie</th><th>Trades</th><th className="text-right">Abstand</th><th className="text-right">Netto</th><th /></tr></thead>
            <tbody>
              {suggestions.slice(0, 50).map((s) => {
                const ts = d.trades.filter((t) => s.tradeIds.includes(t.id));
                return (
                  <tr key={s.tradeIds.join()}>
                    <td>{s.family}</td>
                    <td className="text-xs">{ts.map((t) => `${accountLabel(d, t.accountId)}: ${t.direction} ${t.contracts} ${t.rootSymbol} @ ${t.entryPrice} (${formatBerlin(t.entryTime, true)})`).join(' ⇄ ')}</td>
                    <td className="num text-right">{Math.round(s.gapSeconds)} s</td>
                    <td className="num text-right">{money(ts.reduce((a, t) => a + t.netPnl, 0))}</td>
                    <td><button className="btn btn-sm" onClick={() => createHedgeGroup(s.tradeIds, d, `Hedge ${s.family} ${ts[0]?.sessionDate}`)}>Gruppe anlegen</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>

      {groups.length === 0 && <Card><Empty>Noch keine Hedge-Gruppen. Im Trade-Journal Trades auswählen → „Als Hedge gruppieren“.</Empty></Card>}
      <div className="space-y-3">
        {groups.map((g) => {
          const s = summaries.get(g.id)!;
          const trades = d.trades.filter((t) => t.hedgeGroupId === g.id);
          return (
            <Card
              key={g.id}
              title={
                <span className="flex flex-wrap items-center gap-2">
                  <Input className="!w-64 !py-1 font-semibold" value={g.name} onChange={(e) => update(g, { name: e.target.value })} />
                  {g.closed ? <Badge tone="default">abgeschlossen</Badge> : <Badge tone="accent">offen</Badge>}
                </span>
              }
              actions={
                <>
                  <button className="btn btn-sm" onClick={() => update(g, { closed: !g.closed })}>{g.closed ? 'wieder öffnen' : 'abschließen'}</button>
                  <button className="btn btn-sm" onClick={() => setOpen(open === g.id ? null : g.id)}>{open === g.id ? 'Trades ausblenden' : `Trades (${trades.length})`}</button>
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={async () => {
                      if (!confirm('Hedge-Gruppe auflösen? Trades bleiben erhalten.')) return;
                      await db.transaction('rw', [db.trades, db.hedgeGroups], async () => {
                        await db.trades.where('hedgeGroupId').equals(g.id).modify({ hedgeGroupId: null });
                        await db.hedgeGroups.delete(g.id);
                      });
                    }}
                  >
                    auflösen
                  </button>
                </>
              }
            >
              <div className="mb-3 grid grid-cols-1 gap-2 md:grid-cols-2">
                <Input placeholder="Ziel, z. B. „Eval A bestehen, B opfern“" value={g.goal ?? ''} onChange={(e) => update(g, { goal: e.target.value })} />
                <Input placeholder="Notizen" value={g.notes ?? ''} onChange={(e) => update(g, { notes: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm md:grid-cols-4">
                <div>Netto-PnL Gruppe: <b className={s.netPnl >= 0 ? 'text-pos' : 'text-neg'}>{money(s.netPnl)}</b></div>
                <div>Long / Short: <b>{money(s.grossLong)}</b> / <b>{money(s.grossShort)}</b></div>
                <div>Exposure (Micro-Äquiv.): <b>{num(s.longMicro)} L / {num(s.shortMicro)} S</b></div>
                <div>Netto $/Punkt: <b className={Math.abs(s.netDollarPerPoint) < 0.01 ? 'text-pos' : 'text-warn'}>{money(s.netDollarPerPoint)}</b></div>
                <div>Trading-Gebühren: <b>{money(s.tradingFees)}</b> (im Netto enthalten)</div>
                <div>Anteilige Account-Kosten: <b>{money(s.allocatedAccountCosts)}</b></div>
                <div>Ergebnis inkl. Kosten: <b className={s.result >= 0 ? 'text-pos' : 'text-neg'}>{money(s.result)}</b></div>
              </div>
              <div className="mt-3 overflow-x-auto">
                <table className="tbl">
                  <thead><tr><th>Account</th><th>Seite</th><th className="text-right">Micro-Äquiv.</th><th className="text-right">$/Punkt</th><th className="text-right">Netto</th><th className="text-right">Kosten-Anteil</th><th>Outcome</th></tr></thead>
                  <tbody>
                    {s.sides.map((side) => (
                      <tr key={side.accountId}>
                        <td>{accountLabel(d, side.accountId)}</td>
                        <td><Badge tone={side.direction === 'Long' ? 'pos' : side.direction === 'Short' ? 'neg' : 'default'}>{side.direction}</Badge></td>
                        <td className="num text-right">{num(side.microEquivalent)}</td>
                        <td className="num text-right">{money(side.dollarPerPoint)}</td>
                        <td className={`num text-right ${side.netPnl >= 0 ? 'text-pos' : 'text-neg'}`}>{money(side.netPnl)}</td>
                        <td className="num text-right">{money(shares.get(g.id)?.[side.accountId] ?? 0)}</td>
                        <td>
                          <Select
                            className="!w-40 !py-1 text-xs"
                            value={g.outcomes[side.accountId] ?? 'open'}
                            onChange={(e) => update(g, { outcomes: { ...g.outcomes, [side.accountId]: e.target.value as HedgeOutcome } })}
                            options={[{ value: 'open', label: 'offen' }, { value: 'passed', label: 'bestanden' }, { value: 'failed', label: 'geplatzt' }]}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {open === g.id && (
                <div className="mt-3 rounded-md border border-line">
                  <TradesTable trades={trades} d={d} />
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
