import { Check, Eye, Pencil, RotateCcw } from 'lucide-react';
import { EditFrame, useDragMove } from '../components/EditFrame';
import { defaultLayout, KPI_DEFS, moveItem, normalizeLayout, SIZE_CLASS, SIZE_CYCLE, stepItem, WIDGET_DEFS, type DashboardLayout } from '../lib/dashboardLayout';
import { fundingTotals } from '../lib/calc/funding';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAccountStats, useData, useHedge, firmName } from '../state/data';
import { useFiltered, useFilters } from '../state/filters';
import { useSettings, updateSettings } from '../state/settings';
import { FilterBar } from '../components/FilterBar';
import { Card, Empty, Kpi, PageHeader, Select } from '../components/ui';
import { CalendarHeatmap } from '../components/CalendarHeatmap';
import { CumulativeCashflowChart, EquityChart, MonthlyChart, SignedBarChart } from '../components/charts';
import { RiskTable } from '../components/RiskTable';
import { PersonTable } from '../components/PersonTable';
import { cashTotals, costPerOutcome, fundedCapital, isActive, isIncome, passRates, signedCf } from '../lib/calc/metrics';
import { monthlySubscriptionCost } from '../lib/calc/subscriptions';
import { usdToEur } from '../lib/calc/fx';
import { berlinHour, weekdayOf } from '../lib/calc/time';
import { round2 } from '../lib/calc/pnl';
import { money0, pct } from '../lib/format';
import { loadDemoData } from '../db/demo';

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

