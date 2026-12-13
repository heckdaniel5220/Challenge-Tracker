import { ACCOUNT_STATUSES, ACCOUNT_TYPES, PLATFORMS } from '../db/types';
import { filtersActive } from '../lib/filters';
import type { AppData } from '../state/data';
import { useFilters } from '../state/filters';
import { MultiSelect } from './ui';

export function FilterBar({ d, show }: { d: AppData; show?: ('date' | 'person' | 'firm' | 'status' | 'type' | 'platform' | 'instrument' | 'tags' | 'copier')[] }) {
  const { filters: f, patch, reset } = useFilters();
  const s = new Set(show ?? ['date', 'person', 'firm', 'status', 'type', 'platform', 'instrument', 'tags', 'copier']);
  s.add('person');
  const tags = Array.from(new Set(d.accounts.flatMap((a) => a.tags))).sort();
  const platforms = Array.from(new Set([...PLATFORMS, ...d.accounts.map((a) => a.platform)]));
  return (
    <div className="card mb-4 grid grid-cols-2 gap-2 p-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-11">
      {s.has('date') && (
        <>
          <input type="date" className="inp" value={f.from} onChange={(e) => patch({ from: e.target.value })} title="Von" />
          <input type="date" className="inp" value={f.to} onChange={(e) => patch({ to: e.target.value })} title="Bis" />
        </>
      )}
      {s.has('person') && d.persons.length > 0 && (
        <MultiSelect placeholder="Person" value={f.personIds} onChange={(v) => patch({ personIds: v })} options={[...d.persons.map((p) => ({ value: p.id, label: p.name })), { value: '__none__', label: '– ohne Person –' }]} />
      )}
      {s.has('firm') && <MultiSelect placeholder="Firma" value={f.firmIds} onChange={(v) => patch({ firmIds: v })} options={d.firms.map((x) => ({ value: x.id, label: x.name }))} />}
      {s.has('status') && <MultiSelect placeholder="Status" value={f.statuses} onChange={(v) => patch({ statuses: v as never })} options={ACCOUNT_STATUSES} />}
      {s.has('type') && <MultiSelect placeholder="Typ" value={f.types} onChange={(v) => patch({ types: v as never })} options={ACCOUNT_TYPES} />}
      {s.has('platform') && <MultiSelect placeholder="Plattform" value={f.platforms} onChange={(v) => patch({ platforms: v })} options={platforms.map((p) => ({ value: p, label: p }))} />}
      {s.has('instrument') && <MultiSelect placeholder="Instrument" value={f.instruments} onChange={(v) => patch({ instruments: v })} options={d.instruments.map((i) => ({ value: i.root, label: i.root }))} />}
      {s.has('tags') && <MultiSelect placeholder="Tags" value={f.tags} onChange={(v) => patch({ tags: v })} options={tags.map((t) => ({ value: t, label: t }))} />}
      {s.has('copier') && <MultiSelect placeholder="Copier" value={f.copierGroupIds} onChange={(v) => patch({ copierGroupIds: v })} options={d.copierGroups.map((g) => ({ value: g.id, label: g.name }))} />}
      <button className="btn whitespace-nowrap" disabled={!filtersActive(f)} onClick={reset} title="Filter zurücksetzen">
        Reset
      </button>
    </div>
  );
}
