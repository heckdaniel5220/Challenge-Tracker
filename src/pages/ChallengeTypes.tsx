import { useState } from 'react';
import { useData, firmName } from '../state/data';
import { ChallengeTypeForm, newChallengeType } from '../components/ChallengeTypeForm';
import { Badge, Card, DataTable, Empty, PageHeader, Tabs, type Column } from '../components/ui';
import { db } from '../db/db';
import { uid } from '../db/db';
import type { ChallengeType } from '../db/types';
import { deleteChallengeType } from '../db/repo';
import { rulesSummary } from '../lib/challengeType';
import { money0 } from '../lib/format';

export default function ChallengeTypesPage() {
  const d = useData();
  const [edit, setEdit] = useState<ChallengeType | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const rows = d.challengeTypes.filter((c) => !!c.archived === showArchived);
  const count = (id: string) => d.accounts.filter((a) => a.challengeTypeId === id).length;
  const cols: Column<ChallengeType>[] = [
    { key: 'firm', label: 'Firma', sort: (c) => firmName(d, c.firmId), render: (c) => <span className="text-muted">{firmName(d, c.firmId)}</span> },
    { key: 'name', label: 'Name', sort: (c) => c.name, render: (c) => <span className="font-medium">{c.name} {c.archived && <Badge tone="warn">archiv</Badge>}</span> },
    { key: 'type', label: 'Phase', sort: (c) => c.type, render: (c) => c.type },
    { key: 'size', label: 'Größe', align: 'right', sort: (c) => c.accountSize, render: (c) => <span className="num">{c.accountSize / 1000}k</span> },
    { key: 'price', label: 'Preis', align: 'right', sort: (c) => c.price, render: (c) => <span className="num">{money0(c.price)}{c.subscription ? <span className="text-muted">/Mo</span> : ''}</span> },
    { key: 'rules', label: 'Regeln', render: (c) => <span className="num text-[12px] text-muted">{rulesSummary(c.rules)}</span> },
    { key: 'next', label: 'Folge-Typ', render: (c) => <span className="text-muted">{c.nextTypeId ? d.challengeTypeById.get(c.nextTypeId)?.name ?? '–' : '–'}</span> },
    { key: 'acc', label: 'Accounts', align: 'right', sort: (c) => count(c.id), render: (c) => <span className="num">{count(c.id)}</span> },
    {
      key: 'act',
      label: '',
      render: (c) => (
        <span className="flex gap-3 text-[12px]">
          <button className="text-muted hover:text-fg" onClick={(e) => { e.stopPropagation(); setEdit({ ...c, id: uid(), name: `${c.name} (Kopie)`, rules: { ...c.rules, payout: { ...c.rules.payout } } }); }}>duplizieren</button>
          <button className="text-muted hover:text-fg" onClick={(e) => { e.stopPropagation(); db.challengeTypes.update(c.id, { archived: !c.archived }); }}>{c.archived ? 'wiederherstellen' : 'archivieren'}</button>
          <button
            className="text-muted hover:text-neg"
            onClick={async (e) => {
              e.stopPropagation();
              if (confirm(`Typ „${c.name}“ löschen? ${count(c.id)} Accounts behalten ihre Regeln, sind aber nicht mehr verknüpft.`)) await deleteChallengeType(c.id);
            }}
          >
            löschen
          </button>
        </span>
      )
    }
  ];
  return (
    <div>
      <PageHeader
        title="Challenge-Typen"
        sub="Einmal pro Firma und Plan anlegen – beim Account nur noch auswählen. Regeländerungen gelten für alle verknüpften Accounts."
        actions={<button className="btn btn-primary" onClick={() => setEdit(newChallengeType(d.firms[0]?.id ?? ''))}>+ Challenge-Typ</button>}
      />
      <Tabs
        value={showArchived ? 'a' : 'o'}
        onChange={(v) => setShowArchived(v === 'a')}
        tabs={[
          { value: 'o', label: `Aktiv (${d.challengeTypes.filter((c) => !c.archived).length})` },
          { value: 'a', label: `Archiv (${d.challengeTypes.filter((c) => c.archived).length})` }
        ]}
      />
      <Card bodyClass="p-0">
        {rows.length ? (
          <DataTable rows={rows} columns={cols} rowKey={(c) => c.id} onRowClick={(c) => setEdit(c)} />
        ) : (
          <Empty>{showArchived ? 'Keine archivierten Typen.' : 'Noch keine Challenge-Typen. Leg z. B. „Apex 50k Eval“ mit Preis, Target und Drawdown einmal an.'}</Empty>
        )}
      </Card>
      {edit && <ChallengeTypeForm initial={edit} d={d} onClose={() => setEdit(null)} />}
    </div>
  );
}