export default function Dashboard() {
  const d = useData();
  const stats = useAccountStats(d);
  const f = useFiltered(d);
  const hedge = useHedge(d);
  const { filters: flt } = useFilters();
  const settings = useSettings();
  const { patch } = useFilters();
  const ccy = settings.displayCurrency;
  const [equityAcc, setEquityAcc] = useState('');
  const [heatAcc, setHeatAcc] = useState('');
  const [editing, setEditing] = useState(false);
  const layout = useMemo(() => normalizeLayout(settings.dashboard), [settings.dashboard]);
  const save = (l: DashboardLayout) => updateSettings({ dashboard: l });
  const kpiDrag = useDragMove((from, to) => save({ ...layout, kpis: moveItem(layout.kpis, from, to) }));
  const widgetDrag = useDragMove((from, to) => save({ ...layout, widgets: moveItem(layout.widgets, from, to) }));

  const conv = (usd: number, date: string) => (ccy === 'EUR' ? usdToEur(usd, date, d.fxRates) : usd);
  const inRange = (date: string) => (!flt.from || date >= flt.from) && (!flt.to || date <= flt.to);
  let hedgeTotal = 0;
  for (const a of f.accounts) {
    const h = hedge.get(a.id);
    if (!h) continue;
    for (const t of h.trades) if (inRange(t.sessionDate)) hedgeTotal += conv(t.netPnl, t.sessionDate);
    for (const e of d.hedgeEntries) if (e.accountId === a.id && inRange(e.date)) hedgeTotal += conv(e.amount, e.date);
  }

  const m = useMemo(() => {
    const totals = cashTotals(f.cashflows, ccy, d.fxRates);
    const accs = f.accounts;
    const rates = passRates(accs, d.cashflows);
    const subCost = monthlySubscriptionCost(accs);
    const counts = {
      active: accs.filter(isActive).length,
      eval: accs.filter((a) => a.type === 'Eval' && isActive(a)).length,
      pa: accs.filter((a) => a.type === 'PA' && isActive(a)).length,
      live: accs.filter((a) => a.type === 'Live' && isActive(a)).length,
      blown: accs.filter((a) => a.status === 'failed' || a.status === 'violation').length
    };
    const accIds = new Set(accs.map((a) => a.id));
    const paWithPayout = new Set(d.cashflows.filter((c) => c.type === 'Payout' && c.accountId && accIds.has(c.accountId)).map((c) => c.accountId)).size;
    const pnlByType = { Eval: 0, PA: 0, Own: 0 } as Record<string, number>;
    let copierNet = 0;
    for (const t of f.trades) {
      const a = d.accountById.get(t.accountId);
      const v = conv(t.netPnl, t.sessionDate);
      const k = a?.type === 'Live' ? 'PA' : a?.type ?? 'Own';
      pnlByType[k] = (pnlByType[k] ?? 0) + v;
      if (t.copierGroupId) copierNet += v;
    }
    // cumulative cashflow
    let c = 0,
      i = 0;
    const byDate = new Map<string, { costs: number; income: number }>();
    for (const cf of f.cashflows) {
      const v = signedCf(cf, ccy, d.fxRates);
      const e = byDate.get(cf.date) ?? { costs: 0, income: 0 };
      if (v < 0) e.costs += v;
      else e.income += v;
      byDate.set(cf.date, e);
    }
    const cum = [...byDate.entries()]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([date, e]) => {
        c += e.costs;
        i += e.income;
        return { date, costs: round2(c), income: round2(i), net: round2(c + i) };
      });
    // net per firm
    const perFirm = new Map<string, number>();
    for (const cf of f.cashflows) perFirm.set(cf.firmId, (perFirm.get(cf.firmId) ?? 0) + signedCf(cf, ccy, d.fxRates));
    const firmData = [...perFirm.entries()].map(([id, v]) => ({ name: firmName(d, id), value: round2(v) })).sort((a, b) => b.value - a.value);
    // monthly
    const monthly = new Map<string, { costs: number; income: number }>();
    for (const cf of f.cashflows) {
      const k = cf.date.slice(0, 7);
      const e = monthly.get(k) ?? { costs: 0, income: 0 };
      const v = signedCf(cf, ccy, d.fxRates);
      if (isIncome(cf.type)) e.income += v;
      else e.costs += -v;
      monthly.set(k, e);
    }
    const monthData = [...monthly.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([month, e]) => ({ month, costs: round2(e.costs), income: round2(e.income) }));
    // pnl by instrument / weekday / hour
    const byInst = new Map<string, number>();
    const byWd = new Map<number, number>();
    const byHour = new Map<number, number>();
    const daily = new Map<string, number>();
    for (const t of f.trades) {
      const v = conv(t.netPnl, t.sessionDate);
      byInst.set(t.rootSymbol, (byInst.get(t.rootSymbol) ?? 0) + v);
      const wd = weekdayOf(t.sessionDate);
      byWd.set(wd, (byWd.get(wd) ?? 0) + v);
      const h = berlinHour(t.entryTime);
      byHour.set(h, (byHour.get(h) ?? 0) + v);
    }
    for (const t of f.trades) if (!heatAcc || t.accountId === heatAcc) daily.set(t.sessionDate, round2((daily.get(t.sessionDate) ?? 0) + conv(t.netPnl, t.sessionDate)));
    return {
      totals,
      rates,
      subCost,
      counts,
      costPerPass: costPerOutcome(totals.invested, rates.evalToPa.passed),
      costPerPayout: costPerOutcome(totals.invested, paWithPayout),
      funded: fundedCapital(accs),
      pnlByType,
      copierNet,
      cum,
      firmData,
      monthData,
      inst: [...byInst.entries()].map(([name, value]) => ({ name, value: round2(value) })).sort((a, b) => b.value - a.value),
      wd: [1, 2, 3, 4, 5].map((w) => ({ name: WD[w], value: round2(byWd.get(w) ?? 0) })),
      hour: [...byHour.entries()].sort(([a], [b]) => a - b).map(([h, value]) => ({ name: `${String(h).padStart(2, '0')}h`, value: round2(value) })),
      daily
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f, d, ccy, heatAcc]);

  const activeStats = f.accounts.filter(isActive).map((a) => stats.get(a.id)!).filter(Boolean);
  const eqId = equityAcc || activeStats.find((s) => s.tradeCount)?.account.id || '';
  const eqStats = stats.get(eqId);
  const eqData = eqStats?.dd.days.map((x) => ({ date: x.sessionDate, balance: x.eodBalance, liq: x.liqLevel, hwm: x.hwm })) ?? [];

  if (!d.ready) return null;
  if (!d.accounts.length && !d.cashflows.length)
    return (
      <div>
        <PageHeader title="Dashboard" />
        <Card>
          <Empty>
            <p className="mb-4">Noch keine Daten. Lege Firmen und Accounts an – oder lade Demo-Daten.</p>
            <button className="btn btn-primary" onClick={() => loadDemoData()}>
              Demo-Daten laden
            </button>
          </Empty>
        </Card>
      </div>
    );

  const t = m.totals;
  const fund = fundingTotals(f.cashflows, ccy, d.fxRates);
  const kpiEl: Record<string, React.ReactNode> = {
    invested: (
      <Kpi label="Gesamt investiert" value={money0(t.invested, ccy)} sub={`Startinvest ${money0(fund.capital, ccy)} · aus Payouts ${money0(fund.reinvested, ccy)}`} />
    ),
    paidOut: (
      <Kpi label="Gesamt ausgezahlt" value={money0(t.payouts, ccy)} sub={`reinvestiert ${money0(fund.reinvested, ccy)} · Cash-out ${money0(fund.cashOut, ccy)}`} tone="pos" />
    ),
    net: (
      <Kpi label="Netto" value={money0(t.net, ccy)} tone={t.net >= 0 ? 'pos' : 'neg'} sub={`ROI ${pct(t.roiPct)}`} />
    ),
    subs: (
      <Kpi label="Laufende Abos / Monat" value={money0(m.subCost)} sub={<Link to="/subscriptions" className="underline">Abo-Übersicht</Link>} />
    ),
    funded: (
      <Kpi label="Funded-Kapital aktiv" value={money0(m.funded)} sub={`${m.counts.pa} PA · ${m.counts.live} Live`} />
    ),
    accounts: (
      <Kpi label="Accounts" value={`${m.counts.active} aktiv`} sub={`${m.counts.eval} Eval · ${m.counts.pa} PA · ${m.counts.live} Live · ${m.counts.blown} gesprengt`} />
    ),
    passRate: (
      <Kpi label="Pass-Rate Eval→PA" value={pct(m.rates.evalToPa.rate, 0)} sub={`${m.rates.evalToPa.passed} bestanden / ${m.rates.evalToPa.failed} nicht`} />
    ),
    paPayout: (
      <Kpi label="PA→1. Payout" value={pct(m.rates.paToFirstPayout.rate, 0)} sub={`${m.rates.paToFirstPayout.hit} / ${m.rates.paToFirstPayout.hit + m.rates.paToFirstPayout.failed} · PA→Live ${pct(m.rates.paToLive.rate, 0)}`} />
    ),
    capital: (
      <Kpi
          label="Startinvestment"
          value={money0(fund.capital, ccy)}
          tone={fund.atRisk > 0 ? 'warn' : 'pos'}
          sub={fund.atRisk > 0 ? `noch ${money0(fund.atRisk, ccy)} nicht zurückverdient` : `zurückverdient · ROI darauf ${pct(fund.roiOnCapitalPct, 0)}`}
        />
    ),
    costPerPass: (
      <Kpi label="Ø Kosten / bestandenes Eval" value={money0(m.costPerPass, ccy)} sub={`Ø Kosten / 1. Payout ${money0(m.costPerPayout, ccy)}`} />
    ),
    tradingPnl: (
      <Kpi
          label="Trading-PnL"
          value={money0(m.pnlByType.Eval + m.pnlByType.PA + m.pnlByType.Own, ccy)}
          sub={`Eval ${money0(m.pnlByType.Eval, ccy)} · PA ${money0(m.pnlByType.PA, ccy)} · Eigen ${money0(m.pnlByType.Own, ccy)}`}
        />
    ),
    hedge: (
      <Kpi label="Hedge-Ergebnis" value={(hedgeTotal > 0 ? '+' : '') + money0(hedgeTotal, ccy)} tone={hedgeTotal >= 0 ? 'pos' : 'neg'} sub={<>Netto inkl. Hedge {money0(t.net + hedgeTotal, ccy)} · Copier {money0(m.copierNet, ccy)}</>} />
    ),
  };
  const widgetEl: Record<string, React.ReactNode> = {
    persons: d.persons.length > 0 && (
      <Card title="Pro Kunde" bodyClass="p-0" actions={<Link to="/persons" className="font-mono text-[11px] uppercase tracking-wider text-muted hover:text-fg">Kunden-CRM →</Link>}>
        <PersonTable d={d} accounts={f.accounts} cashflows={f.cashflows} trades={f.trades} stats={stats} ccy={ccy} onSelect={(pid) => patch({ personIds: [pid] })} />
      </Card>
    ),
    risk: (
      <Card title="Risiko – aktive Accounts" bodyClass="p-0" actions={<Link to="/risk" className="font-mono text-[11px] uppercase tracking-wider text-muted hover:text-fg">Vollansicht →</Link>}>
        <RiskTable stats={activeStats} d={d} />
      </Card>
    ),
    cumCashflow: <Card title="Kumulierter Cashflow">{m.cum.length ? <CumulativeCashflowChart data={m.cum} ccy={ccy} /> : <Empty>Keine Cashflows</Empty>}</Card>,
    monthly: <Card title="Monatliche Kosten & Payouts">{m.monthData.length ? <MonthlyChart data={m.monthData} ccy={ccy} /> : <Empty>Keine Cashflows</Empty>}</Card>,
    firmNet: <Card title="Netto pro Firma">{m.firmData.length ? <SignedBarChart data={m.firmData} ccy={ccy} layout="vertical" height={Math.max(160, m.firmData.length * 44)} /> : <Empty>–</Empty>}</Card>,
    equity: (
      <Card
        title="Equity-Kurve & Liquidation-Level (USD)"
        actions={<Select className="!w-56" value={eqId} onChange={(e) => setEquityAcc(e.target.value)} options={f.accounts.filter((a) => stats.get(a.id)?.tradeCount).map((a) => ({ value: a.id, label: a.label }))} />}
      >
        <EquityChart data={eqData} />
      </Card>
    ),
    calendar: (
      <Card
        title="Kalender – Tages-PnL"
        actions={<Select className="!w-56" value={heatAcc} onChange={(e) => setHeatAcc(e.target.value)} options={[{ value: '', label: 'Alle Accounts' }, ...f.accounts.map((a) => ({ value: a.id, label: a.label }))]} />}
      >
        <CalendarHeatmap daily={m.daily} ccy={ccy} />
      </Card>
    ),
    pnlInstrument: <Card title="PnL nach Instrument">{m.inst.length ? <SignedBarChart data={m.inst} ccy={ccy} /> : <Empty>–</Empty>}</Card>,
    pnlWeekday: <Card title="PnL nach Wochentag">{f.trades.length ? <SignedBarChart data={m.wd} ccy={ccy} /> : <Empty>–</Empty>}</Card>,
    pnlHour: <Card title="PnL nach Uhrzeit (Entry, Berlin)">{m.hour.length ? <SignedBarChart data={m.hour} ccy={ccy} /> : <Empty>–</Empty>}</Card>
  };
  return (
    <div>
      <PageHeader
        title="Dashboard"
        sub={`${f.accounts.length} Accounts · ${f.trades.length} Trades · ${f.cashflows.length} Cashflows im Filter`}
        actions={
          <div className="flex items-center gap-2">
          <button className={`btn ${editing ? 'btn-primary' : ''}`} onClick={() => setEditing(!editing)}>
            {editing ? <><Check size={14} className="mr-1.5 inline" />Fertig</> : <><Pencil size={14} className="mr-1.5 inline" />Dashboard bearbeiten</>}
          </button>
          <div className="flex items-center gap-1 rounded-md border border-line p-0.5">
            {(['USD', 'EUR'] as const).map((c) => (
              <button key={c} className={`rounded px-3 py-1 text-sm ${ccy === c ? 'bg-fg text-bg' : 'text-muted hover:text-fg'}`} onClick={() => updateSettings({ displayCurrency: c })}>
                {c}
              </button>
            ))}
          </div>
          </div>
        }
      />
      {editing && (
        <div className="mb-4 rounded-md border border-dashed border-fg/40 bg-panel px-4 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[13px]">Bearbeitungsmodus: Kacheln ziehen oder mit ↑ ↓ verschieben, Breite umschalten (1/1 · 1/2 · 1/3), mit dem Auge ausblenden.</span>
            <button className="btn btn-sm ml-auto" onClick={() => { if (confirm('Dashboard auf Standard zurücksetzen?')) save(defaultLayout()); }}>
              <RotateCcw size={13} className="mr-1 inline" />Standard
            </button>
          </div>
          {[...layout.kpis.filter((k) => !k.visible).map((k) => ({ ...k, kind: 'kpi' as const, label: KPI_DEFS.find((x) => x.id === k.id)?.label })), ...layout.widgets.filter((w) => !w.visible).map((w) => ({ ...w, kind: 'widget' as const, label: WIDGET_DEFS.find((x) => x.id === w.id)?.label }))].length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
              <span className="lbl !mb-0">Ausgeblendet</span>
              {layout.kpis.filter((k) => !k.visible).map((k) => (
                <button key={k.id} className="btn btn-sm" onClick={() => save({ ...layout, kpis: layout.kpis.map((x) => (x.id === k.id ? { ...x, visible: true } : x)) })}>
                  <Eye size={13} className="mr-1 inline" />{KPI_DEFS.find((x) => x.id === k.id)?.label}
                </button>
              ))}
              {layout.widgets.filter((w) => !w.visible).map((w) => (
                <button key={w.id} className="btn btn-sm" onClick={() => save({ ...layout, widgets: layout.widgets.map((x) => (x.id === w.id ? { ...x, visible: true } : x)) })}>
                  <Eye size={13} className="mr-1 inline" />{WIDGET_DEFS.find((x) => x.id === w.id)?.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <FilterBar d={d} />
      {ccy === 'EUR' && !d.fxRates.length && <div className="mb-3 text-sm text-warn">Keine EUR-Kurse gepflegt – Umrechnung mit 1,0. Kurse unter Einstellungen pflegen.</div>}

      <div className={`grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6 ${editing ? 'gap-y-7 pt-2' : ''}`}>
        {layout.kpis.filter((k) => k.visible).map((k) => (
          <EditFrame
            key={k.id}
            editing={editing}
            onHide={() => save({ ...layout, kpis: layout.kpis.map((x) => (x.id === k.id ? { ...x, visible: false } : x)) })}
            onUp={() => save({ ...layout, kpis: stepItem(layout.kpis, k.id, -1) })}
            onDown={() => save({ ...layout, kpis: stepItem(layout.kpis, k.id, 1) })}
            drag={kpiDrag.bind(k.id)}
            isDragging={kpiDrag.dragId === k.id}
            isOver={kpiDrag.overId === k.id}
          >
            {kpiEl[k.id]}
          </EditFrame>
        ))}
      </div>

      <div className={`mt-4 grid grid-cols-1 gap-4 xl:grid-cols-6 ${editing ? 'gap-y-7 pt-2' : ''}`}>
        {layout.widgets.filter((w) => w.visible && widgetEl[w.id]).map((w) => (
          <EditFrame
            key={w.id}
            editing={editing}
            className={`min-w-0 ${SIZE_CLASS[w.size ?? 'full']}`}
            label={WIDGET_DEFS.find((x) => x.id === w.id)?.label ?? w.id}
            size={w.size ?? 'full'}
            onSize={() => save({ ...layout, widgets: layout.widgets.map((x) => (x.id === w.id ? { ...x, size: SIZE_CYCLE[(SIZE_CYCLE.indexOf(x.size ?? 'full') + 1) % SIZE_CYCLE.length] } : x)) })}
            onHide={() => save({ ...layout, widgets: layout.widgets.map((x) => (x.id === w.id ? { ...x, visible: false } : x)) })}
            onUp={() => save({ ...layout, widgets: stepItem(layout.widgets, w.id, -1) })}
            onDown={() => save({ ...layout, widgets: stepItem(layout.widgets, w.id, 1) })}
            drag={widgetDrag.bind(w.id)}
            isDragging={widgetDrag.dragId === w.id}
            isOver={widgetDrag.overId === w.id}
          >
            {widgetEl[w.id]}
          </EditFrame>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted">
        Risiko-Werte basieren immer auf der vollständigen Trade-Historie (aktueller Zustand); Zeitraum-Filter wirken auf KPIs und Charts. Beträge {ccy === 'EUR' ? 'in EUR zum Monatskurs' : 'in USD'}.
      </p>
    </div>
  );
}
