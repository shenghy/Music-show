import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PresetControls } from '../src/components/PresetControls';
import { defaultSettings } from '../src/settings/defaultSettings';
import {
  createVisualPresetOptions,
  extractVisualPresetSettings,
  type VisualPreset
} from '../src/settings/visualPresets';

const presets: VisualPreset[] = [
  {
    id: 'preset-1',
    name: '深海紫光',
    settings: extractVisualPresetSettings(defaultSettings),
    createdAt: '2026-07-19T00:00:00.000Z',
    updatedAt: '2026-07-19T00:00:00.000Z'
  },
  {
    id: 'preset-2',
    name: '绿色科技',
    settings: extractVisualPresetSettings({ ...defaultSettings, reactorTheme: 'techGreen' }),
    createdAt: '2026-07-19T00:00:00.000Z',
    updatedAt: '2026-07-19T00:00:00.000Z'
  }
];
const options = createVisualPresetOptions(presets);

const callbacks = {
  onSelect: () => undefined,
  onSaveAs: () => undefined,
  onOverwrite: () => undefined,
  onRename: () => undefined,
  onDelete: () => undefined
};

describe('preset controls', () => {
  it('renders the selected preset, modification state, and management actions', () => {
    const html = renderToStaticMarkup(
      <PresetControls
        {...callbacks}
        message={null}
        modified
        presets={options}
        selectedPresetId="preset-1"
      />
    );

    expect(html).toContain('aria-label="我的预设"');
    expect(html).toContain('<option value="preset-1" selected="">深海紫光</option>');
    expect(html).toContain('已修改');
    expect(html).toContain('保存为');
    expect(html).toContain('覆盖');
    expect(html).toContain('重命名');
    expect(html).toContain('删除');
  });

  it('disables selected-preset actions for temporary settings', () => {
    const html = renderToStaticMarkup(
      <PresetControls
        {...callbacks}
        message={null}
        modified={false}
        presets={options}
        selectedPresetId={null}
      />
    );

    expect(html).toContain('<option value="" selected="">临时配置</option>');
    expect(html.match(/disabled=""/g)).toHaveLength(3);
  });

  it('renders operation feedback as a status message', () => {
    const html = renderToStaticMarkup(
      <PresetControls
        {...callbacks}
        message="保存失败，请检查浏览器存储空间或隐私设置"
        modified={false}
        presets={options}
        selectedPresetId="preset-1"
      />
    );

    expect(html).toContain('role="status"');
    expect(html).toContain('保存失败，请检查浏览器存储空间或隐私设置');
  });

  it('keeps preset actions compact and wrap-safe', () => {
    const styles = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');

    expect(styles).toMatch(/\.preset-controls\s*\{/);
    expect(styles).toMatch(/\.preset-actions[\s\S]*?flex-wrap:\s*wrap/);
    expect(styles).toMatch(/\.preset-status[\s\S]*?color:/);
  });

  it('renders separate built-in and personal groups', () => {
    const html = renderToStaticMarkup(
      <PresetControls
        {...callbacks}
        message={null}
        modified={false}
        presets={options}
        selectedPresetId="builtin:black-purple-cool"
      />
    );

    expect(html).toContain('<optgroup label="内置预设">');
    expect(html).toContain('<optgroup label="我的预设">');
    expect(html).toContain('黑紫酷炫');
    expect(html).toContain('深海紫光');
  });

  it('only allows management actions for a selected personal preset', () => {
    const builtInHtml = renderToStaticMarkup(
      <PresetControls
        {...callbacks}
        message={null}
        modified={false}
        presets={options}
        selectedPresetId="builtin:black-purple-cool"
      />
    );
    const userHtml = renderToStaticMarkup(
      <PresetControls
        {...callbacks}
        message={null}
        modified={false}
        presets={options}
        selectedPresetId="preset-1"
      />
    );

    expect(builtInHtml.match(/disabled=""/g)).toHaveLength(3);
    expect(userHtml).not.toContain('disabled=""');
  });
});
