import { useState } from 'react';
import { RefTag } from '../components/RefTag';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAccountStats, useData, useHedge, firmName } from '../state/data';
import { HedgePanel, Signed } from '../components/HedgePanel';
import { reinvestedFrom } from '../lib/calc/funding';
import { AccountForm, newAccount } from '../components/AccountForm';
import { applyChallengeType } from '../lib/challengeType';
import { CashFlowForm, newCashFlow } from '../components/CashFlowForm';
import { TradeForm } from '../components/TradeForm';
import { CredentialsPanel } from '../components/Credentials';
import { TradesTable } from '../components/TradesTable';
import { CashflowTable } from '../components/CashflowTable';
import { Badge, Card, DataTable, Kpi, PageHeader, Progress, Tabs, statusTone } from '../components/ui';
import { DailyPnlBars, EquityChart } from '../components/charts';
import { CalendarHeatmap } from '../components/CalendarHeatmap';
import { deleteAccountCascade , setAccountArchived } from '../db/repo';
import type { Account, CashFlow, Trade } from '../db/types';
import { DRAWDOWN_TYPES } from '../db/types';
import { accountChain, isIncome } from '../lib/calc/metrics';
import { formatDateDe } from '../lib/calc/time';
import { money, money0, pct, kUsd } from '../lib/format';
import { statusLabel, typeLabel } from './Accounts';
import { PersonBadge } from '../components/PersonBadge';
import type { DayRow } from '../lib/calc/drawdown';

type Tab = 'overview' | 'credentials' | 'trades' | 'daily' | 'cashflows' | 'chain';

