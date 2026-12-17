import { Link } from 'react-router-dom';
import { RefTag } from './RefTag';
import type { AccountStats } from '../lib/calc/account';
import { distanceIn, RISK_REF_ROOTS } from '../lib/calc/account';
import type { AppData } from '../state/data';
import { firmName } from '../state/data';
import { money0, num, pct } from '../lib/format';
import { Badge, DataTable, Progress, type Column } from './ui';
import { PersonBadge } from './PersonBadge';
import { personName } from '../state/data';

const light = (r: AccountStats['risk']) => (r === 'red' ? 'bg-neg' : r === 'yellow' ? 'bg-warn' : 'bg-pos');
const lightLabel = (r: AccountStats['risk']) => (r === 'red' ? 'Rot' : r === 'yellow' ? 'Gelb' : 'Grün');

export function RiskTable({ stats, d }: { stats: AccountStats[]; d: AppData }) {
  const cols: Column<AccountStats>[] = [
    {
      key: 'risk',
      label: 'Ampel',
      sort: (s) => (s.risk === 'red' ? 0 : s.risk === 'yellow' ? 1 : 2),
      render: (s) => (
        <span className="inline-flex items-center gap-1.5" title={s.riskReasons.join(', ') || 'ok'}>
          <span className={`inline-block h-3 w-3 rounded-full ${light(s.risk)}`} />
          <span className="text-xs text-muted">{lightLabel(s.risk)}</span>
        </span>
      )
    },
    {
      key: 'person',
      label: 'Kunde',
      sort: (s) => personName(d, s.account.personId),
      render: (s) => <PersonBadge d={d} personId={s.account.personId} />
    },
    {
      key: 'acc',
      label: 'Account',
      sort: (s) => s.account.label,
      render: (s) => (
        <div className="min-w-[190px]">
          <RefTag id={s.account.refId} className="mr-2" />
          <Link to={`/accounts/${s.account.id}`} className="font-medium hover:underline underline-offset-4">
            {s.account.label}
          </Link>
          <div className="whitespace-nowrap text-[11px] text-muted">
            {firmName(d, s.account.firmId)} · {s.account.type} · {s.account.rules.drawdownType.toUpperCase()}
            {s.dd.locked ? ' · locked' : ''}
          </div>
        </div>
      )
    },
    { key: 'bal', label: 'Balance', align: 'right', sort: (s) => s.balance, render: (s) => money0(s.balance) },
    { key: 'liq', label: 'Liq.-Level', align: 'right', sort: (s) => s.liqLevel, render: (s) => money0(s.liqLevel) },
    {
      key: 'dist',
      label: 'Abstand $',
      align: 'right',
      sort: (s) => s.distanceToLiq,
      render: (s) => (
        <div>
          <div className={s.bufferPct < 0.25 ? 'text-neg' : s.bufferPct < 0.5 ? 'text-warn' : ''}>{money0(s.distanceToLiq)}</div>
          <div className="text-[11px] text-muted">{pct(s.bufferPct * 100, 0)}</div>
        </div>
      )
    },
    {
      key: 'pts',
      label: 'Punkte NQ / MNQ / ES / MES',
      align: 'right',
      render: (s) => (
        <span className="text-xs">
          {RISK_REF_ROOTS.map((r) => num(distanceIn(Math.max(0, s.distanceToLiq), d.instrumentByRoot.get(r))?.points ?? null, 1)).join(' / ')}
        </span>
      )
    },
    {
      key: 'ticks',
      label: 'Ticks NQ / ES',
      align: 'right',
      render: (s) => <span className="text-xs">{['NQ', 'ES'].map((r) => num(distanceIn(Math.max(0, s.distanceToLiq), d.instrumentByRoot.get(r))?.ticks ?? null, 0)).join(' / ')}</span>
    },
    {
      key: 'dll',
      label: 'Abstand DLL',
      align: 'right',
      sort: (s) => s.dllRemaining ?? Infinity,
      render: (s) => (s.dllRemaining === null ? <span className="text-muted">–</span> : <span className={s.dllRemaining < (s.account.rules.dailyLossLimit ?? 0) * 0.5 ? 'text-warn' : ''}>{money0(s.dllRemaining)}</span>)
    },
    {
      key: 'target',
      label: 'Profit-Target',
      sort: (s) => s.targetProgressPct ?? -1,
      render: (s) =>
        s.profitTarget ? (
          <div className="w-28">
            <div className="flex justify-between text-[11px]">
              <span>{money0(s.profit)}</span>
              <span className="text-muted">{pct(s.targetProgressPct, 0)}</span>
            </div>
            <Progress value={s.targetProgressPct} tone={(s.targetProgressPct ?? 0) >= 100 ? 'pos' : 'accent'} />
          </div>
        ) : (
          <span className="text-muted">–</span>
        )
    },
    {
      key: 'days',
      label: 'Tage',
      align: 'center',
      sort: (s) => s.tradingDays,
      render: (s) =>
        s.minTradingDays ? <span className={s.tradingDays >= s.minTradingDays ? 'text-pos' : ''}>{s.tradingDays}/{s.minTradingDays}</span> : <span>{s.tradingDays}</span>
    },
    {
      key: 'cons',
      label: 'Consistency',
      sort: (s) => s.consistency.ratio ?? 0,
      render: (s) =>
        s.consistency.limitPct ? (
          <div className="text-xs">
            <span className={s.consistency.ok ? 'text-pos' : 'text-neg'}>
              {s.consistency.ratio === null ? '–' : pct(s.consistency.ratio * 100, 0)} / {s.consistency.limitPct} %
            </span>
            {!s.consistency.ok && s.consistency.profitNeeded > 0 && <div className="text-muted">+{money0(s.consistency.profitNeeded)} nötig</div>}
          </div>
        ) : (
          <span className="text-xs text-muted">{s.consistency.ratio === null ? '–' : pct(s.consistency.ratio * 100, 0)}</span>
        )
    },
    {
      key: 'payout',
      label: 'Payout',
      sort: (s) => s.payout.maxGross,
      render: (s) =>
        s.account.type === 'PA' || s.account.type === 'Live' ? (
          s.payout.eligible ? (
            <div>
              <Badge tone="pos">ja</Badge> <span className="num text-xs">{money0(s.payout.maxGross)}</span>
              <div className="text-[11px] text-muted">netto {money0(s.payout.maxNet)}</div>
            </div>
          ) : (
            <div className="w-[220px] whitespace-normal">
              <Badge tone="warn">nein</Badge>
              <div className="text-[11px] leading-tight text-muted">{s.payout.missing.join(' · ')}</div>
            </div>
          )
        ) : (
          <span className="text-muted">–</span>
        )
    }
  ];
  return <DataTable rows={stats} columns={cols} rowKey={(s) => s.account.id} initialSort={{ key: 'risk', dir: 'asc' }} empty="Keine aktiven Accounts" />;
}
