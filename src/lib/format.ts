export type Ccy = 'USD' | 'EUR';

const cache = new Map<string, Intl.NumberFormat>();
function nf(key: string, opts: Intl.NumberFormatOptions) {
  let f = cache.get(key);
  if (!f) {
    f = new Intl.NumberFormat('de-DE', opts);
    cache.set(key, f);
  }
  return f;
}

export function money(n: number | null | undefined, ccy: Ccy = 'USD', digits = 2): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '–';
  return nf(`m${ccy}${digits}`, { style: 'currency', currency: ccy, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
}
export function money0(n: number | null | undefined, ccy: Ccy = 'USD'): string {
  return money(n, ccy, 0);
}
export function num(n: number | null | undefined, digits = 2): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '–';
  return nf(`n${digits}`, { minimumFractionDigits: 0, maximumFractionDigits: digits }).format(n);
}
export function pct(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '–';
  return `${num(n, digits)} %`;
}
export function pnlClass(n: number | null | undefined): string {
  if (!n) return 'text-muted';
  return n > 0 ? 'text-pos' : 'text-neg';
}
export function kUsd(n: number): string {
  return n >= 1000 ? `${n / 1000}k` : String(n);
}
