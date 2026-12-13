import { useState } from 'react';
import { db, uid } from '../db/db';
import { DATA_FEEDS, PLATFORMS, type DataFeed, type Firm } from '../db/types';
import type { AppData } from '../state/data';
import { Field, Input, Modal, MultiSelect, NumInput } from './ui';

export function newFirm(): Firm {
  return { id: uid(), name: '', website: '', platforms: [], dataFeeds: [], payoutSplit: { firstPct: 100, firstUntil: 10000, afterPct: 90 }, payoutRules: '', commissions: {}, notes: '' };
}

export function FirmForm({ initial, d, onClose }: { initial: Firm; d: AppData; onClose: () => void }) {
  const [f, setF] = useState<Firm>(initial);
  const save = async () => {
    if (!f.name.trim()) return alert('Name fehlt');
    await db.firms.put({ ...f, name: f.name.trim() });
    onClose();
  };
  return (
    <Modal
      title={initial.name ? `Firma bearbeiten: ${initial.name}` : 'Neue Firma'}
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
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Name *">
          <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Website">
          <Input value={f.website ?? ''} onChange={(e) => setF({ ...f, website: e.target.value })} />
        </Field>
        <Field label="Plattformen">
          <MultiSelect placeholder="Plattformen" value={f.platforms} onChange={(v) => setF({ ...f, platforms: v })} options={PLATFORMS.map((p) => ({ value: p, label: p }))} />
        </Field>
        <Field label="Datenfeed">
          <MultiSelect placeholder="Datenfeed" value={f.dataFeeds} onChange={(v) => setF({ ...f, dataFeeds: v as DataFeed[] })} options={DATA_FEEDS.map((p) => ({ value: p, label: p }))} />
        </Field>
      </div>
      <h4 className="mb-2 mt-5 text-sm font-semibold">Payout-Split</h4>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Trader-Anteil % (Stufe 1)">
          <NumInput value={f.payoutSplit.firstPct} onChange={(v) => setF({ ...f, payoutSplit: { ...f.payoutSplit, firstPct: v ?? 100 } })} />
        </Field>
        <Field label="bis kumuliert $">
          <NumInput value={f.payoutSplit.firstUntil} onChange={(v) => setF({ ...f, payoutSplit: { ...f.payoutSplit, firstUntil: v ?? 0 } })} />
        </Field>
        <Field label="danach Trader %">
          <NumInput value={f.payoutSplit.afterPct} onChange={(v) => setF({ ...f, payoutSplit: { ...f.payoutSplit, afterPct: v ?? 90 } })} />
        </Field>
      </div>
      <Field label="Payout-Regeln" className="mt-3">
        <textarea className="inp min-h-[70px]" value={f.payoutRules ?? ''} onChange={(e) => setF({ ...f, payoutRules: e.target.value })} />
      </Field>
      <h4 className="mb-2 mt-5 text-sm font-semibold">Commission pro Kontrakt pro Seite ($)</h4>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {d.instruments.map((i) => (
          <Field key={i.root} label={i.root}>
            <NumInput value={f.commissions[i.root] ?? null} onChange={(v) => setF({ ...f, commissions: { ...f.commissions, [i.root]: v ?? 0 } })} />
          </Field>
        ))}
      </div>
      <Field label="Notizen" className="mt-3">
        <textarea className="inp min-h-[60px]" value={f.notes ?? ''} onChange={(e) => setF({ ...f, notes: e.target.value })} />
      </Field>
    </Modal>
  );
}
