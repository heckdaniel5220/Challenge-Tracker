import { useMemo, useState } from 'react';
import { accountOption } from '../lib/refId';
import { db } from '../db/db';
import { buildTrade, tradeToInput, type TradeInput } from '../db/repo';
import type { Direction, Trade } from '../db/types';
import type { AppData } from '../state/data';
import { berlinInputToUtc, formatDateDe, utcToBerlinInput } from '../lib/calc/time';
import { money } from '../lib/format';
import { Field, Input, Modal, NumInput, Select } from './ui';

export function TradeForm({ initial, d, onClose, defaultAccountId }: { initial?: Trade; d: AppData; onClose: () => void; defaultAccountId?: string }) {
  const now = new Date().toISOString();
  const [inp, setInp] = useState<TradeInput>(
    initial
      ? tradeToInput(initial)
      : { accountId: defaultAccountId ?? d.accounts[0]?.id ?? '', contract: 'MNQZ26', direction: 'Long', contracts: 1, entryTime: now, exitTime: now, entryPrice: 0, exitPrice: 0, commission: null, fees: null }
  );
  const [entryLocal, setEntryLocal] = useState(utcToBerlinInput(inp.entryTime));
  const [exitLocal, setExitLocal] = useState(utcToBerlinInput(inp.exitTime));
  const [autoComm, setAutoComm] = useState(!initial);
  const account = d.accountById.get(inp.accountId);
  const preview = useMemo(() => {
    try {
      return buildTrade(
        { ...inp, id: initial?.id, entryTime: berlinInputToUtc(entryLocal), exitTime: berlinInputToUtc(exitLocal), commission: autoComm ? null : inp.commission },
        d.instruments,
        account ? d.firmById.get(account.firmId) : null
      );
    } catch (e) {
      return e as Error;
    }
  }, [inp, entryLocal, exitLocal, autoComm, d, account, initial]);

  const save = async () => {
    if (preview instanceof Error) return alert(preview.message);
    if (!inp.accountId) return alert('Account wählen');
    await db.trades.put({ ...preview, source: initial?.source ?? 'manual' });
    onClose();
  };
  const set = (p: Partial<TradeInput>) => setInp({ ...inp, ...p });

  return (
    <Modal
      title={initial ? 'Trade bearbeiten' : 'Trade manuell erfassen'}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Abbrechen
          </button>
          <button className="btn btn-primary" onClick={save} disabled={preview instanceof Error}>
            Speichern
          </button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Field label="Account">
          <Select value={inp.accountId} onChange={(e) => set({ accountId: e.target.value })} options={d.openAccounts.map((a) => ({ value: a.id, label: accountOption(a) }))} />
        </Field>
        <Field label="Kontrakt" hint="z. B. MNQZ26, NQH27">
          <Input value={inp.contract} onChange={(e) => set({ contract: e.target.value.toUpperCase() })} />
        </Field>
        <Field label="Richtung">
          <Select value={inp.direction} onChange={(e) => set({ direction: e.target.value as Direction })} options={[{ value: 'Long', label: 'Long' }, { value: 'Short', label: 'Short' }]} />
        </Field>
        <Field label="Kontrakte">
          <NumInput value={inp.contracts} onChange={(v) => set({ contracts: v ?? 0 })} />
        </Field>
        <Field label="Entry-Zeit (Berlin)">
          <Input type="datetime-local" step={1} value={entryLocal} onChange={(e) => setEntryLocal(e.target.value)} />
        </Field>
        <Field label="Exit-Zeit (Berlin)">
          <Input type="datetime-local" step={1} value={exitLocal} onChange={(e) => setExitLocal(e.target.value)} />
        </Field>
        <Field label="Entry-Preis">
          <NumInput value={inp.entryPrice} onChange={(v) => set({ entryPrice: v ?? 0 })} />
        </Field>
        <Field label="Exit-Preis">
          <NumInput value={inp.exitPrice} onChange={(v) => set({ exitPrice: v ?? 0 })} />
        </Field>
        <Field label="Commission $" hint={autoComm ? 'automatisch aus Firmen-Satz' : 'manuell'}>
          <div className="flex gap-1">
            <NumInput value={autoComm && !(preview instanceof Error) ? preview.commission : inp.commission} disabled={autoComm} onChange={(v) => set({ commission: v })} />
            <button type="button" className="btn btn-sm" onClick={() => setAutoComm(!autoComm)} title="Auto/Manuell">
              {autoComm ? 'auto' : 'man.'}
            </button>
          </div>
        </Field>
        <Field label="Fees $">
          <NumInput value={inp.fees} onChange={(v) => set({ fees: v })} />
        </Field>
        <Field label="MAE $ (optional)">
          <NumInput value={inp.mae} onChange={(v) => set({ mae: v })} />
        </Field>
        <Field label="MFE $ (optional)">
          <NumInput value={inp.mfe} onChange={(v) => set({ mfe: v })} />
        </Field>
        <Field label="Hedge für Challenge" hint="leer = automatisch">
          <Select
            value={inp.hedgeForAccountId ?? ''}
            onChange={(e) => set({ hedgeForAccountId: e.target.value || null })}
            options={[{ value: '', label: 'automatisch' }, { value: '-', label: 'kein Hedge' }, ...d.accounts.filter((a) => a.id !== inp.accountId && a.type !== 'Own' && (!a.archived || a.id === inp.hedgeForAccountId)).map((a) => ({ value: a.id, label: accountOption(a) }))]}
          />
        </Field>
        <Field label="Strategie-Tag">
          <Input value={inp.strategyTag ?? ''} onChange={(e) => set({ strategyTag: e.target.value })} />
        </Field>
        <Field label="Importierter Brutto-PnL" hint="optional, hat Vorrang">
          <NumInput value={inp.importedGross} onChange={(v) => set({ importedGross: v })} />
        </Field>
        <Field label="Notiz" className="col-span-2">
          <Input value={inp.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} />
        </Field>
      </div>
      <div className="mt-4 rounded-md border border-line bg-panel2 p-3 text-sm">
        {preview instanceof Error ? (
          <span className="text-neg">{preview.message}</span>
        ) : (
          <div className="flex flex-wrap gap-x-6 gap-y-1">
            <span>Root: <b>{preview.rootSymbol}</b></span>
            <span>Handelstag: <b>{formatDateDe(preview.sessionDate)}</b></span>
            <span>Punkte: <b className="num">{preview.points}</b></span>
            <span>Ticks: <b className="num">{preview.ticks}</b></span>
            <span>Brutto: <b className="num">{money(preview.grossPnl)}</b></span>
            <span>Netto: <b className={`num ${preview.netPnl >= 0 ? 'text-pos' : 'text-neg'}`}>{money(preview.netPnl)}</b></span>
            {preview.flagged && <span className="text-warn">⚑ Abweichung zum berechneten PnL ({money(preview.calcGrossPnl)})</span>}
          </div>
        )}
      </div>
    </Modal>
  );
}
