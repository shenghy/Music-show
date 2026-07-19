import {
  Cloud,
  Gauge,
  Orbit,
  Radio,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Waves,
  WifiOff
} from 'lucide-react';
import type { ReactElement } from 'react';
import type { AppSettings, ReactorThemeSelection, SongInsight, VisualTheme } from '../types';
import type { VisualPreset } from '../settings/visualPresets';
import { PresetControls } from './PresetControls';

type InsightPanelProps = {
  insight: SongInsight;
  settings: AppSettings;
  onSettingsChange: (settings: Partial<AppSettings>) => void;
  onResetSettings: () => void;
  presets: VisualPreset[];
  selectedPresetId: string | null;
  presetModified: boolean;
  presetMessage: string | null;
  onSelectPreset: (id: string | null) => void;
  onSavePresetAs: () => void;
  onOverwritePreset: () => void;
  onRenamePreset: () => void;
  onDeletePreset: () => void;
};

const semanticThemes: VisualTheme[] = ['abstract', 'sea', 'love_duet', 'landscape', 'city'];
const reactorThemes: ReactorThemeSelection[] = [
  'auto', 'violet', 'abyss', 'magma', 'black', 'techGreen'
];

export function InsightPanel({
  insight,
  settings,
  onSettingsChange,
  onResetSettings,
  presets,
  selectedPresetId,
  presetModified,
  presetMessage,
  onSelectPreset,
  onSavePresetAs,
  onOverwritePreset,
  onRenamePreset,
  onDeletePreset
}: InsightPanelProps): ReactElement {
  return (
    <aside className="insight-panel">
      <div className="panel-header compact">
        <div>
          <span className="eyebrow">Reactor Console</span>
          <h2>声音地形控制台</h2>
        </div>
        {insight.source === 'online' ? <Cloud size={20} /> : <WifiOff size={20} />}
      </div>

      <div className="insight-readout">
        <span className="theme-chip">{labelSemanticTheme(insight.theme)}</span>
        <strong>{Math.round(insight.confidence * 100)}%</strong>
        <small>{sourceLabel(insight.source)}</small>
      </div>
      <p className="summary-text">{insight.summary}</p>

      <PresetControls
        message={presetMessage}
        modified={presetModified}
        presets={presets}
        selectedPresetId={selectedPresetId}
        onDelete={onDeletePreset}
        onOverwrite={onOverwritePreset}
        onRename={onRenamePreset}
        onSaveAs={onSavePresetAs}
        onSelect={onSelectPreset}
      />

      <div className="settings-scroll">
        <ControlRange
          icon={<Gauge size={15} />}
          label="总体灵敏度"
          min={0.4}
          max={2}
          step={0.05}
          value={settings.sensitivity}
          onChange={(sensitivity) => onSettingsChange({ sensitivity })}
        />
        <ControlRange
          icon={<SlidersHorizontal size={15} />}
          label="地形高度"
          min={0.35}
          max={2}
          step={0.05}
          value={settings.terrainHeight}
          onChange={(terrainHeight) => onSettingsChange({ terrainHeight })}
        />
        <ControlRange
          icon={<Waves size={15} />}
          label="起伏速度"
          min={0.25}
          max={2}
          step={0.05}
          value={settings.motionSpeed}
          onChange={(motionSpeed) => onSettingsChange({ motionSpeed })}
        />
        <ControlRange
          icon={<Radio size={15} />}
          label="响应范围"
          min={0.3}
          max={1.5}
          step={0.05}
          value={settings.responseRadius}
          onChange={(responseRadius) => onSettingsChange({ responseRadius })}
        />

        <div className="control-section compact-control">
          <label>
            <span><SlidersHorizontal size={15} />网格密度</span>
            <select
              value={settings.gridDensity}
              onChange={(event) => onSettingsChange({ gridDensity: event.target.value as AppSettings['gridDensity'] })}
            >
              <option value="low">节能 · 160²</option>
              <option value="medium">均衡 · 239²</option>
              <option value="high">精细 · 319²</option>
            </select>
          </label>
          <small className="control-hint">根据窗口自动控制实际密度</small>
        </div>

        <Toggle
          checked={settings.cameraRotation}
          icon={<Orbit size={15} />}
          label="球体随音乐旋转"
          onChange={(cameraRotation) => onSettingsChange({ cameraRotation })}
        />
        <Toggle
          checked={settings.ripplesEnabled}
          icon={<Waves size={15} />}
          label="低频扩散涟漪"
          onChange={(ripplesEnabled) => onSettingsChange({ ripplesEnabled })}
        />
        <Toggle
          checked={settings.sparksEnabled}
          icon={<Sparkles size={15} />}
          label="高频火花流星"
          onChange={(sparksEnabled) => onSettingsChange({ sparksEnabled })}
        />
        <Toggle
          checked={settings.onlineSearch}
          icon={<Radio size={15} />}
          label="联网语义识别"
          onChange={(onlineSearch) => onSettingsChange({ onlineSearch })}
        />

        <ColorControl
          label="冲击中心颜色"
          value={settings.impactColorStart}
          onChange={(impactColorStart) => onSettingsChange({ impactColorStart })}
        />
        <ColorControl
          label="扩散边缘颜色"
          value={settings.impactColorEnd}
          onChange={(impactColorEnd) => onSettingsChange({ impactColorEnd })}
        />
        <ColorControl
          label="律动发光起始色"
          value={settings.pulseColorStart}
          onChange={(pulseColorStart) => onSettingsChange({ pulseColorStart })}
        />
        <ColorControl
          label="律动发光结束色"
          value={settings.pulseColorEnd}
          onChange={(pulseColorEnd) => onSettingsChange({ pulseColorEnd })}
        />

        <div className="palette-grid" aria-label="反应堆色彩主题">
          {reactorThemes.map((theme) => (
            <button
              className={`palette-option palette-${theme} ${settings.reactorTheme === theme ? 'selected' : ''}`}
              key={theme}
              type="button"
              onClick={() => onSettingsChange({ reactorTheme: theme })}
            >
              <i />{labelReactorTheme(theme)}
            </button>
          ))}
        </div>

        <details className="semantic-settings">
          <summary>语义场景回退</summary>
          <div className="theme-grid" aria-label="默认语义主题">
            {semanticThemes.map((theme) => (
              <button
                className={settings.defaultTheme === theme ? 'selected' : ''}
                key={theme}
                type="button"
                onClick={() => onSettingsChange({ defaultTheme: theme })}
              >
                {labelSemanticTheme(theme)}
              </button>
            ))}
          </div>
        </details>
      </div>

      <button className="reset-button" type="button" onClick={onResetSettings}>
        <RotateCcw size={15} />恢复默认值
      </button>
    </aside>
  );
}

