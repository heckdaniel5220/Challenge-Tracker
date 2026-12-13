import { useState } from 'react';
import { db, uid } from '../db/db';
import { ACCOUNT_SIZES, ACCOUNT_STATUSES, ACCOUNT_TYPES, DRAWDOWN_TYPES, PLATFORMS, type Account } from '../db/types';
import type { AppData } from '../state/data';
import { todayBerlin } from '../lib/calc/time';
import { Field, Input, Modal, NumInput, Select, TagInput } from './ui';

export function newAccount(firmId = ''): Account {
  return {
    id: uid(),
    firmId,
    personId: null,
    label: '',
    accountId: '',
    platform: 'Tradovate',
    accountSize: 50000,
    type: 'Eval',
    status: 'active',
    purchaseDate: todayBerlin(),
    cost: { price: 0, subscription: false, subscriptionAmount: null, billingDay: null, activationFee: 0 },
    rules: { profitTarget: 3000, drawdownType: 'eod', maxDrawdown: 2000, trailingLock: 0, dailyLossLimit: null, minTradingDays: null, consistencyPct: null, payout: {} },
    startBalance: 50000,
    currentBalance: null,
    highWaterMark: null,
    parentAccountId: null,
    copierGroupId: null,
    tags: [],
    notes: ''
  };
}

