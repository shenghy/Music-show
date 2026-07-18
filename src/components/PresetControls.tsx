import type { ChangeEvent, ReactElement } from 'react';
import type { VisualPreset } from '../settings/visualPresets';

export type PresetControlsProps = {
  presets: VisualPreset[];
  selectedPresetId: string | null;
  modified: boolean;
  message: string | null;
  onSelect: (id: string | null) => void;
  onSaveAs: () => void;
  onOverwrite: () => void;
  onRename: () => void;
  onDelete: () => void;
};

export function PresetControls({
  presets,
  selectedPresetId,
  modified,
  message,
  onSelect,
  onSaveAs,
  onOverwrite,
  onRename,
  onDelete
}: PresetControlsProps): ReactElement {
  const hasSelection = selectedPresetId !== null;

  const handleSelect = (event: ChangeEvent<HTMLSelectElement>) => {
    onSelect(event.target.value || null);
  };

  return (
    <section className="preset-controls" aria-label="视觉预设管理">
      <div className="preset-heading">
        <span>我的预设</span>
        {hasSelection && modified ? <small className="preset-status">已修改</small> : null}
      </div>
      <div className="preset-row">
        <select aria-label="我的预设" value={selectedPresetId ?? ''} onChange={handleSelect}>
          <option value="">临时配置</option>
          {presets.map((preset) => (
            <option key={preset.id} value={preset.id}>{preset.name}</option>
          ))}
        </select>
        <button type="button" onClick={onSaveAs}>保存为</button>
      </div>
      <div className="preset-actions">
        <button disabled={!hasSelection} type="button" onClick={onOverwrite}>覆盖</button>
        <button disabled={!hasSelection} type="button" onClick={onRename}>重命名</button>
        <button disabled={!hasSelection} type="button" onClick={onDelete}>删除</button>
      </div>
      {message ? <small className="preset-message" role="status">{message}</small> : null}
    </section>
  );
}
