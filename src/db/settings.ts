export interface AppSettings {
  autoLockMinutes: number;
  displayCurrency: 'USD' | 'EUR';
  clipboardClearSeconds: number;
  lastBackupAt: string | null;
  /** Dashboard order / visibility / sizes; null = default */
  dashboard?: import('../lib/dashboardLayout').DashboardLayout | null;
  /** Case opening sound */
  caseSound?: boolean;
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