export function AccountForm({ initial, d, onClose }: { initial: Account; d: AppData; onClose: () => void }) {
  const [a, setA] = useState<Account>(initial);
  const r = a.rules;
  const setR = (p: Partial<Account['rules']>) => setA({ ...a, rules: { ...a.rules, ...p } });
  const setP = (p: Partial<Account['rules']['payout']>) => setA({ ...a, rules: { ...a.rules, payout: { ...a.rules.payout, ...p } } });
  const setC = (p: Partial<Account['cost']>) => setA({ ...a, cost: { ...a.cost, ...p } });
  const save = async () => {
    if (!a.label.trim()) return alert('Label fehlt');
    if (a.type !== 'Own' && !a.firmId) return alert('Firma wählen');
    await db.accounts.put({ ...a, label: a.label.trim() });
    onClose();
  };
  const isNew = !d.accountById.has(initial.id);
  return (
    <Modal
      title={isNew ? 'Neuer Account' : `Account bearbeiten: ${initial.label}`}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button className="btn btn-primary" onClick={save}>
            Speichern
          </button>
        </>
      }
    >
      <h4 className="mb-2 text-sm font-semibold">Stammdaten</h4>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Field label="Firma">
          <Select value={a.firmId} onChange={(e) => setA({ ...a, firmId: e.target.value })} options={[{ value: '', label: '– (Eigenkonto/Broker)' }, ...d.firms.map((f) => ({ value: f.id, label: f.name }))]} />
        </Field>
        <Field label="Person (registriert auf)">
          <Select value={a.personId ?? ''} onChange={(e) => setA({ ...a, personId: e.target.value || null })} options={[{ value: '', label: '– keine –' }, ...d.persons.map((p) => ({ value: p.id, label: p.name }))]} />
        </Field>
        <Field label="Label *">
          <Input value={a.label} onChange={(e) => setA({ ...a, label: e.target.value })} />
        </Field>
        <Field label="Account-ID">
          <Input value={a.accountId} placeholder="APEX-12345-07" onChange={(e) => setA({ ...a, accountId: e.target.value })} />
        </Field>
        <Field label="Plattform">
          <Select value={a.platform} onChange={(e) => setA({ ...a, platform: e.target.value })} options={PLATFORMS.map((p) => ({ value: p, label: p }))} />
        </Field>
        <Field label="Größe">
          <Select
            value={String(a.accountSize)}
            onChange={(e) => {
              const s = Number(e.target.value);
              setA({ ...a, accountSize: s, startBalance: a.startBalance === a.accountSize ? s : a.startBalance });
            }}
            options={ACCOUNT_SIZES.map((s) => ({ value: String(s), label: `${s / 1000}k` }))}
          />
        </Field>
        <Field label="Typ">
          <Select value={a.type} onChange={(e) => setA({ ...a, type: e.target.value as Account['type'] })} options={ACCOUNT_TYPES} />
        </Field>
        <Field label="Status">
          <Select value={a.status} onChange={(e) => setA({ ...a, status: e.target.value as Account['status'] })} options={ACCOUNT_STATUSES} />
        </Field>
        <Field label="Kaufdatum">
          <Input type="date" value={a.purchaseDate} onChange={(e) => setA({ ...a, purchaseDate: e.target.value })} />
        </Field>
      </div>

      <h4 className="mb-2 mt-5 text-sm font-semibold">Kosten</h4>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        <Field label="Kaufpreis $">
          <NumInput value={a.cost.price} onChange={(v) => setC({ price: v ?? 0 })} />
        </Field>
        <Field label="Rabattcode">
          <Input value={a.cost.discountCode ?? ''} onChange={(e) => setC({ discountCode: e.target.value })} />
        </Field>
        <Field label="Abo monatlich">
          <Select value={a.cost.subscription ? '1' : '0'} onChange={(e) => setC({ subscription: e.target.value === '1' })} options={[{ value: '0', label: 'nein' }, { value: '1', label: 'ja' }]} />
        </Field>
        <Field label="Abo-Betrag $">
          <NumInput value={a.cost.subscriptionAmount} onChange={(v) => setC({ subscriptionAmount: v })} disabled={!a.cost.subscription} />
        </Field>
        <Field label="Abrechnungstag">
          <NumInput value={a.cost.billingDay} onChange={(v) => setC({ billingDay: v })} disabled={!a.cost.subscription} />
        </Field>
        <Field label="Aktivierung $">
          <NumInput value={a.cost.activationFee} onChange={(v) => setC({ activationFee: v ?? 0 })} />
        </Field>
      </div>
      <p className="mt-1 text-[11px] text-muted">Kosten fließen in Auswertungen nur über Cashflows ein – die Felder hier sind Stammdaten (Abo-Übersicht, Erinnerungen).</p>

      <h4 className="mb-2 mt-5 text-sm font-semibold">Regeln</h4>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Field label="Profit-Target $">
          <NumInput value={r.profitTarget} onChange={(v) => setR({ profitTarget: v })} />
        </Field>
        <Field label="Drawdown-Typ">
          <Select value={r.drawdownType} onChange={(e) => setR({ drawdownType: e.target.value as Account['rules']['drawdownType'] })} options={DRAWDOWN_TYPES} />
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
        <Field label="Max. Kontrakte Mini">
          <NumInput value={r.maxContractsMini} onChange={(v) => setR({ maxContractsMini: v })} />
        </Field>
        <Field label="Max. Kontrakte Micro">
          <NumInput value={r.maxContractsMicro} onChange={(v) => setR({ maxContractsMicro: v })} />
        </Field>
        <Field label="Min. Trading-Tage">
          <NumInput value={r.minTradingDays} onChange={(v) => setR({ minTradingDays: v })} />
        </Field>
        <Field label="Consistency %" hint="größter Tag ≤ X % vom Profit">
          <NumInput value={r.consistencyPct} onChange={(v) => setR({ consistencyPct: v })} />
        </Field>
        <Field label="Scaling-Plan" className="col-span-2 md:col-span-3">
          <Input value={r.scalingPlan ?? ''} onChange={(e) => setR({ scalingPlan: e.target.value })} />
        </Field>
      </div>

      <h4 className="mb-2 mt-5 text-sm font-semibold">Payout-Voraussetzungen</h4>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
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
      </div>

      <h4 className="mb-2 mt-5 text-sm font-semibold">Laufende Werte & Kette</h4>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Field label="Startbalance $">
          <NumInput value={a.startBalance} onChange={(v) => setA({ ...a, startBalance: v ?? 0 })} />
        </Field>
        <Field label="Aktuelle Balance $" hint="nur ohne Trades verwendet">
          <NumInput value={a.currentBalance} onChange={(v) => setA({ ...a, currentBalance: v })} />
        </Field>
        <Field label="High-Water-Mark $" hint="nur ohne Trades verwendet">
          <NumInput value={a.highWaterMark} onChange={(v) => setA({ ...a, highWaterMark: v })} />
        </Field>
        <Field label="Parent-Account (Eval → PA → Live)">
          <Select
            value={a.parentAccountId ?? ''}
            onChange={(e) => setA({ ...a, parentAccountId: e.target.value || null })}
            options={[{ value: '', label: '–' }, ...d.accounts.filter((x) => x.id !== a.id).map((x) => ({ value: x.id, label: `${x.label} (${x.type})` }))]}
          />
        </Field>
        <Field label="Copier-Gruppe">
          <Select value={a.copierGroupId ?? ''} onChange={(e) => setA({ ...a, copierGroupId: e.target.value || null })} options={[{ value: '', label: '–' }, ...d.copierGroups.map((g) => ({ value: g.id, label: g.name }))]} />
        </Field>
        <Field label="Tags" className="col-span-2 md:col-span-3">
          <TagInput value={a.tags} onChange={(v) => setA({ ...a, tags: v })} />
        </Field>
      </div>
      <Field label="Notizen" className="mt-3">
        <textarea className="inp min-h-[60px]" value={a.notes ?? ''} onChange={(e) => setA({ ...a, notes: e.target.value })} />
      </Field>
    </Modal>
  );
}
