import { writable, get } from 'svelte/store';

export type ThemePreference = 'system' | 'light' | 'dark';
export type SettingsSectionId = 'general' | 'request' | 'mcp' | 'shortcuts' | 'data';

export interface AppSettings {
  theme: ThemePreference;
  defaultResponseFormat: 'pretty' | 'raw';
  wrapResponseLines: boolean;
  editorFontSize: number;
  timeoutMs: number;
  verifySsl: boolean;
  followRedirects: boolean;
  maxRedirects: number;
  userAgent: string;
  saveHistory: boolean;
  historyLimit: number;
}

const STORAGE_KEY = 'tireqx.settings';

export const APP_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.1.0';

export const DEFAULT_SETTINGS: Readonly<AppSettings> = {
  theme: 'system',
  defaultResponseFormat: 'pretty',
  wrapResponseLines: false,
  editorFontSize: 13,
  timeoutMs: 30_000,
  verifySsl: true,
  followRedirects: true,
  maxRedirects: 10,
  userAgent: `TireqX/${APP_VERSION}`,
  saveHistory: true,
  historyLimit: 50
};

export const appSettings = writable<AppSettings>({ ...DEFAULT_SETTINGS });
export const settingsOpen = writable<boolean>(false);
export const activeSettingsSection = writable<SettingsSectionId>('general');

/**
 * Clamps an integer setting value within an inclusive min/max range.
 * @param {unknown} raw - Candidate numeric value from storage or user input.
 * @param {number} fallback - Default value when `raw` is not a valid finite number.
 * @param {number} min - Minimum allowed integer value.
 * @param {number} max - Maximum allowed integer value.
 * @returns {number} Sanitized integer within `[min, max]`.
 */
function clampInt(raw: unknown, fallback: number, min: number, max: number): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

/**
 * Normalizes a partial settings object against `DEFAULT_SETTINGS` with type and range guards.
 * @param {Partial<AppSettings> | null | undefined} input - Raw settings patch or parsed JSON.
 * @returns {AppSettings} Fully validated settings object.
 */
function normalizeSettings(input?: Partial<AppSettings> | null): AppSettings {
  const src = input ?? {};
  const theme: ThemePreference =
    src.theme === 'light' || src.theme === 'dark' || src.theme === 'system'
      ? src.theme
      : DEFAULT_SETTINGS.theme;

  const defaultResponseFormat: 'pretty' | 'raw' =
    src.defaultResponseFormat === 'raw' ? 'raw' : 'pretty';

  return {
    theme,
    defaultResponseFormat,
    wrapResponseLines:
      typeof src.wrapResponseLines === 'boolean'
        ? src.wrapResponseLines
        : DEFAULT_SETTINGS.wrapResponseLines,
    editorFontSize: clampInt(src.editorFontSize, DEFAULT_SETTINGS.editorFontSize, 11, 18),
    timeoutMs: clampInt(src.timeoutMs, DEFAULT_SETTINGS.timeoutMs, 0, 600_000),
    verifySsl: typeof src.verifySsl === 'boolean' ? src.verifySsl : DEFAULT_SETTINGS.verifySsl,
    followRedirects:
      typeof src.followRedirects === 'boolean'
        ? src.followRedirects
        : DEFAULT_SETTINGS.followRedirects,
    maxRedirects: clampInt(src.maxRedirects, DEFAULT_SETTINGS.maxRedirects, 1, 50),
    userAgent: typeof src.userAgent === 'string' ? src.userAgent : DEFAULT_SETTINGS.userAgent,
    saveHistory:
      typeof src.saveHistory === 'boolean' ? src.saveHistory : DEFAULT_SETTINGS.saveHistory,
    historyLimit: clampInt(src.historyLimit, DEFAULT_SETTINGS.historyLimit, 10, 500)
  };
}

/**
 * Applies the selected theme preference to the root HTML element's `data-theme` attribute.
 * @param {ThemePreference} theme - Desired theme (`'system'`, `'light'`, or `'dark'`).
 * @returns {void}
 */
export function applyTheme(theme: ThemePreference): void {
  if (typeof document === 'undefined') return;
  if (theme === 'system') {
    document.documentElement.removeAttribute('data-theme');
  } else {
    document.documentElement.setAttribute('data-theme', theme);
  }
}

/**
 * Persists the current settings object to `localStorage`.
 * @param {AppSettings} next - Validated settings object to store.
 * @returns {void}
 */
function persistSettings(next: AppSettings): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    if (next.theme === 'system') {
      localStorage.removeItem('theme');
    } else {
      localStorage.setItem('theme', next.theme);
    }
  } catch (err) {
    console.error('Failed to persist settings:', err);
  }
}

/**
 * Loads saved settings from `localStorage` (migrating legacy `theme` if present) and applies them.
 * @returns {void}
 */
export function initSettings(): void {
  if (typeof localStorage === 'undefined') return;

  let loaded: Partial<AppSettings> = {};
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try {
      loaded = JSON.parse(raw) as Partial<AppSettings>;
    } catch {
      loaded = {};
    }
  } else {
    const legacyTheme = localStorage.getItem('theme');
    if (legacyTheme === 'dark' || legacyTheme === 'light') {
      loaded.theme = legacyTheme;
    }
  }

  const normalized = normalizeSettings(loaded);
  appSettings.set(normalized);
  applyTheme(normalized.theme);
}

/**
 * Merges a partial settings update into the store, persists it, and applies live UI changes.
 * @param {Partial<AppSettings>} patch - Setting fields to update.
 * @returns {AppSettings} Resulting normalized settings object.
 */
export function updateSettings(patch: Partial<AppSettings>): AppSettings {
  const next = normalizeSettings({ ...get(appSettings), ...patch });
  appSettings.set(next);
  persistSettings(next);
  applyTheme(next.theme);
  return next;
}

/**
 * Restores all application settings to their default values and persists them.
 * @returns {void}
 */
export function resetSettings(): void {
  const next: AppSettings = { ...DEFAULT_SETTINGS };
  appSettings.set(next);
  persistSettings(next);
  applyTheme(next.theme);
}

/**
 * Resolves whether the UI is currently rendered in dark mode for the given preference.
 * @param {ThemePreference} theme - Configured theme preference.
 * @returns {boolean} True when dark theme is currently active.
 */
export function isDarkThemeActive(theme: ThemePreference): boolean {
  if (theme === 'dark') return true;
  if (theme === 'light') return false;
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}
