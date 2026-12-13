import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createMasterKey, unlockMasterKey } from '../lib/crypto/crypto';
import { changeMasterPassword, getCryptoParams, setCryptoParams } from '../db/repo';
import { useSettings } from './settings';

type Status = 'loading' | 'setup' | 'locked' | 'unlocked';

interface VaultCtx {
  status: Status;
  key: CryptoKey | null;
  setup: (pw: string) => Promise<void>;
  unlock: (pw: string) => Promise<boolean>;
  lock: () => void;
  changePassword: (oldPw: string, newPw: string) => Promise<boolean>;
  verifyPassword: (pw: string) => Promise<boolean>;
  refresh: () => Promise<void>;
}

const Ctx = createContext<VaultCtx | null>(null);

export function VaultProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [key, setKey] = useState<CryptoKey | null>(null);
  const settings = useSettings();
  const timer = useRef<number | null>(null);

  const refresh = useCallback(async () => {
    const p = await getCryptoParams();
    setKey(null);
    setStatus(p ? 'locked' : 'setup');
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const lock = useCallback(() => {
    setKey(null);
    setStatus('locked');
  }, []);

  // auto-lock on inactivity
  useEffect(() => {
    if (status !== 'unlocked') return;
    const ms = Math.max(1, settings.autoLockMinutes) * 60000;
    const reset = () => {
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(lock, ms);
    };
    const events = ['mousemove', 'keydown', 'pointerdown', 'scroll', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => {
      events.forEach((e) => window.removeEventListener(e, reset));
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [status, settings.autoLockMinutes, lock]);

  const setup = useCallback(async (pw: string) => {
    const { key, params } = await createMasterKey(pw);
    await setCryptoParams(params);
    setKey(key);
    setStatus('unlocked');
  }, []);

  const unlock = useCallback(async (pw: string) => {
    const p = await getCryptoParams();
    if (!p) return false;
    const k = await unlockMasterKey(pw, p);
    if (!k) return false;
    setKey(k);
    setStatus('unlocked');
    return true;
  }, []);

  const verifyPassword = useCallback(async (pw: string) => {
    const p = await getCryptoParams();
    return !!p && !!(await unlockMasterKey(pw, p));
  }, []);

  const changePassword = useCallback(async (oldPw: string, newPw: string) => {
    const p = await getCryptoParams();
    if (!p) return false;
    const oldKey = await unlockMasterKey(oldPw, p);
    if (!oldKey) return false;
    const k = await changeMasterPassword(oldKey, newPw);
    setKey(k);
    return true;
  }, []);

  return <Ctx.Provider value={{ status, key, setup, unlock, lock, changePassword, verifyPassword, refresh }}>{children}</Ctx.Provider>;
}

export function useVault(): VaultCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('VaultProvider missing');
  return c;
}
