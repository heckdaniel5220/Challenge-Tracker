import { useState } from 'react';
import { accountOption } from '../lib/refId';
import { db, uid } from '../db/db';
import { CASHFLOW_TYPES, type CashFlow } from '../db/types';
import type { AppData } from '../state/data';
import { todayBerlin } from '../lib/calc/time';
import { rateFor } from '../lib/calc/fx';
import { money } from '../lib/format';
import { Field, Input, Modal, NumInput, Select } from './ui';
import { FundingSelect } from './FundingSelect';
import { isIncome } from '../lib/calc/metrics';

export function newCashFlow(p: Partial<CashFlow> = {}): CashFlow {
  return { id: uid(), date: todayBerlin(), firmId: '', accountId: null, type: 'Eval-Kauf', amount: 0, currency: 'USD', eurAmount: null, notes: '', ...p };
}

export function CashFlowForm({ initial, d, onClose }: { initial: CashFlow; d: AppData; onClose: () => void }) {
  const [c, setC] = useState<CashFlow>(initial);
  const rate = rateFor(c.date, d.fxRates);
  const save = async () => {
    if (!c.firmId) return alert('Firma wählen');
    if (!(c.amount > 0)) return alert('Betrag > 0 eingeben (Richtung ergibt sich aus dem Typ)');
    await db.cashflows.put(isIncome(c.type) ? { ...c, fundedFrom: undefined, fundedFromAccountId: null } : c);
    onClose();
  };
  const accounts = d.accounts.filter((a) => (!a.archived || a.id === c.accountId) && (!c.firmId || a.firmId === c.firmId));
  return (
    <Modal
      title={d.cashflows.some((x) => x.id === c.id) ? 'Cashflow bearbeiten' : 'Neuer Cashflow'}
      onClose={onClose}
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
      <div className="grid grid-cols-2 gap-3">
        <Field label="Datum">
          <Input type="date" value={c.date} onChange={(e) => setC({ ...c, date: e.target.value })} />
        </Field>
        <Field label="Typ">
          <Select value={c.type} onChange={(e) => setC({ ...c, type: e.target.value as CashFlow['type'] })} options={CASHFLOW_TYPES.map((t) => ({ value: t, label: t }))} />
        </Field>
        <Field label="Firma *">
          <Select value={c.firmId} onChange={(e) => setC({ ...c, firmId: e.target.value, accountId: null })} options={[{ value: '', label: '– wählen –' }, ...d.firms.map((f) => ({ value: f.id, label: f.name }))]} />
        </Field>
        <Field label="Account (optional)">
          <Select value={c.accountId ?? ''} onChange={(e) => setC({ ...c, accountId: e.target.value || null })} options={[{ value: '', label: '–' }, ...accounts.map((a) => ({ value: a.id, label: accountOption(a) }))]} />
        </Field>
        {!isIncome(c.type) && (
          <Field label="Bezahlt aus" className="col-span-2">
            <FundingSelect d={d} value={c} excludeCashflowId={c.id} onChange={(f) => setC({ ...c, ...f })} />
          </Field>
        )}
        <Field label="Betrag (positiv)">
          <NumInput value={c.amount} onChange={(v) => setC({ ...c, amount: Math.abs(v ?? 0) })} />
        </Field>
        <Field label="Währung">
          <Select value={c.currency} onChange={(e) => setC({ ...c, currency: e.target.value })} options={[{ value: 'USD', label: 'USD' }, { value: 'EUR', label: 'EUR' }]} />
        </Field>
        <Field label="EUR-Betrag (optional)" hint={rate ? `Kurs ${c.date.slice(0, 7)}: ${rate} → ${money(c.amount * rate, 'EUR')}` : 'Kein Kurs gepflegt (Einstellungen)'}>
          <NumInput value={c.eurAmount} onChange={(v) => setC({ ...c, eurAmount: v })} />
        </Field>
        <Field label="Notiz">
          <Input value={c.notes ?? ''} onChange={(e) => setC({ ...c, notes: e.target.value })} />
        </Field>
      </div>
      <p className="mt-3 text-xs text-muted">Payout und Refund zählen als Einnahme, alle anderen Typen als Kosten.</p>
    </Modal>
  );
}
