import { getMeta, setMeta } from '../../db/db';
import { decryptJson, encryptJson } from '../crypto/crypto';
import type { EncryptedBlob } from '../../db/types';
import { PX_DEFAULTS, type ProjectXConfig } from './projectx';

const KEY = 'projectx.config';

/** ProjectX credentials live only AES-GCM-encrypted with the vault key. */
export async function loadPxConfig(key: CryptoKey): Promise<ProjectXConfig | null> {
  const blob = await getMeta<EncryptedBlob | null>(KEY, null);
  if (!blob) return null;
  try {
    return { ...PX_DEFAULTS, ...(await decryptJson<ProjectXConfig>(key, blob)) };
  } catch {
    return null;
  }
}

export async function savePxConfig(key: CryptoKey, cfg: ProjectXConfig | null): Promise<void> {
  await setMeta(KEY, cfg ? await encryptJson(key, cfg) : null);
}
