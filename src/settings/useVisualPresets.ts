import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AppSettings } from '../types.js';
import {
  VisualPresetError,
  addVisualPreset,
  createVisualPresetOptions,
  deleteVisualPreset,
  emptyVisualPresetDocument,
  findVisualPresetByName,
  loadVisualPresetDocument,
  overwriteVisualPreset,
  renameVisualPreset,
  resolveVisualPresetSelectionId,
  saveVisualPresetDocument,
  selectVisualPreset,
  visualPresetMatchesSettings,
  type VisualPresetDocument
} from './visualPresets.js';

export function useVisualPresets(
  settings: AppSettings,
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>
) {
  const [document, setDocument] = useState<VisualPresetDocument>(() => emptyVisualPresetDocument());
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    setDocument(loadVisualPresetDocument(window.localStorage));
  }, []);

  const presets = useMemo(
    () => createVisualPresetOptions(document.presets),
    [document.presets]
  );
  const selectedPresetId = useMemo(
    () => resolveVisualPresetSelectionId(
      document.selectedPresetId,
      document.presets,
      presets
    ),
    [document.presets, document.selectedPresetId, presets]
  );
  const selectedPreset = useMemo(
    () => presets.find((preset) => preset.id === selectedPresetId) ?? null,
    [presets, selectedPresetId]
  );
  const selectedPersonalPreset = selectedPreset?.origin === 'user'
    ? document.presets.find((preset) => preset.id === selectedPreset.id) ?? null
    : null;
  const modified = selectedPreset
    ? !visualPresetMatchesSettings(selectedPreset.settings, settings)
    : false;

  const persistDocument = useCallback((next: VisualPresetDocument, nextMessage: string): boolean => {
    try {
      saveVisualPresetDocument(window.localStorage, next);
      setDocument(next);
      setMessage(nextMessage);
      return true;
    } catch {
      setMessage('保存失败，请检查浏览器存储空间或隐私设置');
      return false;
    }
  }, []);

  const onSelectPreset = useCallback((id: string | null) => {
    const preset = id ? presets.find((entry) => entry.id === id) : undefined;
    const next = selectVisualPreset(document, preset?.id ?? null);
    if (!persistDocument(next, preset ? `已应用“${preset.name}”` : '已切换到临时配置')) {
      return;
    }
    if (preset) {
      void updateSettings(preset.settings);
    }
  }, [document, persistDocument, presets, updateSettings]);

  const onSavePresetAs = useCallback(() => {
    const name = window.prompt('请输入预设名称');
    if (name === null) {
      return;
    }

    try {
      const duplicate = findVisualPresetByName(document, name);
      const timestamp = new Date().toISOString();
      if (duplicate) {
        if (!window.confirm(`预设“${duplicate.name}”已存在，是否覆盖？`)) {
          return;
        }
        persistDocument(
          overwriteVisualPreset(document, duplicate.id, settings, timestamp),
          `已覆盖“${duplicate.name}”`
        );
        return;
      }

      const next = addVisualPreset(
        document,
        name,
        settings,
        window.crypto.randomUUID(),
        timestamp
      );
      persistDocument(next, `已保存“${next.presets.at(-1)?.name ?? name.trim()}”`);
    } catch (error) {
      setMessage(presetErrorMessage(error));
    }
  }, [document, persistDocument, settings]);

  const onOverwritePreset = useCallback(() => {
    if (!selectedPersonalPreset || !window.confirm(`确定覆盖“${selectedPersonalPreset.name}”吗？`)) {
      return;
    }
    persistDocument(
      overwriteVisualPreset(document, selectedPersonalPreset.id, settings, new Date().toISOString()),
      `已覆盖“${selectedPersonalPreset.name}”`
    );
  }, [document, persistDocument, selectedPersonalPreset, settings]);

  const onRenamePreset = useCallback(() => {
    if (!selectedPersonalPreset) {
      return;
    }
    const name = window.prompt('请输入新的预设名称', selectedPersonalPreset.name);
    if (name === null) {
      return;
    }

    try {
      const duplicate = findVisualPresetByName(document, name);
      const timestamp = new Date().toISOString();
      if (duplicate && duplicate.id !== selectedPersonalPreset.id) {
        if (!window.confirm(`预设“${duplicate.name}”已存在，是否覆盖？`)) {
          return;
        }
        const replaced = overwriteVisualPreset(
          document,
          duplicate.id,
          selectedPersonalPreset.settings,
          timestamp
        );
        persistDocument(
          deleteVisualPreset(replaced, selectedPersonalPreset.id),
          `已重命名为“${duplicate.name}”`
        );
        return;
      }

      const next = renameVisualPreset(document, selectedPersonalPreset.id, name, timestamp);
      persistDocument(
        next,
        `已重命名为“${next.presets.find((entry) => entry.id === selectedPersonalPreset.id)?.name ?? name.trim()}”`
      );
    } catch (error) {
      setMessage(presetErrorMessage(error));
    }
  }, [document, persistDocument, selectedPersonalPreset]);

  const onDeletePreset = useCallback(() => {
    if (!selectedPersonalPreset || !window.confirm(`确定删除“${selectedPersonalPreset.name}”吗？`)) {
      return;
    }
    persistDocument(
      deleteVisualPreset(document, selectedPersonalPreset.id),
      `已删除“${selectedPersonalPreset.name}”`
    );
  }, [document, persistDocument, selectedPersonalPreset]);

  return {
    presets,
    selectedPresetId,
    presetModified: modified,
    presetMessage: message,
    onSelectPreset,
    onSavePresetAs,
    onOverwritePreset,
    onRenamePreset,
    onDeletePreset
  };
}

function presetErrorMessage(error: unknown): string {
  return error instanceof VisualPresetError
    ? error.message
    : '保存失败，请检查浏览器存储空间或隐私设置';
}
