export interface AppSettings {
  autoLockMinutes: number;
  displayCurrency: 'USD' | 'EUR';
  clipboardClearSeconds: number;
  lastBackupAt: string | null;
}

export const DEFAULT_SETTINGS: AppSettings = {
  autoLockMinutes: 15,
  displayCurrency: 'USD',
  clipboardClearSeconds: 30,
  lastBackupAt: null
};

export const META_KEYS = {
  crypto: 'crypto',
  settings: 'settings',
  mapping: (preset: string) => `mapping:${preset}`
};
