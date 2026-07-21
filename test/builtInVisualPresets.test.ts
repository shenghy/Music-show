import { describe, expect, it } from 'vitest';
import {
  BUILT_IN_VISUAL_PRESETS,
  findBuiltInVisualPreset,
  isBuiltInVisualPresetId
} from '../src/settings/builtInVisualPresets';

describe('built-in visual presets', () => {
  it('ships the five browser-derived presets in a stable order', () => {
    expect(BUILT_IN_VISUAL_PRESETS.map(({ id, name }) => ({ id, name }))).toEqual([
      { id: 'builtin:black-green-tech', name: '黑绿科技' },
      { id: 'builtin:black-purple-cool', name: '黑紫酷炫' },
      { id: 'builtin:blue-ocean', name: '蓝色大海' },
      { id: 'builtin:black-gold-rhythm', name: '黑金律动' },
      { id: 'builtin:black-white-forest', name: '黑白森林' }
    ]);
  });

  it('keeps every extracted setting in the permanent catalog', () => {
    expect(BUILT_IN_VISUAL_PRESETS).toEqual([
      {
        id: 'builtin:black-green-tech',
        name: '黑绿科技',
        settings: {
          visualIntensity: 0.85,
          particleQuality: 'medium',
          sensitivity: 1.1,
          terrainHeight: 0.9,
          motionSpeed: 1.2,
          responseRadius: 0.9,
          cameraRotation: true,
          gridDensity: 'high',
          ripplesEnabled: true,
          sparksEnabled: true,
          reactorTheme: 'techGreen',
          impactColorStart: '#06e03c',
          impactColorEnd: '#008a3c',
          pulseColorStart: '#65c88b',
          pulseColorEnd: '#056b19',
          trebleHighlightColor: '#23a432',
          trebleHighlightThreshold: 0.7
        }
      },
      {
        id: 'builtin:black-purple-cool',
        name: '黑紫酷炫',
        settings: {
          visualIntensity: 0.85,
          particleQuality: 'medium',
          sensitivity: 1.3,
          terrainHeight: 0.95,
          motionSpeed: 1.3,
          responseRadius: 0.75,
          cameraRotation: true,
          gridDensity: 'high',
          ripplesEnabled: true,
          sparksEnabled: true,
          reactorTheme: 'black',
          impactColorStart: '#b830f8',
          impactColorEnd: '#bf03b9',
          pulseColorStart: '#da90ee',
          pulseColorEnd: '#ff6beb',
          trebleHighlightColor: '#c601ac',
          trebleHighlightThreshold: 0.55
        }
      },
      {
        id: 'builtin:blue-ocean',
        name: '蓝色大海',
        settings: {
          visualIntensity: 0.85,
          particleQuality: 'medium',
          sensitivity: 1.5,
          terrainHeight: 1.15,
          motionSpeed: 1.7,
          responseRadius: 0.65,
          cameraRotation: true,
          gridDensity: 'high',
          ripplesEnabled: true,
          sparksEnabled: true,
          reactorTheme: 'abyss',
          impactColorStart: '#b4d2f8',
          impactColorEnd: '#0010f0',
          pulseColorStart: '#ffffff',
          pulseColorEnd: '#788cf2',
          trebleHighlightColor: '#77b1fd',
          trebleHighlightThreshold: 0.57
        }
      },
      {
        id: 'builtin:black-gold-rhythm',
        name: '黑金律动',
        settings: {
          visualIntensity: 0.85,
          particleQuality: 'medium',
          sensitivity: 1.2,
          terrainHeight: 1,
          motionSpeed: 0.8,
          responseRadius: 0.75,
          cameraRotation: true,
          gridDensity: 'high',
          ripplesEnabled: true,
          sparksEnabled: true,
          reactorTheme: 'black',
          impactColorStart: '#ff9238',
          impactColorEnd: '#ff830f',
          pulseColorStart: '#ecbb09',
          pulseColorEnd: '#916403',
          trebleHighlightColor: '#ffa305',
          trebleHighlightThreshold: 0.7
        }
      },
      {
        id: 'builtin:black-white-forest',
        name: '黑白森林',
        settings: {
          visualIntensity: 0.85,
          particleQuality: 'medium',
          sensitivity: 1.5,
          terrainHeight: 0.95,
          motionSpeed: 1,
          responseRadius: 0.55,
          cameraRotation: true,
          gridDensity: 'medium',
          ripplesEnabled: true,
          sparksEnabled: true,
          reactorTheme: 'ricePaper',
          impactColorStart: '#aaaaac',
          impactColorEnd: '#87858a',
          pulseColorStart: '#1a1a1a',
          pulseColorEnd: '#fafafa',
          trebleHighlightColor: '#666666',
          trebleHighlightThreshold: 0.63
        }
      }
    ]);
  });

  it('finds and validates only known built-in ids', () => {
    expect(findBuiltInVisualPreset('builtin:black-purple-cool')?.name).toBe('黑紫酷炫');
    expect(isBuiltInVisualPresetId('builtin:black-purple-cool')).toBe(true);
    expect(findBuiltInVisualPreset('builtin:missing')).toBeUndefined();
    expect(isBuiltInVisualPresetId('builtin:missing')).toBe(false);
  });
});
