import { useState } from 'react';
import { db, uid } from '../db/db';
import type { HedgeGroup, HedgeOutcome } from '../db/types';
import type { AppData } from '../state/data';
import { Field, Input, Modal } from './ui';

export async function createHedgeGroup(tradeIds: string[], d: AppData, name: string, goal = '', notes = ''): Promise<string> {
  const trades = d.trades.filter((t) => tradeIds.includes(t.id));
  const outcomes: Record<string, HedgeOutcome> = {};
  trades.forEach((t) => (outcomes[t.accountId] = 'open'));
  const g: HedgeGroup = { id: uid(), name, goal, notes, outcomes, closed: false, createdAt: new Date().toISOString() };
  await db.transaction('rw', [db.hedgeGroups, db.trades], async () => {
    await db.hedgeGroups.add(g);
    await db.trades.where('id').anyOf(tradeIds).modify({ hedgeGroupId: g.id });
  });
  return g.id;
}

export function HedgeCreateModal({ tradeIds, d, onClose }: { tradeIds: string[]; d: AppData; onClose: (created: boolean) => void }) {
  const trades = d.trades.filter((t) => tradeIds.includes(t.id));
  const [name, setName] = useState(`Hedge ${trades[0]?.rootSymbol ?? ''} ${trades[0]?.sessionDate ?? ''}`.trim());
  const [goal, setGoal] = useState('');
  const [notes, setNotes] = useState('');
  const accs = new Set(trades.map((t) => t.accountId));
  return (
    <Modal
      title={`Als Hedge gruppieren (${trades.length} Trades, ${accs.size} Accounts)`}
      onClose={() => onClose(false)}
      footer={
        <>
          <button className="btn" onClick={() => onClose(false)}>Abbrechen</button>
          <button
            className="btn btn-primary"
            disabled={accs.size < 2}
            onClick={async () => {
              await createHedgeGroup(tradeIds, d, name, goal, notes);
              onClose(true);
            }}
          >
            Gruppe anlegen
          </button>
        </>
      }
    >
      {accs.size < 2 && <div className="mb-3 text-sm text-warn">Ein Hedge braucht Trades auf mindestens zwei Accounts.</div>}
      <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Ziel" className="mt-3"><Input value={goal} placeholder="z. B. Eval A bestehen, B opfern" onChange={(e) => setGoal(e.target.value)} /></Field>
      <Field label="Notizen" className="mt-3"><textarea className="inp" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      {trades.some((t) => t.hedgeGroupId) && <div className="mt-3 text-xs text-warn">Einige Trades sind bereits in einer Hedge-Gruppe und werden umgehängt.</div>}
    </Modal>
  );
}
