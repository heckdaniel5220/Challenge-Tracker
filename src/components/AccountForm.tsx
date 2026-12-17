import { useState } from 'react';
import { db, uid } from '../db/db';
import { ACCOUNT_SIZES, ACCOUNT_STATUSES, ACCOUNT_TYPES, PLATFORMS, type Account, type CashFlow, type ChallengeType } from '../db/types';
import type { AppData } from '../state/data';
import { firmName } from '../state/data';
import { todayBerlin } from '../lib/calc/time';
import { applyChallengeType, nextLabel, rulesSummary } from '../lib/challengeType';
import { money0 } from '../lib/format';
import { ChallengeTypeForm, newChallengeType } from './ChallengeTypeForm';
import { RulesEditor } from './RulesEditor';
import { FundingSelect } from './FundingSelect';
import { accountOption, nextRefId, normRef } from '../lib/refId';
import { Field, Input, Modal, NumInput, Select, TagInput } from './ui';

export function newAccount(firmId = ''): Account {
  return {
    id: uid(),
    firmId,
    challengeTypeId: null,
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

const CUSTOM = '__custom__';

export function AccountForm({ initial, d, onClose }: { initial: Account; d: AppData; onClose: () => void }) {
  const [a, setA] = useState<Account>(() => (initial.refId ? initial : { ...initial, refId: nextRefId(d.accounts) }));
  const isNew = !d.accountById.has(initial.id);
  const [custom, setCustom] = useState(!initial.challengeTypeId && (!isNew || d.challengeTypes.length === 0));
  const [bookCost, setBookCost] = useState(true);
  const [funding, setFunding] = useState<Pick<CashFlow, 'fundedFrom' | 'fundedFromAccountId'>>({ fundedFrom: 'capital', fundedFromAccountId: null });
  const [typeEdit, setTypeEdit] = useState<ChallengeType | null>(null);
  const [autoLabel, setAutoLabel] = useState(initial.label);
  const ct = a.challengeTypeId ? d.challengeTypeById.get(a.challengeTypeId) : undefined;

  const pickType = (t: ChallengeType) => {
    const label = !a.label || (isNew && a.label === autoLabel) ? nextLabel(t, firmName(d, t.firmId), d.accounts) : a.label;
    setA({ ...applyChallengeType(a, t), label });
    setAutoLabel(label);
    setCustom(false);
  };
  const onTypeSelect = (v: string) => {
    if (v === CUSTOM) {
      setCustom(true);
      setA({ ...a, challengeTypeId: null });
    } else if (v === '') {
      setCustom(false);
      setA({ ...a, challengeTypeId: null });
    } else {
      const t = d.challengeTypeById.get(v);
      if (t) pickType(t);
    }
  };

  const save = async () => {
    if (!custom && !a.challengeTypeId) return alert('Challenge-Typ wählen');
    if (!a.label.trim()) return alert('Label fehlt');
    const ref = normRef(a.refId ?? '');
    if (!ref) return alert('Meine ID fehlt');
    const dup = d.accounts.find((x) => x.id !== a.id && normRef(x.refId ?? '') === ref);
    if (dup) return alert(`ID ${ref} ist schon vergeben (${dup.label})`);
    if (a.type !== 'Own' && !a.firmId) return alert('Firma wählen');
    const acc = { ...a, label: a.label.trim(), refId: ref };
    const cfs: CashFlow[] = [];
    if (isNew && bookCost && acc.firmId) {
      const cf = (type: CashFlow['type'], amount: number): CashFlow => ({ id: uid(), date: acc.purchaseDate, firmId: acc.firmId, accountId: acc.id, type, amount, currency: 'USD', eurAmount: null, notes: acc.cost.discountCode ? `Code ${acc.cost.discountCode}` : '', ...funding });
      if (acc.cost.price > 0) cfs.push(cf(acc.type === 'Eval' ? 'Eval-Kauf' : 'Sonstiges', acc.cost.price));
      if ((acc.cost.activationFee ?? 0) > 0) cfs.push(cf('Aktivierungsgebühr', acc.cost.activationFee!));
    }
    await db.transaction('rw', db.accounts, db.cashflows, async () => {
      await db.accounts.put(acc);
      if (cfs.length) await db.cashflows.bulkPut(cfs);
    });
    onClose();
  };

  const typeOptions = [
    { value: '', label: d.challengeTypes.length ? '– Challenge-Typ wählen –' : '– noch keine Typen angelegt –' },
    ...d.challengeTypes.filter((t) => !t.archived || t.id === a.challengeTypeId).map((t) => ({ value: t.id, label: `${firmName(d, t.firmId)} · ${t.name} · ${t.type} · ${money0(t.price)}${t.subscription ? '/Monat' : ''}` })),
    { value: CUSTOM, label: 'Eigene Regeln / Eigenkonto (ohne Typ)' }
  ];
  const costTotal = a.cost.price + (a.cost.activationFee ?? 0);

  return (
    <Modal
      title={isNew ? 'Neuer Account' : `Account bearbeiten: ${initial.label}`}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn" onClick={onClose}>Abbrechen</button>
          <button className="btn btn-primary" onClick={save}>Speichern</button>
        </>
      }
    >
      <div className="flex items-end gap-2">
        <Field label="Challenge-Typ" className="flex-1">
          <Select value={custom ? CUSTOM : a.challengeTypeId ?? ''} onChange={(e) => onTypeSelect(e.target.value)} options={typeOptions} />
        </Field>
        <button className="btn" onClick={() => setTypeEdit(newChallengeType(a.firmId || d.firms[0]?.id || ''))}>+ Typ</button>
      </div>

      {ct && !custom && (
        <div className="mt-2 flex items-center justify-between gap-3 rounded border border-line bg-panel2/50 px-3 py-2 text-[12px]">
          <span className="num text-muted">{rulesSummary(ct.rules)}</span>
          <span className="flex shrink-0 gap-3">
            <button className="text-muted hover:text-fg" onClick={() => setTypeEdit(ct)}>Typ bearbeiten</button>
            <button className="text-muted hover:text-fg" title="Regeln nur für diesen Account ändern" onClick={() => { setCustom(true); setA({ ...a, challengeTypeId: null }); }}>
              individuell
            </button>
          </span>
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Field label="Meine ID" hint="automatisch, änderbar">
          <Input className="font-mono" value={a.refId ?? ''} onChange={(e) => setA({ ...a, refId: e.target.value.toUpperCase() })} />
        </Field>
        <Field label="Kunde">
          <Select value={a.personId ?? ''} onChange={(e) => setA({ ...a, personId: e.target.value || null })} options={[{ value: '', label: '– keine –' }, ...d.persons.map((p) => ({ value: p.id, label: p.name }))]} />
        </Field>
        <Field label="Label">
          <Input value={a.label} onChange={(e) => setA({ ...a, label: e.target.value })} />
        </Field>
        <Field label="Account-ID">
          <Input value={a.accountId} placeholder="APEX-12345-07" onChange={(e) => setA({ ...a, accountId: e.target.value })} />
        </Field>
        <Field label="Plattform">
          <Select value={a.platform} onChange={(e) => setA({ ...a, platform: e.target.value })} options={PLATFORMS.map((p) => ({ value: p, label: p }))} />
        </Field>
        <Field label="Status">
          <Select value={a.status} onChange={(e) => setA({ ...a, status: e.target.value as Account['status'] })} options={ACCOUNT_STATUSES} />
        </Field>
        <Field label="Kaufdatum">
          <Input type="date" value={a.purchaseDate} onChange={(e) => setA({ ...a, purchaseDate: e.target.value, cost: { ...a.cost, billingDay: a.cost.subscription ? Number(e.target.value.slice(8, 10)) : a.cost.billingDay } })} />
        </Field>
        <Field label="Bezahlt $" hint={ct && a.cost.price !== ct.price ? `Listenpreis ${money0(ct.price)}` : undefined}>
          <NumInput value={a.cost.price} onChange={(v) => setA({ ...a, cost: { ...a.cost, price: v ?? 0, subscriptionAmount: a.cost.subscription ? v : a.cost.subscriptionAmount } })} />
        </Field>
        <Field label="Gehedged über" hint="Konto mit den Gegenpositionen">
          <Select
            value={a.hedgeAccountId ?? ''}
            onChange={(e) => setA({ ...a, hedgeAccountId: e.target.value || null })}
            options={[{ value: '', label: '– kein / nur manuell –' }, ...d.accounts.filter((x) => x.id !== a.id && (!x.archived || x.id === a.hedgeAccountId)).map((x) => ({ value: x.id, label: `${accountOption(x)}${x.type === 'Own' ? ' (Eigenkonto)' : ''}` }))]}
          />
        </Field>
      </div>

      {isNew && a.firmId && costTotal > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded border border-line bg-panel2/40 px-3 py-2.5">
          <label className="flex items-center gap-2 text-[13px]">
            <input type="checkbox" checked={bookCost} onChange={(e) => setBookCost(e.target.checked)} />
            {money0(costTotal)} als Kosten buchen
          </label>
          {bookCost && (
            <>
              <span className="text-[12px] text-muted">bezahlt aus</span>
              <FundingSelect d={d} value={funding} onChange={setFunding} className="!w-auto min-w-[260px] flex-1" />
            </>
          )}
        </div>
      )}

      {custom && (
        <div className="mt-5">
          <h4 className="lbl mb-2">Regeln (nur dieser Account)</h4>
          <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Field label="Firma">
              <Select value={a.firmId} onChange={(e) => setA({ ...a, firmId: e.target.value })} options={[{ value: '', label: '– (Eigenkonto/Broker)' }, ...d.firms.map((f) => ({ value: f.id, label: f.name }))]} />
            </Field>
            <Field label="Phase">
              <Select value={a.type} onChange={(e) => setA({ ...a, type: e.target.value as Account['type'] })} options={ACCOUNT_TYPES} />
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
            <Field label="Abo monatlich">
              <Select value={a.cost.subscription ? '1' : '0'} onChange={(e) => setA({ ...a, cost: { ...a.cost, subscription: e.target.value === '1', subscriptionAmount: e.target.value === '1' ? a.cost.price : null } })} options={[{ value: '0', label: 'nein' }, { value: '1', label: 'ja' }]} />
            </Field>
          </div>
          <RulesEditor rules={a.rules} onChange={(rules) => setA({ ...a, rules })} />
        </div>
      )}

      <details className="mt-4 rounded border border-line px-3 py-2">
        <summary className="cursor-pointer text-[12px] text-muted">Weitere Felder (Balance manuell, Kette, Copier, Tags, Notizen)</summary>
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Field label="Startbalance $">
            <NumInput value={a.startBalance} onChange={(v) => setA({ ...a, startBalance: v ?? 0 })} />
          </Field>
          <Field label="Aktuelle Balance $" hint="nur ohne Trades verwendet">
            <NumInput value={a.currentBalance} onChange={(v) => setA({ ...a, currentBalance: v })} />
          </Field>
          <Field label="High-Water-Mark $" hint="nur ohne Trades verwendet">
            <NumInput value={a.highWaterMark} onChange={(v) => setA({ ...a, highWaterMark: v })} />
          </Field>
          <Field label="Rabattcode">
            <Input value={a.cost.discountCode ?? ''} onChange={(e) => setA({ ...a, cost: { ...a.cost, discountCode: e.target.value } })} />
          </Field>
          <Field label="Aktivierung $">
            <NumInput value={a.cost.activationFee} onChange={(v) => setA({ ...a, cost: { ...a.cost, activationFee: v ?? 0 } })} />
          </Field>
          <Field label="Parent-Account (Eval → PA → Live)">
            <Select
              value={a.parentAccountId ?? ''}
              onChange={(e) => setA({ ...a, parentAccountId: e.target.value || null })}
              options={[{ value: '', label: '–' }, ...d.accounts.filter((x) => x.id !== a.id && (!x.archived || x.id === a.parentAccountId)).map((x) => ({ value: x.id, label: `${accountOption(x)} (${x.type})` }))]}
            />
          </Field>
          <Field label="Copier-Gruppe">
            <Select value={a.copierGroupId ?? ''} onChange={(e) => setA({ ...a, copierGroupId: e.target.value || null })} options={[{ value: '', label: '–' }, ...d.copierGroups.map((g) => ({ value: g.id, label: g.name }))]} />
          </Field>
          <Field label="Tags" className="col-span-2">
            <TagInput value={a.tags} onChange={(v) => setA({ ...a, tags: v })} />
          </Field>
          <Field label="Notizen" className="col-span-2 md:col-span-4">
            <textarea className="inp min-h-[60px]" value={a.notes ?? ''} onChange={(e) => setA({ ...a, notes: e.target.value })} />
          </Field>
        </div>
      </details>

      {typeEdit && <ChallengeTypeForm initial={typeEdit} d={d} onClose={() => setTypeEdit(null)} onSaved={(t) => pickType(t)} />}
    </Modal>
  );
}
