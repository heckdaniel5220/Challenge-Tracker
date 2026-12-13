import type { EncryptedBlob } from '../../db/types';

export const PBKDF2_ITERATIONS = 600_000;
const VERIFIER_PLAINTEXT = 'prop-ledger-key-check-v1';

const enc = new TextEncoder();
const dec = new TextDecoder();

export function toB64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromB64(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export function randomBytes(n: number): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(n));
}

export async function deriveKey(password: string, salt: Uint8Array<ArrayBuffer>, iterations = PBKDF2_ITERATIONS): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptString(key: CryptoKey, plaintext: string): Promise<EncryptedBlob> {
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(plaintext));
  return { iv: toB64(iv), ct: toB64(ct) };
}

export async function decryptString(key: CryptoKey, blob: EncryptedBlob): Promise<string> {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(blob.iv) }, key, fromB64(blob.ct));
  return dec.decode(pt);
}

export async function encryptJson(key: CryptoKey, value: unknown): Promise<EncryptedBlob> {
  return encryptString(key, JSON.stringify(value));
}
export async function decryptJson<T>(key: CryptoKey, blob: EncryptedBlob): Promise<T> {
  return JSON.parse(await decryptString(key, blob)) as T;
}

export interface CryptoParams {
  salt: string; // base64
  iterations: number;
  verifier: EncryptedBlob;
}

/** Create new key material for a master password. */
export async function createMasterKey(password: string, iterations = PBKDF2_ITERATIONS): Promise<{ key: CryptoKey; params: CryptoParams }> {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt, iterations);
  const verifier = await encryptString(key, VERIFIER_PLAINTEXT);
  return { key, params: { salt: toB64(salt), iterations, verifier } };
}

/** Returns the key if the password is correct, otherwise null. */
export async function unlockMasterKey(password: string, params: CryptoParams): Promise<CryptoKey | null> {
  const key = await deriveKey(password, fromB64(params.salt), params.iterations);
  try {
    const v = await decryptString(key, params.verifier);
    return v === VERIFIER_PLAINTEXT ? key : null;
  } catch {
    return null;
  }
}

/** Password-based envelope for whole-file backup encryption (own salt). */
export interface PasswordEnvelope {
  format: 'prop-ledger-encrypted-backup';
  version: 1;
  salt: string;
  iterations: number;
  data: EncryptedBlob;
}

export async function encryptWithPassword(password: string, plaintext: string, iterations = PBKDF2_ITERATIONS): Promise<PasswordEnvelope> {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt, iterations);
  return { format: 'prop-ledger-encrypted-backup', version: 1, salt: toB64(salt), iterations, data: await encryptString(key, plaintext) };
}

export async function decryptWithPassword(password: string, env: PasswordEnvelope): Promise<string> {
  const key = await deriveKey(password, fromB64(env.salt), env.iterations);
  return decryptString(key, env.data);
}
