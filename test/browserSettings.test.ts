import { describe, expect, it } from 'vitest';
import { defaultSettings } from '../src/settings/defaultSettings';
import { loadBrowserSettings, saveBrowserSettings } from '../src/settings/browserSettings';

function memoryStorage(initial?: string): Storage {
  let value = initial ?? null;
  return {
    getItem: () => value,
    setItem: (_key, next) => { value = next; },
    removeItem: () => { value = null; },
    clear: () => { value = null; },
    key: () => null,
    get length() { return value === null ? 0 : 1; }
  };
}

describe('browser settings persistence', () => {
  it('falls back safely when localStorage contains malformed data', () => {
    expect(loadBrowserSettings(memoryStorage('{bad json'))).toEqual(defaultSettings);
  });

  it('saves and reloads normalized visualizer settings', () => {
    const storage = memoryStorage();
    saveBrowserSettings(storage, {
      ...defaultSettings,
      terrainHeight: 1.45,
      reactorTheme: 'abyss',
      impactColorStart: '#123456',
      impactColorEnd: '#abcdef',
      pulseColorStart: '#010203',
      pulseColorEnd: '#a1b2c3'
    });

    expect(loadBrowserSettings(storage)).toMatchObject({
      terrainHeight: 1.45,
      reactorTheme: 'abyss',
      impactColorStart: '#123456',
      impactColorEnd: '#abcdef',
      pulseColorStart: '#010203',
      pulseColorEnd: '#a1b2c3'
    });
  });
});
