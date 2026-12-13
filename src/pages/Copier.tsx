import { useMemo, useState } from 'react';
import { useData, accountLabel } from '../state/data';
import { Badge, Card, Empty, Input, Kpi, PageHeader, Select } from '../components/ui';
import { clusterDeviations, detectCopierClusters } from '../lib/calc/copier';
import { db, uid } from '../db/db';
import type { CopierGroup } from '../db/types';
import { formatBerlin } from '../lib/calc/time';
import { money } from '../lib/format';
import { round2 } from '../lib/calc/pnl';

export default function CopierPage() {
  const d = useData();
  const [newName, setNewName] = useState('');
  const [target, setTarget] = useState('');
  const suggestions = useMemo(() => detectCopierClusters(d.trades), [d.trades]);

  const accept = async (tradeIds: string[], accountIds: string[]) => {
    const groupId = target || d.copierGroups.find((g) => accountIds.every((a) => d.accountById.get(a)?.copierGroupId === g.id))?.id || d.copierGroups[0]?.id;
    if (!groupId) return alert('Zuerst eine Copier-Gruppe anlegen.');
    await db.trades.where('id').anyOf(tradeIds).modify({ copierGroupId: groupId, copierClusterId: uid() });
  };

  return (
    <div>
      <PageHeader title="Copier-Gruppen" sub="Accounts, die per Trade-Copier dieselben Trades bekommen: Summen-PnL und Abweichungen (Slippage, fehlende Fills)" />
      <Card title="Neue Gruppe" className="mb-4">
        <div className="flex flex-wrap gap-2">
          <Input className="!w-72" placeholder="Name" value={newName} onChange={(e) => setNewName(e.target.value)} />
          <button
            className="btn btn-primary"
            disabled={!newName.trim()}
            onClick={async () => {
              await db.copierGroups.add({ id: uid(), name: newName.trim(), leaderAccountId: null, notes: '' });
              setNewName('');
            }}
          >
            Anlegen
          </button>
          <span className="self-center text-xs text-muted">Accounts werden im Account-Formular einer Gruppe zugeordnet.</span>
        </div>
      </Card>

      <Card
        title={`Erkannte Copier-Trades (${suggestions.length} Cluster)`}
        className="mb-4"
        bodyClass="p-0"
        actions={
          <>
            <Select className="!w-56 !py-1 text-xs" value={target} onChange={(e) => setTarget(e.target.value)} options={[{ value: '', label: 'Gruppe automatisch' }, ...d.copierGroups.map((g) => ({ value: g.id, label: g.name }))]} />
            <button className="btn btn-sm" disabled={!suggestions.length} onClick={async () => { for (const s of suggestions) await accept(s.tradeIds, s.accountIds); }}>Alle übernehmen</button>
          </>
        }
      >
        {suggestions.length === 0 ? (
          <Empty>Keine neuen Kandidaten (gleicher Kontrakt, gleiche Richtung, Entry ±3 s, ≥ 2 Accounts).</Empty>
        ) : (
          <table className="tbl">
            <thead><tr><th>Entry</th><th>Instrument</th><th>Accounts</th><th /></tr></thead>
            <tbody>
              {suggestions.slice(0, 100).map((s) => (
                <tr key={s.tradeIds.join()}>
                  <td className="num text-xs">{formatBerlin(s.entryTime, true)}</td>
                  <td>{s.direction} {s.rootSymbol}</td>
                  <td className="text-xs">{s.accountIds.map((a) => accountLabel(d, a)).join(', ')}</td>
                  <td><button className="btn btn-sm" onClick={() => accept(s.tradeIds, s.accountIds)}>übernehmen</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {d.copierGroups.length === 0 && <Card><Empty>Keine Copier-Gruppen.</Empty></Card>}
      <div className="space-y-4">
        {d.copierGroups.map((g) => (
          <GroupView key={g.id} g={g} />
        ))}
      </div>
    </div>
  );

  function GroupView({ g }: { g: CopierGroup }) {
    const members = d.accounts.filter((a) => a.copierGroupId === g.id);
    const trades = d.trades.filter((t) => t.copierGroupId === g.id);
    const memberIds = members.map((m) => m.id);
    const perAcc = memberIds.map((id) => ({ id, pnl: round2(trades.filter((t) => t.accountId === id).reduce((a, t) => a + t.netPnl, 0)), n: trades.filter((t) => t.accountId === id).length }));
    const clusters = new Map<string, typeof trades>();
    trades.forEach((t) => {
      const k = t.copierClusterId ?? `single-${t.id}`;
      clusters.set(k, [...(clusters.get(k) ?? []), t]);
    });
    const rows = [...clusters.entries()]
      .map(([k, ts]) => ({ k, ts, dev: clusterDeviations(ts, memberIds, g.leaderAccountId) }))
      .sort((a, b) => (a.ts[0].entryTime < b.ts[0].entryTime ? 1 : -1));
    const missing = rows.reduce((a, r) => a + r.dev.filter((x) => x.missing).length, 0);
    const avgSlip = (() => {
      const xs = rows.flatMap((r) => r.dev.filter((x) => !x.missing && x.accountId !== (g.leaderAccountId ?? r.ts[0].accountId)).map((x) => x.entrySlippagePts + x.exitSlippagePts));
      return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
    })();
    const total = round2(trades.reduce((a, t) => a + t.netPnl, 0));
    return (
      <Card
        title={g.name}
        actions={
          <>
            <span className="text-xs text-muted">Leader:</span>
            <Select className="!w-48 !py-1 text-xs" value={g.leaderAccountId ?? ''} onChange={(e) => db.copierGroups.put({ ...g, leaderAccountId: e.target.value || null })} options={[{ value: '', label: 'erster Fill' }, ...members.map((m) => ({ value: m.id, label: m.label }))]} />
            <button
              className="btn btn-danger btn-sm"
              onClick={async () => {
                if (!confirm('Gruppe löschen? Accounts und Trades bleiben, verlieren aber die Zuordnung.')) return;
                await db.trades.where('copierGroupId').equals(g.id).modify({ copierGroupId: null, copierClusterId: null });
                await db.accounts.where('copierGroupId').equals(g.id).modify({ copierGroupId: null });
                await db.copierGroups.delete(g.id);
              }}
            >
              löschen
            </button>
          </>
        }
      >
        <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Kpi label="Summen-PnL" value={money(total)} tone={total >= 0 ? 'pos' : 'neg'} sub={`${trades.length} Trades / ${rows.length} Signale`} />
          <Kpi label="Accounts" value={members.length} sub={members.map((m) => m.label).join(', ')} />
          <Kpi label="Fehlende Fills" value={missing} tone={missing ? 'warn' : undefined} />
          <Kpi label="Ø Slippage vs. Leader" value={`${avgSlip.toFixed(2)} Pkt.`} sub="Entry + Exit, positiv = schlechter" />
        </div>
        <div className="mb-3 flex flex-wrap gap-2">
          {perAcc.map((p) => (
            <Badge key={p.id} tone={p.pnl >= 0 ? 'pos' : 'neg'}>{accountLabel(d, p.id)}: {money(p.pnl)} ({p.n})</Badge>
          ))}
        </div>
        <div className="max-h-96 overflow-auto rounded-md border border-line">
          <table className="tbl">
            <thead>
              <tr>
                <th>Entry</th><th>Signal</th>
                {memberIds.map((id) => <th key={id} className="text-right">{accountLabel(d, id)}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.k}>
                  <td className="num text-xs">{formatBerlin(r.ts[0].entryTime, true)}</td>
                  <td className="text-xs">{r.ts[0].direction} {r.ts[0].rootSymbol}</td>
                  {memberIds.map((id) => {
                    const x = r.dev.find((v) => v.accountId === id);
                    if (!x || x.missing) return <td key={id} className="text-right"><Badge tone="warn">fehlt</Badge></td>;
                    return (
                      <td key={id} className="num text-right text-xs">
                        <span className={x.netPnl >= 0 ? 'text-pos' : 'text-neg'}>{money(x.netPnl)}</span>
                        {(x.entrySlippagePts !== 0 || x.exitSlippagePts !== 0) && <div className="text-muted">Δ {x.entrySlippagePts}/{x.exitSlippagePts} Pkt.</div>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    );
  }
}
