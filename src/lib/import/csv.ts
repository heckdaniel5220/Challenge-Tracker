import Papa from 'papaparse';
import type { Row } from './convert';

export function parseCsv(text: string): { headers: string[]; rows: Row[] } {
  const res = Papa.parse<Row>(text.replace(/^﻿/, ''), { header: true, skipEmptyLines: 'greedy', transformHeader: (h) => h.trim() });
  return { headers: res.meta.fields ?? [], rows: res.data };
}

function esc(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(headers: string[], rows: unknown[][], sep = ';'): string {
  return [headers.map(esc).join(sep), ...rows.map((r) => r.map(esc).join(sep))].join('\n');
}