function ColorControl({
  label,
  value,
  onChange
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}): ReactElement {
  return (
    <div className="control-section compact-control">
      <label>
        <span>{label}</span>
        <input
          aria-label={label}
          type="color"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
    </div>
  );
}

function ControlRange({
  icon,
  label,
  min,
  max,
  step,
  value,
  onChange
}: {
  icon: ReactElement;
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
}): ReactElement {
  return (
    <div className="control-section range-control">
      <label>
        <span>{icon}{label}</span>
        <output>{value.toFixed(2)}</output>
      </label>
      <input
        aria-label={label}
        max={max}
        min={min}
        step={step}
        type="range"
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

function Toggle({
  checked,
  icon,
  label,
  onChange
}: {
  checked: boolean;
  icon: ReactElement;
  label: string;
  onChange: (checked: boolean) => void;
}): ReactElement {
  return (
    <div className="control-section compact-control">
      <label className="toggle-row">
        <span>{icon}{label}</span>
        <input checked={checked} type="checkbox" onChange={(event) => onChange(event.target.checked)} />
      </label>
    </div>
  );
}

function labelSemanticTheme(theme: VisualTheme): string {
  return {
    sea: '深海',
    love_duet: '双声',
    landscape: '地景',
    city: '城市',
    abstract: '抽象'
  }[theme];
}

function labelReactorTheme(theme: ReactorThemeSelection): string {
  return {
    auto: '语义自动',
    violet: '紫晶核心',
    abyss: '深渊蓝',
    magma: '熔岩红',
    black: '黑色',
    techGreen: '科技绿'
  }[theme];
}

function sourceLabel(source: SongInsight['source']): string {
  return {
    online: '联网歌词与简介',
    fallback: '本地文件信息',
    disabled: '联网搜索已关闭',
    metadata: '音乐标签'
  }[source];
}
