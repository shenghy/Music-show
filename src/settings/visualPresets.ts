import type { AppSettings } from '../types.js';
import {
  BUILT_IN_VISUAL_PRESETS,
  isBuiltInVisualPresetId
} from './builtInVisualPresets.js';
import { defaultSettings } from './defaultSettings.js';
import { normalizeSettings } from './visualizerSettings.js';

export const VISUAL_PRESET_FIELDS = [
  'visualIntensity',
  'particleQuality',
  'sensitivity',
  'terrainHeight',
  'motionSpeed',
  'responseRadius',
  'cameraRotation',
  'gridDensity',
  'ripplesEnabled',
  'sparksEnabled',
  'reactorTheme',
  'impactColorStart',
  'impactColorEnd',
  'pulseColorStart',
  'pulseColorEnd',
  'trebleHighlightColor',
  'trebleHighlightThreshold'
] as const;

export type VisualPresetField = typeof VISUAL_PRESET_FIELDS[number];
export type VisualPresetSettings = Pick<AppSettings, VisualPresetField>;

export const BROWSER_VISUAL_PRESETS_KEY = 'music-show:presets:v1';
export const MAX_VISUAL_PRESETS = 50;

export type VisualPreset = {
  id: string;
  name: string;
  settings: VisualPresetSettings;
  createdAt: string;
  updatedAt: string;
};

export type VisualPresetOption = {
  id: string;
  name: string;
  displayName: string;
  settings: VisualPresetSettings;
  origin: 'builtin' | 'user';
};

export type VisualPresetDocument = {
  version: 1;
  selectedPresetId: string | null;
  presets: VisualPreset[];
};

export type VisualPresetErrorCode =
  | 'invalid-name'
  | 'duplicate-name'
  | 'limit-reached'
  | 'not-found';

export class VisualPresetError extends Error {
  constructor(public readonly code: VisualPresetErrorCode, message: string) {
    super(message);
    this.name = 'VisualPresetError';
  }
}

export function emptyVisualPresetDocument(): VisualPresetDocument {
  return { version: 1, selectedPresetId: null, presets: [] };
}

export function extractVisualPresetSettings(settings: AppSettings): VisualPresetSettings {
  return {
    visualIntensity: settings.visualIntensity,
    particleQuality: settings.particleQuality,
    sensitivity: settings.sensitivity,
    terrainHeight: settings.terrainHeight,
    motionSpeed: settings.motionSpeed,
    responseRadius: settings.responseRadius,
    cameraRotation: settings.cameraRotation,
    gridDensity: settings.gridDensity,
    ripplesEnabled: settings.ripplesEnabled,
    sparksEnabled: settings.sparksEnabled,
    reactorTheme: settings.reactorTheme,
    impactColorStart: settings.impactColorStart,
    impactColorEnd: settings.impactColorEnd,
    pulseColorStart: settings.pulseColorStart,
    pulseColorEnd: settings.pulseColorEnd,
    trebleHighlightColor: settings.trebleHighlightColor,
    trebleHighlightThreshold: settings.trebleHighlightThreshold
  };
}

export function normalizeVisualPresetSettings(
  value: Partial<VisualPresetSettings> | null | undefined
): VisualPresetSettings {
  return extractVisualPresetSettings(normalizeSettings({
    ...defaultSettings,
    ...value
  }));
}

export function visualPresetMatchesSettings(
  preset: VisualPresetSettings,
  settings: AppSettings
): boolean {
  const normalizedPreset = normalizeVisualPresetSettings(preset);
  const current = extractVisualPresetSettings(normalizeSettings(settings));
  return VISUAL_PRESET_FIELDS.every((field) => normalizedPreset[field] === current[field]);
}

export function visualPresetSettingsEqual(
  left: VisualPresetSettings,
  right: VisualPresetSettings
): boolean {
  const normalizedLeft = normalizeVisualPresetSettings(left);
  const normalizedRight = normalizeVisualPresetSettings(right);
  return VISUAL_PRESET_FIELDS.every(
    (field) => normalizedLeft[field] === normalizedRight[field]
  );
}

export function createVisualPresetOptions(
  personalPresets: readonly VisualPreset[]
): VisualPresetOption[] {
  const builtIns: VisualPresetOption[] = BUILT_IN_VISUAL_PRESETS.map((preset) => ({
    id: preset.id,
    name: preset.name,
    displayName: preset.name,
    settings: normalizeVisualPresetSettings(preset.settings),
    origin: 'builtin'
  }));
  const users = personalPresets.flatMap<VisualPresetOption>((preset) => {
    const sameName = BUILT_IN_VISUAL_PRESETS.find(
      (entry) => normalizedNameKey(entry.name) === normalizedNameKey(preset.name)
    );
    if (sameName && visualPresetSettingsEqual(sameName.settings, preset.settings)) {
      return [];
    }
    return [{
      id: preset.id,
      name: preset.name,
      displayName: sameName ? `${preset.name}（个人）` : preset.name,
      settings: preset.settings,
      origin: 'user'
    }];
  });
  return [...builtIns, ...users];
}

export function resolveVisualPresetSelectionId(
  selectedPresetId: string | null,
  personalPresets: readonly VisualPreset[],
  options: readonly VisualPresetOption[]
): string | null {
  if (!selectedPresetId) {
    return null;
  }
  if (options.some((option) => option.id === selectedPresetId)) {
    return selectedPresetId;
  }
  const hiddenPersonalPreset = personalPresets.find(
    (preset) => preset.id === selectedPresetId
  );
  if (!hiddenPersonalPreset) {
    return null;
  }
  return BUILT_IN_VISUAL_PRESETS.find((builtIn) => (
    normalizedNameKey(builtIn.name) === normalizedNameKey(hiddenPersonalPreset.name)
    && visualPresetSettingsEqual(builtIn.settings, hiddenPersonalPreset.settings)
  ))?.id ?? null;
}

