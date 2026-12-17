import { Archive, ArchiveRestore, Trash2 } from 'lucide-react';
import type { Account } from '../db/types';
import { deleteAccountCascade, setAccountArchived } from '../db/repo';

/** Inline archive / restore / delete buttons for an account row. */
export function AccountActions({ a, onDeleted }: { a: Account; onDeleted?: () => void }) {
  const stop = (e: React.MouseEvent) => e.stopPropagation();
  return (
    <span className="flex items-center justify-end gap-1" onClick={stop}>
      <button
        className="rounded p-1.5 text-muted hover:bg-panel2 hover:text-fg"
        title={a.archived ? 'Wiederherstellen' : 'Archivieren'}
        onClick={() => setAccountArchived(a.id, !a.archived)}
      >
        {a.archived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
      </button>
      <button
        className="rounded p-1.5 text-muted hover:bg-panel2 hover:text-neg"
        title="Löschen"
        onClick={async () => {
          if (!confirm(`Challenge „${a.label}“ endgültig löschen – inkl. Trades und Zugangsdaten? Cashflows bleiben ohne Account-Zuordnung erhalten.\n\nTipp: Archivieren behält die Historie.`)) return;
          await deleteAccountCascade(a.id);
          onDeleted?.();
        }}
      >
        <Trash2 size={15} />
      </button>
    </span>
  );
}