export default function AccountDetail() {
  const { id } = useParams();
  const d = useData();
  const stats = useAccountStats(d);
  const hedge = useHedge(d);
  const nav = useNavigate();
  const [tab, setTab] = useState<Tab>('overview');
  const [edit, setEdit] = useState<Account | null>(null);
  const [cf, setCf] = useState<CashFlow | null>(null);
  const [trade, setTrade] = useState<Trade | null | 'new'>(null);
  if (!d.ready) return null;
  const a = id ? d.accountById.get(id) : undefined;
  if (!a) return <div className="text-muted">Account nicht gefunden. <Link to="/accounts" className="underline">zurück</Link></div>;
  const s = stats.get(a.id)!;
  const r = a.rules;
  const trades = d.trades.filter((t) => t.accountId === a.id);
  const cashflows = d.cashflows.filter((c) => c.accountId === a.id);
  const reinv = reinvestedFrom(a.id, d.cashflows);
  const chain = accountChain(a.id, d.accounts);
  const chainIds = new Set(chain.map((x) => x.id));
  const chainCf = d.cashflows.filter((c) => c.accountId && chainIds.has(c.accountId));
  const chainCost = chainCf.filter((c) => !isIncome(c.type)).reduce((x, c) => x + c.amount, 0);
  const chainIncome = chainCf.filter((c) => isIncome(c.type)).reduce((x, c) => x + c.amount, 0);
  const eq = s.dd.days.map((x) => ({ date: x.sessionDate, balance: x.eodBalance, liq: x.liqLevel, hwm: x.hwm }));
  const daily = new Map(s.dd.days.map((x) => [x.sessionDate, x.netPnl]));

  const rule = (label: string, v: React.ReactNode) => (
    <div className="flex justify-between gap-3 border-b border-line/50 py-1.5 text-sm">
      <span className="text-muted">{label}</span>
      <span className="num text-right">{v ?? '–'}</span>
    </div>
  );
  const m = (v: number | null | undefined) => (v === null || v === undefined ? '–' : money0(v));

  return (
    <div>
      <PageHeader
        title={a.label}
        sub={
          <span className="flex flex-wrap items-center gap-2">
            <PersonBadge d={d} personId={a.personId} className="!text-sm" /> ·
            <RefTag id={a.refId} className="mr-1" /> {firmName(d, a.firmId)} · {a.accountId} · {a.platform} · {kUsd(a.accountSize)} · {typeLabel(a.type)} <Badge tone={statusTone(a.status)}>{statusLabel(a.status)}</Badge>{a.archived && <Badge tone="warn">archiviert</Badge>}
            {a.tags.map((t) => (
              <Badge key={t}>{t}</Badge>
            ))}
          </span>
        }
        actions={
          <>
            <button className="btn" onClick={() => setTrade('new')}>+ Trade</button>
            <button className="btn" onClick={() => setCf(newCashFlow({ firmId: a.firmId, accountId: a.id }))} disabled={!a.firmId}>+ Cashflow</button>
            <button
              className="btn"
              title="Folge-Account (Eval → PA → Live) anlegen"
              onClick={() => {
                const n = newAccount(a.firmId);
                const next = a.challengeTypeId ? d.challengeTypeById.get(d.challengeTypeById.get(a.challengeTypeId)?.nextTypeId ?? '') : undefined;
                if (next) return setEdit({ ...applyChallengeType({ ...n, purchaseDate: n.purchaseDate }, next), personId: a.personId ?? null, label: `${a.label} ${next.type === 'PA' ? 'PA' : next.type}`, parentAccountId: a.id, platform: a.platform, accountId: '' });
                setEdit({ ...n, personId: a.personId ?? null, label: `${a.label} ${a.type === 'Eval' ? 'PA' : 'Live'}`, type: a.type === 'Eval' ? 'PA' : 'Live', parentAccountId: a.id, accountSize: a.accountSize, startBalance: a.accountSize, platform: a.platform, rules: { ...a.rules, profitTarget: null } });
              }}
            >
              + Folge-Account
            </button>
            <button className="btn" onClick={() => setEdit(a)}>Bearbeiten</button>
            <button className="btn" onClick={() => setAccountArchived(a.id, !a.archived)}>{a.archived ? 'Wiederherstellen' : 'Archivieren'}</button>
            <button
              className="btn btn-danger"
              onClick={async () => {
                if (confirm(`Account „${a.label}“ inkl. ${trades.length} Trades und Zugangsdaten löschen? Cashflows bleiben (ohne Account-Zuordnung).`)) {
                  await deleteAccountCascade(a.id);
                  nav('/accounts');
                }
              }}
            >
              Löschen
            </button>
          </>
        }
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <Kpi label="Balance" value={money0(s.balance)} sub={`Start ${money0(a.startBalance)}`} />
        <Kpi label="Profit" value={money0(s.profit)} tone={s.profit >= 0 ? 'pos' : 'neg'} sub={s.profitTarget ? `Target ${money0(s.profitTarget)} (${pct(s.targetProgressPct, 0)})` : undefined} />
        <Kpi label="Liquidation-Level" value={money0(s.liqLevel)} sub={`HWM ${money0(s.hwm)}${s.dd.locked ? ' · locked' : ''}`} />
        <Kpi label="Abstand Liq." value={money0(s.distanceToLiq)} tone={s.risk === 'red' ? 'neg' : s.risk === 'yellow' ? 'warn' : 'pos'} sub={`${pct(s.bufferPct * 100, 0)} Puffer`} />
        <Kpi label="Trading-Tage" value={s.minTradingDays ? `${s.tradingDays}/${s.minTradingDays}` : s.tradingDays} sub={`${s.tradeCount} Trades`} />
        <Kpi
          label="Payout"
          value={a.type === 'PA' || a.type === 'Live' ? (s.payout.eligible ? money0(s.payout.maxGross) : 'nein') : '–'}
          tone={s.payout.eligible ? 'pos' : undefined}
          sub={
            <>
              {a.type === 'PA' || a.type === 'Live' ? (s.payout.eligible ? `netto ${money0(s.payout.maxNet)} · ${s.payoutsDone} bisher` : s.payout.missing[0]) : null}
              {reinv.payouts > 0 && <div>ausgezahlt {money0(reinv.payouts)} · reinvestiert {money0(reinv.reinvested)}</div>}
            </>
          }
        />
      </div>

      {a.type !== 'Own' || hedge.get(a.id)?.total ? (
        hedge.get(a.id) && <HedgePanel a={a} d={d} h={hedge.get(a.id)!} />
      ) : null}
      {d.accounts.some((x) => x.hedgeAccountId === a.id) && (
        <p className="mt-3 text-[12px] text-muted">
          Hedge-Konto für:{' '}
          {d.accounts.filter((x) => x.hedgeAccountId === a.id).map((x, i) => (
            <span key={x.id}>{i > 0 && ', '}<Link to={`/accounts/${x.id}`} className="text-fg hover:underline underline-offset-4">{x.label}</Link> <Signed v={hedge.get(x.id)?.tradePnl} /></span>
          ))}
        </p>
      )}

      <div className="mt-4">
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'overview', label: 'Übersicht' },
            { value: 'credentials', label: 'Zugangsdaten' },
            { value: 'trades', label: `Trades (${trades.length})` },
            { value: 'daily', label: `Tage (${s.tradingDays})` },
            { value: 'cashflows', label: `Cashflows (${cashflows.length})` },
            { value: 'chain', label: `Kette (${chain.length})` }
          ]}
        />
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <Card title={`Regeln${a.challengeTypeId && d.challengeTypeById.get(a.challengeTypeId) ? ' · ' + d.challengeTypeById.get(a.challengeTypeId)!.name : ' · individuell'}`}>
            {rule('Profit-Target', m(r.profitTarget))}
            {rule('Drawdown', `${DRAWDOWN_TYPES.find((x) => x.value === r.drawdownType)?.label} ${money0(r.maxDrawdown)}`)}
            {rule('Trailing-Lock', r.trailingLock === null || r.trailingLock === undefined ? 'kein' : `Start + ${money0(r.trailingLock)} = ${money0(a.startBalance + r.trailingLock)}`)}
            {rule('Daily Loss Limit', m(r.dailyLossLimit))}
            {rule('Max. Kontrakte', `${r.maxContractsMini ?? '–'} Mini / ${r.maxContractsMicro ?? '–'} Micro`)}
            {rule('Min. Trading-Tage', r.minTradingDays)}
            {rule('Consistency', r.consistencyPct ? `${r.consistencyPct} %` : '–')}
            {r.scalingPlan && rule('Scaling', r.scalingPlan)}
            <div className="mt-3 text-xs font-semibold text-muted">Payout</div>
            {rule('Mindesttage / Min. Profit', `${r.payout.minDays ?? '–'} / ${m(r.payout.minDailyProfit)}`)}
            {rule('Buffer / Cap / Min.', `${m(r.payout.buffer)} / ${m(r.payout.cap)} / ${m(r.payout.minPayout)}`)}
            {rule('Payouts bis Live', r.payout.payoutsToLive)}
            {rule('Kosten', `${money(a.cost.price)}${a.cost.discountCode ? ` (${a.cost.discountCode})` : ''}${a.cost.subscription ? ` · Abo ${money(a.cost.subscriptionAmount ?? 0)} am ${a.cost.billingDay ?? '?'}.` : ''}`)}
            {a.notes && <p className="mt-3 whitespace-pre-wrap text-sm text-muted">{a.notes}</p>}
          </Card>
          <div className="space-y-4 xl:col-span-2">
            <Card title="Equity-Kurve">
              <EquityChart data={eq} />
            </Card>
            <Card title="Tages-PnL">
              <DailyPnlBars data={s.dd.days.map((x) => ({ date: x.sessionDate, pnl: x.netPnl }))} />
            </Card>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Card title="Consistency">
                <div className="text-sm">
                  Größter Tag <b>{money0(s.consistency.largestDay)}</b> von Gesamtprofit <b>{money0(s.consistency.totalProfit)}</b> ={' '}
                  <b className={s.consistency.ok ? 'text-pos' : 'text-neg'}>{s.consistency.ratio === null ? '–' : pct(s.consistency.ratio * 100)}</b>
                  {r.consistencyPct ? ` (Limit ${r.consistencyPct} %)` : ''}
                </div>
                {r.consistencyPct ? (
                  <>
                    <div className="mt-2"><Progress value={((s.consistency.ratio ?? 1) * 100 * 100) / r.consistencyPct} tone={s.consistency.ok ? 'pos' : 'neg'} /></div>
                    {!s.consistency.ok && <div className="mt-2 text-sm text-warn">Noch {money0(s.consistency.profitNeeded)} Profit ohne neuen Rekordtag nötig.</div>}
                  </>
                ) : null}
              </Card>
              <Card title="Payout-Status">
                {a.type === 'PA' || a.type === 'Live' ? (
                  <div className="text-sm">
                    <div>Qualifizierte Tage seit letztem Payout: <b>{s.payout.qualifyingDays}</b></div>
                    <div>Auszahlbar über Buffer: <b>{money0(s.payout.withdrawable)}</b></div>
                    <div>Bisher ausgezahlt: <b>{money0(s.paidOut)}</b> ({s.payoutsDone}×){s.lastPayoutDate ? `, zuletzt ${formatDateDe(s.lastPayoutDate)}` : ''}</div>
                    {s.payout.eligible ? <div className="mt-2 text-pos">Berechtigt: max. {money0(s.payout.maxGross)} brutto / {money0(s.payout.maxNet)} netto</div> : <ul className="mt-2 list-inside list-disc text-warn">{s.payout.missing.map((x) => <li key={x}>{x}</li>)}</ul>}
                  </div>
                ) : (
                  <div className="text-sm text-muted">Nur für PA/Live-Accounts.</div>
                )}
              </Card>
            </div>
            <Card title="Kalender">
              <CalendarHeatmap daily={daily} />
            </Card>
          </div>
        </div>
      )}
      {tab === 'credentials' && <CredentialsPanel accountId={a.id} />}
      {tab === 'trades' && (
        <Card bodyClass="p-0">
          <TradesTable trades={trades} d={d} showAccount={false} onEdit={(t) => setTrade(t)} />
        </Card>
      )}
      {tab === 'daily' && (
        <Card bodyClass="p-0">
          <DataTable<DayRow>
            rows={s.dd.days}
            rowKey={(x) => x.sessionDate}
            initialSort={{ key: 'date', dir: 'desc' }}
            columns={[
              { key: 'date', label: 'Handelstag', sort: (x) => x.sessionDate, render: (x) => formatDateDe(x.sessionDate) },
              { key: 'pnl', label: 'Netto-PnL', align: 'right', sort: (x) => x.netPnl, render: (x) => <span className={x.netPnl >= 0 ? 'text-pos' : 'text-neg'}>{money(x.netPnl)}</span> },
              { key: 'n', label: 'Trades', align: 'right', sort: (x) => x.trades, render: (x) => x.trades },
              { key: 'c', label: 'Kontrakte', align: 'right', sort: (x) => x.contracts, render: (x) => x.contracts },
              { key: 'wd', label: 'Payout', align: 'right', render: (x) => (x.withdrawals ? <span className="text-warn">−{money(x.withdrawals)}</span> : '') },
              { key: 'eod', label: 'EOD-Balance', align: 'right', sort: (x) => x.eodBalance, render: (x) => money(x.eodBalance) },
              { key: 'hwm', label: 'HWM', align: 'right', render: (x) => money(x.hwm) },
              { key: 'liq', label: 'Liq.-Level', align: 'right', render: (x) => money(x.liqLevel) },
              { key: 'dist', label: 'Abstand', align: 'right', render: (x) => money(x.eodBalance - x.liqLevel) },
              { key: 'flags', label: '', render: (x) => <span className="flex gap-1">{x.breached && <Badge tone="neg">Liq.</Badge>}{x.dllBreached && <Badge tone="warn">DLL</Badge>}</span> }
            ]}
          />
        </Card>
      )}
      {tab === 'cashflows' && (
        <Card bodyClass="p-0">
          <CashflowTable rows={cashflows} d={d} onEdit={setCf} />
        </Card>
      )}
      {tab === 'chain' && (
        <Card title={`Kette: Kosten ${money0(chainCost)} · Ertrag ${money0(chainIncome)} · Netto ${money0(chainIncome - chainCost)}`}>
          <div className="flex flex-wrap items-center gap-2">
            {chain.map((c, i) => {
              const cs = stats.get(c.id);
              const cost = d.cashflows.filter((x) => x.accountId === c.id && !isIncome(x.type)).reduce((x, y) => x + y.amount, 0);
              const inc = d.cashflows.filter((x) => x.accountId === c.id && isIncome(x.type)).reduce((x, y) => x + y.amount, 0);
              return (
                <div key={c.id} className="flex items-center gap-2">
                  {i > 0 && <span className="text-muted">→</span>}
                  <Link to={`/accounts/${c.id}`} className={`card block px-3 py-2 ${c.id === a.id ? 'border-fg' : ''}`}>
                    <div className="text-sm font-medium">{c.label}</div>
                    <div className="text-xs text-muted">{typeLabel(c.type)} · <Badge tone={statusTone(c.status)}>{statusLabel(c.status)}</Badge></div>
                    <div className="num mt-1 text-xs">Kosten {money0(cost)} · Ertrag {money0(inc)} · PnL {money0(cs?.tradingPnl)}</div>
                  </Link>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {edit && <AccountForm initial={edit} d={d} onClose={() => setEdit(null)} />}
      {cf && <CashFlowForm initial={cf} d={d} onClose={() => setCf(null)} />}
      {trade && <TradeForm initial={trade === 'new' ? undefined : trade} defaultAccountId={a.id} d={d} onClose={() => setTrade(null)} />}
    </div>
  );
}
