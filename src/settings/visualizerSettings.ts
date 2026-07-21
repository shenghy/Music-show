import { defaultSettings } from './defaultSettings.js';
import type { AppSettings, GridDensity, ReactorThemeSelection } from '../types.js';

const reactorThemes: ReactorThemeSelection[] = [
  'violet', 'abyss', 'magma', 'black', 'techGreen', 'ricePaper'
];
const densities: GridDensity[] = ['low', 'medium', 'high'];

export function normalizeSettings(
  value: Partial<AppSettings> | null | undefined
): AppSettings {
  const source = value ?? {};
  return {
    visualIntensity: numberInRange(source.visualIntensity, 0.2, 1.4, defaultSettings.visualIntensity),
    particleQuality: memberOr(source.particleQuality, densities, defaultSettings.particleQuality),
    sensitivity: numberInRange(source.sensitivity, 0.4, 2, defaultSettings.sensitivity),
    terrainHeight: numberInRange(source.terrainHeight, 0.35, 2, defaultSettings.terrainHeight),
    motionSpeed: numberInRange(source.motionSpeed, 0.25, 2, defaultSettings.motionSpeed),
    responseRadius: numberInRange(source.responseRadius, 0.3, 1.5, defaultSettings.responseRadius),
    cameraRotation: booleanOr(source.cameraRotation, defaultSettings.cameraRotation),
    gridDensity: memberOr(source.gridDensity, densities, defaultSettings.gridDensity),
    ripplesEnabled: booleanOr(source.ripplesEnabled, defaultSettings.ripplesEnabled),
    sparksEnabled: booleanOr(source.sparksEnabled, defaultSettings.sparksEnabled),
    reactorTheme: memberOr(source.reactorTheme, reactorThemes, defaultSettings.reactorTheme),
    impactColorStart: hexColorOr(source.impactColorStart, defaultSettings.impactColorStart),
    impactColorEnd: hexColorOr(source.impactColorEnd, defaultSettings.impactColorEnd),
    pulseColorStart: hexColorOr(source.pulseColorStart, defaultSettings.pulseColorStart),
    pulseColorEnd: hexColorOr(source.pulseColorEnd, defaultSettings.pulseColorEnd),
    trebleHighlightColor: hexColorOr(
      source.trebleHighlightColor,
      defaultSettings.trebleHighlightColor
    ),
    trebleHighlightThreshold: numberInRange(
      source.trebleHighlightThreshold,
      0.4,
      0.95,
      defaultSettings.trebleHighlightThreshold
    )
  };
}

function hexColorOr(value: unknown, fallback: string): string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
    ? value.toLowerCase()
    : fallback;
}

function numberInRange(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

function booleanOr(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function memberOr<T extends string>(value: unknown, choices: readonly T[], fallback: T): T {
  return typeof value === 'string' && choices.includes(value as T) ? value as T : fallback;
}
