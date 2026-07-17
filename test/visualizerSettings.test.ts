import { describe, expect, it } from 'vitest';
import { defaultSettings } from '../src/settings/defaultSettings';
import { normalizeSettings } from '../src/settings/visualizerSettings';

describe('visualizer settings boundaries', () => {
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
  });
});
