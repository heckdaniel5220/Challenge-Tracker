export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <rect x="0.5" y="0.5" width="23" height="23" fill="none" stroke="rgb(var(--line))" />
      <path d="M5 17H9.5V12H14V8H19" stroke="rgb(var(--fg))" strokeWidth="2" fill="none" strokeLinecap="square" />
      <rect x="17.5" y="6.5" width="3" height="3" fill="rgb(var(--pos))" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="flex items-center gap-2.5">
      <Logo />
      <span className="font-mono text-[12px] font-medium uppercase tracking-[0.18em]">Prop Ledger</span>
    </span>
  );
}
