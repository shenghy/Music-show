import type { AppSettings } from '../types.js';
import { normalizeSettings } from './visualizerSettings.js';

export const BROWSER_SETTINGS_KEY = 'music-show:settings:v1';

export function loadBrowserSettings(storage: Storage): AppSettings {
  try {
    const raw = storage.getItem(BROWSER_SETTINGS_KEY);
    return normalizeSettings(raw ? JSON.parse(raw) as Partial<AppSettings> : undefined);
  } catch {
    return normalizeSettings(undefined);
  }
}

export function saveBrowserSettings(storage: Storage, settings: AppSettings): void {
  storage.setItem(BROWSER_SETTINGS_KEY, JSON.stringify(normalizeSettings(settings)));
}
