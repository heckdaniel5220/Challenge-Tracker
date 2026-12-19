import { getMeta, setMeta } from '../../db/db';
import { decryptJson, encryptJson } from '../crypto/crypto';
import type { EncryptedBlob } from '../../db/types';
import { PX_DEFAULTS, type ProjectXConfig } from './projectx';
import { FREE_DEFAULTS, type FreeConfig } from './free';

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

const FREE_KEY = 'freefeed.config';

export async function loadFreeConfig(key: CryptoKey): Promise<FreeConfig | null> {
  const blob = await getMeta<EncryptedBlob | null>(FREE_KEY, null);
  if (!blob) return null;
  try {
    return { ...FREE_DEFAULTS, ...(await decryptJson<FreeConfig>(key, blob)) };
  } catch {
    return null;
  }
}

export async function saveFreeConfig(key: CryptoKey, cfg: FreeConfig | null): Promise<void> {
  await setMeta(FREE_KEY, cfg ? await encryptJson(key, cfg) : null);
}

export type TrendSource = 'free' | 'projectx';
export const loadTrendSource = () => getMeta<TrendSource>('trend.source', 'free');
export const saveTrendSource = (s: TrendSource) => setMeta('trend.source', s);
