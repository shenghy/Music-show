import { defaultSettings } from './defaultSettings.js';
import type { AppSettings, GridDensity, ReactorThemeSelection, VisualTheme } from '../types.js';

const visualThemes: VisualTheme[] = ['sea', 'love_duet', 'landscape', 'city', 'abstract'];
const reactorThemes: ReactorThemeSelection[] = [
  'auto', 'violet', 'abyss', 'magma', 'black', 'techGreen'
];
const densities: GridDensity[] = ['low', 'medium', 'high'];

export function normalizeSettings(value: Partial<AppSettings> | null | undefined): AppSettings {
  const source = value ?? {};
  return {
    onlineSearch: booleanOr(source.onlineSearch, defaultSettings.onlineSearch),
    visualIntensity: numberInRange(source.visualIntensity, 0.2, 1.4, defaultSettings.visualIntensity),
    particleQuality: memberOr(source.particleQuality, densities, defaultSettings.particleQuality),
    defaultTheme: memberOr(source.defaultTheme, visualThemes, defaultSettings.defaultTheme),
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
    pulseColorEnd: hexColorOr(source.pulseColorEnd, defaultSettings.pulseColorEnd)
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
