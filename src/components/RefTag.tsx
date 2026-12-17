/** Personal challenge id as a small mono tag. */
export function RefTag({ id, className = '' }: { id?: string | null; className?: string }) {
  if (!id) return null;
  return <span className={`inline-block whitespace-nowrap rounded-sm border border-line px-1.5 py-px font-mono text-[11px] leading-[16px] text-fg/80 ${className}`}>{id}</span>;
}
