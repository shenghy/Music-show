import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AppSettings } from '../types.js';
import {
  VisualPresetError,
  addVisualPreset,
  deleteVisualPreset,
  emptyVisualPresetDocument,
  findVisualPresetByName,
  loadVisualPresetDocument,
  overwriteVisualPreset,
  renameVisualPreset,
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

  const selectedPreset = useMemo(
    () => document.presets.find((preset) => preset.id === document.selectedPresetId) ?? null,
    [document]
  );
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
    const preset = id ? document.presets.find((entry) => entry.id === id) : undefined;
    const next = selectVisualPreset(document, preset?.id ?? null);
    if (!persistDocument(next, preset ? `已应用“${preset.name}”` : '已切换到临时配置')) {
      return;
    }
    if (preset) {
      void updateSettings(preset.settings);
    }
  }, [document, persistDocument, updateSettings]);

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
    if (!selectedPreset || !window.confirm(`确定覆盖“${selectedPreset.name}”吗？`)) {
      return;
    }
    persistDocument(
      overwriteVisualPreset(document, selectedPreset.id, settings, new Date().toISOString()),
      `已覆盖“${selectedPreset.name}”`
    );
  }, [document, persistDocument, selectedPreset, settings]);

  const onRenamePreset = useCallback(() => {
    if (!selectedPreset) {
      return;
    }
    const name = window.prompt('请输入新的预设名称', selectedPreset.name);
    if (name === null) {
      return;
    }

    try {
      const duplicate = findVisualPresetByName(document, name);
      const timestamp = new Date().toISOString();
      if (duplicate && duplicate.id !== selectedPreset.id) {
        if (!window.confirm(`预设“${duplicate.name}”已存在，是否覆盖？`)) {
          return;
        }
        const replaced = overwriteVisualPreset(
          document,
          duplicate.id,
          selectedPreset.settings,
          timestamp
        );
        persistDocument(
          deleteVisualPreset(replaced, selectedPreset.id),
          `已重命名为“${duplicate.name}”`
        );
        return;
      }

      const next = renameVisualPreset(document, selectedPreset.id, name, timestamp);
      persistDocument(
        next,
        `已重命名为“${next.presets.find((entry) => entry.id === selectedPreset.id)?.name ?? name.trim()}”`
      );
    } catch (error) {
      setMessage(presetErrorMessage(error));
    }
  }, [document, persistDocument, selectedPreset]);

  const onDeletePreset = useCallback(() => {
    if (!selectedPreset || !window.confirm(`确定删除“${selectedPreset.name}”吗？`)) {
      return;
    }
    persistDocument(
      deleteVisualPreset(document, selectedPreset.id),
      `已删除“${selectedPreset.name}”`
    );
  }, [document, persistDocument, selectedPreset]);

  return {
    presets: document.presets,
    selectedPresetId: document.selectedPresetId,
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
