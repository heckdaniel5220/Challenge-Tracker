import { describe, expect, it } from 'vitest';
import { parseContract, rootOf } from './instruments';

describe('parseContract', () => {
  it('maps standard month codes', () => {
    expect(parseContract('NQH27')).toEqual({ root: 'NQ', month: 3, year: 2027 });
    expect(parseContract('MNQZ26')).toEqual({ root: 'MNQ', month: 12, year: 2026 });
    expect(parseContract('M2KU26')).toEqual({ root: 'M2K', month: 9, year: 2026 });
    expect(parseContract('ESM6', undefined, 2026)).toEqual({ root: 'ES', month: 6, year: 2026 });
    expect(parseContract('CLF7', undefined, 2026)).toEqual({ root: 'CL', month: 1, year: 2027 });
  });
  it('handles platform formats', () => {
    expect(parseContract('NQ 03-27')).toEqual({ root: 'NQ', month: 3, year: 2027 });
    expect(parseContract('CON.F.US.MNQ.Z26')).toEqual({ root: 'MNQ', month: 12, year: 2026 });
    expect(rootOf('/MESH27')).toBe('MES');
    expect(rootOf('F.US.ENQH25')).toBe('NQ');
    expect(rootOf('mgcg27')).toBe('MGC');
    expect(rootOf('NQH27.CME')).toBe('NQ');
  });
  it('returns the raw root when no month is present', () => {
    expect(parseContract('NQ')).toEqual({ root: 'NQ', month: null, year: null });
  });
});
