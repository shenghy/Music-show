import { describe, expect, it } from 'vitest';
import { defaultSettings } from '../src/settings/defaultSettings';
import { normalizeSettings } from '../src/settings/visualizerSettings';

describe('visualizer settings boundaries', () => {
  it('uses the approved dark blue-purple impact gradient by default', () => {
    expect(defaultSettings).toMatchObject({
      reactorTheme: 'violet',
      impactColorStart: '#24105e',
      impactColorEnd: '#6329b8',
      pulseColorStart: '#4f7dff',
      pulseColorEnd: '#9b5cff',
      trebleHighlightColor: '#ffd84d',
      trebleHighlightThreshold: 0.75
    });
    expect(defaultSettings).not.toHaveProperty('onlineSearch');
    expect(defaultSettings).not.toHaveProperty('defaultTheme');
  });

  it('normalizes the treble highlight color and clamps its height threshold', () => {
    expect(normalizeSettings({
      trebleHighlightColor: '#F0C020',
      trebleHighlightThreshold: 0.1
    })).toMatchObject({
      trebleHighlightColor: '#f0c020',
      trebleHighlightThreshold: 0.4
    });
    expect(normalizeSettings({
      trebleHighlightColor: 'yellow',
      trebleHighlightThreshold: 4
    })).toMatchObject({
      trebleHighlightColor: defaultSettings.trebleHighlightColor,
      trebleHighlightThreshold: 0.95
    });
  });

  it('clamps numeric controls and accepts valid switches', () => {
    const settings = normalizeSettings({
      sensitivity: 99,
      terrainHeight: -1,
      motionSpeed: 0,
      responseRadius: 5,
      cameraRotation: false,
      ripplesEnabled: false,
      sparksEnabled: false,
      gridDensity: 'high',
      reactorTheme: 'magma'
    });

    expect(settings.sensitivity).toBe(2);
    expect(settings.terrainHeight).toBe(0.35);
    expect(settings.motionSpeed).toBe(0.25);
    expect(settings.responseRadius).toBe(1.5);
    expect(settings.cameraRotation).toBe(false);
    expect(settings.gridDensity).toBe('high');
    expect(settings.reactorTheme).toBe('magma');
  });

  it('migrates incomplete persisted settings onto current defaults', () => {
    const settings = normalizeSettings({ visualIntensity: 1.2 });

    expect(settings.visualIntensity).toBe(1.2);
    expect(settings.gridDensity).toBe(defaultSettings.gridDensity);
    expect(settings.reactorTheme).toBe(defaultSettings.reactorTheme);
    expect(settings.impactColorStart).toBe(defaultSettings.impactColorStart);
    expect(settings.impactColorEnd).toBe(defaultSettings.impactColorEnd);
    expect(settings.pulseColorStart).toBe(defaultSettings.pulseColorStart);
    expect(settings.pulseColorEnd).toBe(defaultSettings.pulseColorEnd);
  });

  it('accepts all six persistent manual theme selections', () => {
    for (const reactorTheme of [
      'violet', 'abyss', 'magma', 'black', 'techGreen', 'ricePaper'
    ] as const) {
      expect(normalizeSettings({ reactorTheme }).reactorTheme).toBe(reactorTheme);
    }
  });

  it('migrates legacy semantic settings to violet without changing visual values', () => {
    const settings = normalizeSettings({
      reactorTheme: 'auto',
      onlineSearch: true,
      defaultTheme: 'sea',
      terrainHeight: 1.4,
      pulseColorStart: '#123456'
    } as never);

    expect(settings.reactorTheme).toBe('violet');
    expect(settings.terrainHeight).toBe(1.4);
    expect(settings.pulseColorStart).toBe('#123456');
    expect(settings).not.toHaveProperty('onlineSearch');
    expect(settings).not.toHaveProperty('defaultTheme');
  });

  it('normalizes valid impact colors and independently rejects malformed values', () => {
    expect(normalizeSettings({
      ...defaultSettings,
      impactColorStart: '#12ABef',
      impactColorEnd: '#fedcba'
    })).toMatchObject({
      impactColorStart: '#12abef',
      impactColorEnd: '#fedcba'
    });

    expect(normalizeSettings({
      ...defaultSettings,
      impactColorStart: 'purple',
      impactColorEnd: '#ffff'
    })).toMatchObject({
      impactColorStart: defaultSettings.impactColorStart,
      impactColorEnd: defaultSettings.impactColorEnd
    });
  });

  it('normalizes valid pulse colors and independently rejects malformed values', () => {
    expect(normalizeSettings({
      ...defaultSettings,
      pulseColorStart: '#45F0ff',
      pulseColorEnd: '#9D4dFF'
    })).toMatchObject({
      pulseColorStart: '#45f0ff',
      pulseColorEnd: '#9d4dff'
    });

    expect(normalizeSettings({
      ...defaultSettings,
      pulseColorStart: 'blue',
      pulseColorEnd: '#123'
    })).toMatchObject({
      pulseColorStart: defaultSettings.pulseColorStart,
      pulseColorEnd: defaultSettings.pulseColorEnd
    });
  });
});
