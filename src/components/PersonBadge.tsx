import type { AppData } from '../state/data';

export const PERSON_COLORS = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];

export function personColor(d: AppData, personId: string): string {
  const p = d.personById.get(personId);
  if (p?.color) return p.color;
  const idx = d.persons.findIndex((x) => x.id === personId);
  return PERSON_COLORS[(idx < 0 ? 0 : idx) % PERSON_COLORS.length];
}

/** Name of the person a challenge is registered to, with a colour dot (identity is never colour-only: the name is always shown). */
export function PersonBadge({ d, personId, className = '' }: { d: AppData; personId?: string | null; className?: string }) {
  if (!personId || !d.personById.has(personId)) return <span className={`text-xs text-muted ${className}`}>ohne Person</span>;
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs ${className}`}>
      <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: personColor(d, personId) }} />
      <span className="font-medium text-fg">{d.personById.get(personId)!.name}</span>
    </span>
  );
}
