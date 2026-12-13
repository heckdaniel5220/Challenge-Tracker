import { useState } from 'react';
import { db, uid } from '../db/db';
import { ACCOUNT_SIZES, ACCOUNT_TYPES, type ChallengeType } from '../db/types';
import { saveChallengeType } from '../db/repo';
import type { AppData } from '../state/data';
import { newFirm } from './FirmForm';
import { RulesEditor } from './RulesEditor';
import { Field, Input, Modal, NumInput, Select } from './ui';

export function newChallengeType(firmId = ''): ChallengeType {
  return {
    id: uid(),
    firmId,
    name: '50k',
    type: 'Eval',
    accountSize: 50000,
    price: 0,
    subscription: false,
    activationFee: 0,
    rules: { profitTarget: 3000, drawdownType: 'eod', maxDrawdown: 2000, trailingLock: 100, dailyLossLimit: null, minTradingDays: null, consistencyPct: null, payout: {} },
    nextTypeId: null,
    notes: ''
  };
}

const NEW_FIRM = '__new__';

export function ChallengeTypeForm({ initial, d, onClose, onSaved }: { initial: ChallengeType; d: AppData; onClose: () => void; onSaved?: (ct: ChallengeType) => void }) {
  const [c, setC] = useState<ChallengeType>(initial);
  const [firmName, setFirmName] = useState('');
  const isNew = !d.challengeTypeById.has(initial.id);
  const linked = d.accounts.filter((a) => a.challengeTypeId === initial.id).length;
  const firmOptions = [{ value: '', label: '– wählen –' }, ...d.firms.map((f) => ({ value: f.id, label: f.name })), { value: NEW_FIRM, label: '+ neue Firma …' }];

  const save = async () => {
    let firmId = c.firmId;
    if (firmId === NEW_FIRM) {
      if (!firmName.trim()) return alert('Firmenname fehlt');
      const f = { ...newFirm(), name: firmName.trim() };
      await db.firms.put(f);
      firmId = f.id;
    }
    if (!firmId) return alert('Firma wählen');
    if (!c.name.trim()) return alert('Name fehlt');
    const ct = { ...c, firmId, name: c.name.trim() };
    await saveChallengeType(ct);
    onSaved?.(ct);
    onClose();
  };

  const nextOptions = [{ value: '', label: '–' }, ...d.challengeTypes.filter((x) => x.id !== c.id && x.firmId === c.firmId).map((x) => ({ value: x.id, label: `${x.name} (${x.type})` }))];

  return (
    <Modal
      title={isNew ? 'Neuer Challenge-Typ' : `Challenge-Typ: ${initial.name}`}
      onClose={onClose}
      wide
      footer={
        <>
          {linked > 0 && <span className="mr-auto self-center text-[12px] text-muted">Regeländerungen werden auf {linked} verknüpfte Accounts übertragen.</span>}
          <button className="btn" onClick={onClose}>Abbrechen</button>
          <button className="btn btn-primary" onClick={save}>Speichern</button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Field label="Firma">
          <Select value={c.firmId} onChange={(e) => setC({ ...c, firmId: e.target.value })} options={firmOptions} />
        </Field>
        {c.firmId === NEW_FIRM && (
          <Field label="Name neue Firma">
            <Input autoFocus value={firmName} placeholder="Apex Trader Funding" onChange={(e) => setFirmName(e.target.value)} />
          </Field>
        )}
        <Field label="Name" hint="z. B. 50k Eval, 100k Static, 50k PA">
          <Input value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} />
        </Field>
        <Field label="Phase">
          <Select value={c.type} onChange={(e) => setC({ ...c, type: e.target.value as ChallengeType['type'] })} options={ACCOUNT_TYPES.filter((t) => t.value !== 'Own')} />
        </Field>
        <Field label="Größe">
          <Select value={String(c.accountSize)} onChange={(e) => setC({ ...c, accountSize: Number(e.target.value) })} options={ACCOUNT_SIZES.map((s) => ({ value: String(s), label: `${s / 1000}k` }))} />
        </Field>
        <Field label="Preis $">
          <NumInput value={c.price} onChange={(v) => setC({ ...c, price: v ?? 0 })} />
        </Field>
        <Field label="Abrechnung">
          <Select value={c.subscription ? '1' : '0'} onChange={(e) => setC({ ...c, subscription: e.target.value === '1' })} options={[{ value: '0', label: 'einmalig' }, { value: '1', label: 'monatliches Abo' }]} />
        </Field>
        <Field label="Aktivierung $">
          <NumInput value={c.activationFee} onChange={(v) => setC({ ...c, activationFee: v ?? 0 })} />
        </Field>
        <Field label="Folge-Typ nach Bestehen" hint="für „+ Folge-Account“">
          <Select value={c.nextTypeId ?? ''} onChange={(e) => setC({ ...c, nextTypeId: e.target.value || null })} options={nextOptions} />
        </Field>
      </div>
      <h4 className="lbl mb-2 mt-5">Regeln</h4>
      <RulesEditor rules={c.rules} onChange={(rules) => setC({ ...c, rules })} />
    </Modal>
  );
}
