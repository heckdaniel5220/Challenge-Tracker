import { describe, expect, it } from 'vitest';
import { createMasterKey, decryptJson, decryptWithPassword, encryptJson, encryptWithPassword, unlockMasterKey } from './crypto';

describe('crypto layer', () => {
  it('derives, verifies and round-trips (reduced iterations for test speed)', async () => {
    const { key, params } = await createMasterKey('correct horse', 1000);
    expect(params.iterations).toBe(1000);
    const blob = await encryptJson(key, { pw: 'geheim' });
    expect(blob.ct).not.toContain('geheim');
    const again = await unlockMasterKey('correct horse', params);
    expect(again).not.toBeNull();
    expect(await decryptJson(again!, blob)).toEqual({ pw: 'geheim' });
    expect(await unlockMasterKey('wrong', params)).toBeNull();
  });
  it('uses random IVs', async () => {
    const { key } = await createMasterKey('x', 1000);
    const a = await encryptJson(key, 'same');
    const b = await encryptJson(key, 'same');
    expect(a.iv).not.toBe(b.iv);
  });
  it('password envelope', async () => {
    const env = await encryptWithPassword('pw', '{"a":1}', 1000);
    expect(await decryptWithPassword('pw', env)).toBe('{"a":1}');
    await expect(decryptWithPassword('nope', env)).rejects.toBeTruthy();
  });
});
