import { DRAWDOWN_TYPES, type AccountRules } from '../db/types';
import { Field, Input, NumInput, Select } from './ui';

export function RulesEditor({ rules: r, onChange, showPayout = true }: { rules: AccountRules; onChange: (r: AccountRules) => void; showPayout?: boolean }) {
  const setR = (p: Partial<AccountRules>) => onChange({ ...r, ...p });
  const setP = (p: Partial<AccountRules['payout']>) => onChange({ ...r, payout: { ...r.payout, ...p } });
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Field label="Profit-Target $">
          <NumInput value={r.profitTarget} onChange={(v) => setR({ profitTarget: v })} />
        </Field>
        <Field label="Drawdown-Typ">
          <Select value={r.drawdownType} onChange={(e) => setR({ drawdownType: e.target.value as AccountRules['drawdownType'] })} options={DRAWDOWN_TYPES} />
        </Field>
        <Field label="Max. Drawdown $">
          <NumInput value={r.maxDrawdown} onChange={(v) => setR({ maxDrawdown: v ?? 0 })} />
        </Field>
        <Field label="Trailing-Lock (Start + X $)" hint="leer = kein Lock">
          <NumInput value={r.trailingLock} onChange={(v) => setR({ trailingLock: v })} />
        </Field>
        <Field label="Daily Loss Limit $">
          <NumInput value={r.dailyLossLimit} onChange={(v) => setR({ dailyLossLimit: v })} />
        </Field>
        <Field label="Max. Kontrakte Mini / Micro">
          <div className="flex gap-2">
            <NumInput value={r.maxContractsMini} onChange={(v) => setR({ maxContractsMini: v })} />
            <NumInput value={r.maxContractsMicro} onChange={(v) => setR({ maxContractsMicro: v })} />
          </div>
        </Field>
        <Field label="Min. Trading-Tage">
          <NumInput value={r.minTradingDays} onChange={(v) => setR({ minTradingDays: v })} />
        </Field>
        <Field label="Consistency %" hint="größter Tag ≤ X % vom Profit">
          <NumInput value={r.consistencyPct} onChange={(v) => setR({ consistencyPct: v })} />
        </Field>
      </div>
      {showPayout && (
        <details className="mt-3 rounded border border-line px-3 py-2">
          <summary className="cursor-pointer text-[12px] text-muted">Payout-Regeln &amp; Scaling (PA/Live)</summary>
          <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-6">
            <Field label="Mindesttage">
              <NumInput value={r.payout.minDays} onChange={(v) => setP({ minDays: v })} />
            </Field>
            <Field label="Min. Profit/Tag $">
              <NumInput value={r.payout.minDailyProfit} onChange={(v) => setP({ minDailyProfit: v })} />
            </Field>
            <Field label="Buffer über Start $">
              <NumInput value={r.payout.buffer} onChange={(v) => setP({ buffer: v })} />
            </Field>
            <Field label="Payout-Cap $">
              <NumInput value={r.payout.cap} onChange={(v) => setP({ cap: v })} />
            </Field>
            <Field label="Min. Payout $">
              <NumInput value={r.payout.minPayout} onChange={(v) => setP({ minPayout: v })} />
            </Field>
            <Field label="Payouts bis Live">
              <NumInput value={r.payout.payoutsToLive} onChange={(v) => setP({ payoutsToLive: v })} />
            </Field>
            <Field label="Scaling-Plan" className="col-span-2 md:col-span-6">
              <Input value={r.scalingPlan ?? ''} onChange={(e) => setR({ scalingPlan: e.target.value })} />
            </Field>
          </div>
        </details>
      )}
    </>
  );
}