export function findVisualPresetByName(
  document: VisualPresetDocument,
  name: string
): VisualPreset | undefined {
  const normalizedName = name.trim();
  return document.presets.find((preset) => preset.name === normalizedName);
}

export function addVisualPreset(
  document: VisualPresetDocument,
  name: string,
  settings: Partial<VisualPresetSettings>,
  id: string,
  timestamp: string
): VisualPresetDocument {
  const normalizedName = normalizePresetName(name);
  if (document.presets.length >= MAX_VISUAL_PRESETS) {
    throw new VisualPresetError('limit-reached', '最多只能保存 50 个预设');
  }
  if (findVisualPresetByName(document, normalizedName)) {
    throw new VisualPresetError('duplicate-name', '预设名称已存在');
  }
  const preset: VisualPreset = {
    id,
    name: normalizedName,
    settings: normalizeVisualPresetSettings(settings),
    createdAt: timestamp,
    updatedAt: timestamp
  };
  return {
    version: 1,
    selectedPresetId: id,
    presets: [...document.presets, preset]
  };
}

export function overwriteVisualPreset(
  document: VisualPresetDocument,
  id: string,
  settings: Partial<VisualPresetSettings>,
  timestamp: string
): VisualPresetDocument {
  requirePreset(document, id);
  return {
    version: 1,
    selectedPresetId: id,
    presets: document.presets.map((preset) => preset.id === id
      ? { ...preset, settings: normalizeVisualPresetSettings(settings), updatedAt: timestamp }
      : preset)
  };
}

export function renameVisualPreset(
  document: VisualPresetDocument,
  id: string,
  name: string,
  timestamp: string
): VisualPresetDocument {
  requirePreset(document, id);
  const normalizedName = normalizePresetName(name);
  const duplicate = findVisualPresetByName(document, normalizedName);
  if (duplicate && duplicate.id !== id) {
    throw new VisualPresetError('duplicate-name', '预设名称已存在');
  }
  return {
    version: 1,
    selectedPresetId: document.selectedPresetId,
    presets: document.presets.map((preset) => preset.id === id
      ? { ...preset, name: normalizedName, updatedAt: timestamp }
      : preset)
  };
}

export function deleteVisualPreset(
  document: VisualPresetDocument,
  id: string
): VisualPresetDocument {
  requirePreset(document, id);
  return {
    version: 1,
    selectedPresetId: document.selectedPresetId === id ? null : document.selectedPresetId,
    presets: document.presets.filter((preset) => preset.id !== id)
  };
}

export function selectVisualPreset(
  document: VisualPresetDocument,
  id: string | null
): VisualPresetDocument {
  const selectedPresetId = id && (
    isBuiltInVisualPresetId(id)
    || document.presets.some((preset) => preset.id === id)
  ) ? id : null;
  return { ...document, selectedPresetId };
}

export function loadVisualPresetDocument(storage: Storage): VisualPresetDocument {
  try {
    const raw = storage.getItem(BROWSER_VISUAL_PRESETS_KEY);
    if (!raw) {
      return emptyVisualPresetDocument();
    }
    const candidate = JSON.parse(raw) as unknown;
    return normalizeVisualPresetDocument(candidate);
  } catch {
    return emptyVisualPresetDocument();
  }
}

export function saveVisualPresetDocument(
  storage: Storage,
  document: VisualPresetDocument
): void {
  storage.setItem(BROWSER_VISUAL_PRESETS_KEY, JSON.stringify(document));
}

function normalizeVisualPresetDocument(value: unknown): VisualPresetDocument {
  if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.presets)) {
    return emptyVisualPresetDocument();
  }

  const ids = new Set<string>();
  const presets: VisualPreset[] = [];
  for (const candidate of value.presets) {
    if (presets.length >= MAX_VISUAL_PRESETS || !isRecord(candidate)) {
      continue;
    }
    if (
      typeof candidate.id !== 'string'
      || candidate.id.length === 0
      || ids.has(candidate.id)
      || typeof candidate.name !== 'string'
      || typeof candidate.createdAt !== 'string'
      || typeof candidate.updatedAt !== 'string'
      || !isRecord(candidate.settings)
    ) {
      continue;
    }
    try {
      const name = normalizePresetName(candidate.name);
      presets.push({
        id: candidate.id,
        name,
        settings: normalizeVisualPresetSettings(candidate.settings),
        createdAt: candidate.createdAt,
        updatedAt: candidate.updatedAt
      });
      ids.add(candidate.id);
    } catch {
      // A malformed entry must not prevent other presets from loading.
    }
  }

  const selectedPresetId = typeof value.selectedPresetId === 'string'
    && (ids.has(value.selectedPresetId) || isBuiltInVisualPresetId(value.selectedPresetId))
    ? value.selectedPresetId
    : null;
  return { version: 1, selectedPresetId, presets };
}

function normalizePresetName(name: string): string {
  const normalized = name.trim();
  if (normalized.length === 0 || normalized.length > 30) {
    throw new VisualPresetError('invalid-name', '预设名称需要包含 1 到 30 个字符');
  }
  return normalized;
}

function normalizedNameKey(name: string): string {
  return name.trim().toLocaleLowerCase();
}

function requirePreset(document: VisualPresetDocument, id: string): VisualPreset {
  const preset = document.presets.find((entry) => entry.id === id);
  if (!preset) {
    throw new VisualPresetError('not-found', '预设不存在');
  }
  return preset;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
