import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { InsightPanel } from '../src/components/InsightPanel';
import { defaultSettings } from '../src/settings/defaultSettings';

const presetProps = {
  presets: [],
  selectedPresetId: null,
  presetModified: false,
  presetMessage: null,
  onSelectPreset: () => undefined,
  onSavePresetAs: () => undefined,
  onOverwritePreset: () => undefined,
  onRenamePreset: () => undefined,
  onDeletePreset: () => undefined
};

describe('sound terrain console', () => {
  it('explains that effective density adapts to the viewport', () => {
    const html = renderToStaticMarkup(
      <InsightPanel
        {...presetProps}
        settings={defaultSettings}
        onSettingsChange={() => undefined}
        onResetSettings={() => undefined}
      />
    );

    expect(html).toContain('根据窗口自动控制实际密度');
  });

  it('shows the exact triple-density column counts', () => {
    const html = renderToStaticMarkup(
      <InsightPanel
        {...presetProps}
        settings={defaultSettings}
        onSettingsChange={() => undefined}
        onResetSettings={() => undefined}
      />
    );

    expect(html).toContain('160²');
    expect(html).toContain('239²');
    expect(html).toContain('319²');
    expect(html).not.toContain('68²');
    expect(html).not.toContain('102²');
    expect(html).not.toContain('136²');
  });

  it('labels the compatible cameraRotation field as music-driven disc rotation', () => {
    const html = renderToStaticMarkup(
      <InsightPanel
        {...presetProps}
        settings={{ ...defaultSettings, cameraRotation: true }}
        onSettingsChange={() => undefined}
        onResetSettings={() => undefined}
      />
    );

    expect(html).toContain('圆盘随音乐旋转');
    expect(html).not.toContain('球体随音乐旋转');
    expect(html).not.toContain('镜头缓慢旋转');
  });

  it('renders selectable black and tech-green grid themes', () => {
    const html = renderToStaticMarkup(
      <InsightPanel
        {...presetProps}
        settings={{ ...defaultSettings, reactorTheme: 'black' }}
        onSettingsChange={() => undefined}
        onResetSettings={() => undefined}
      />
    );

    expect(html).toContain('palette-black selected');
    expect(html).toContain('>黑色</button>');
    expect(html).toContain('palette-techGreen');
    expect(html).toContain('aria-label="视觉预设管理"');
    expect(html).toContain('>科技绿</button>');
  });

  it('renders persistent center and edge impact color controls', () => {
    const html = renderToStaticMarkup(
      <InsightPanel
        {...presetProps}
        settings={{
          ...defaultSettings,
          impactColorStart: '#123456',
          impactColorEnd: '#abcdef'
        }}
        onSettingsChange={() => undefined}
        onResetSettings={() => undefined}
      />
    );

    expect(html).toContain('aria-label="冲击中心颜色"');
    expect(html).toContain('value="#123456"');
    expect(html).toContain('aria-label="扩散边缘颜色"');
    expect(html).toContain('value="#abcdef"');
  });

  it('renders persistent ordinary pulse gradient color controls', () => {
    const html = renderToStaticMarkup(
      <InsightPanel
        {...presetProps}
        settings={{
          ...defaultSettings,
          pulseColorStart: '#1020a0',
          pulseColorEnd: '#a020f0'
        }}
        onSettingsChange={() => undefined}
        onResetSettings={() => undefined}
      />
    );

    expect(html).toContain('aria-label="律动发光起始色"');
    expect(html).toContain('value="#1020a0"');
    expect(html).toContain('aria-label="律动发光结束色"');
    expect(html).toContain('value="#a020f0"');
  });

  it('renders persistent center treble highlight color and threshold controls', () => {
    const html = renderToStaticMarkup(
      <InsightPanel
        {...presetProps}
        settings={{
          ...defaultSettings,
          trebleHighlightColor: '#f0c020',
          trebleHighlightThreshold: 0.74
        }}
        onSettingsChange={() => undefined}
        onResetSettings={() => undefined}
      />
    );

    expect(html).toContain('aria-label="高频高亮颜色"');
    expect(html).toContain('value="#f0c020"');
    expect(html).toContain('高亮触发高度');
    expect(html).toContain('value="0.74"');
    expect(html).toContain('min="0.4"');
    expect(html).toContain('max="0.95"');
  });

  it('renders six manual themes including warm rice paper without semantic controls', () => {
    const html = renderToStaticMarkup(
      <InsightPanel
        {...presetProps}
        settings={defaultSettings}
        onSettingsChange={() => undefined}
        onResetSettings={() => undefined}
      />
    );

    expect(html.match(/palette-option/g)).toHaveLength(6);
    expect(html).toContain('palette-violet');
    expect(html).toContain('palette-abyss');
    expect(html).toContain('palette-magma');
    expect(html).toContain('palette-black');
    expect(html).toContain('palette-techGreen');
    expect(html).toContain('palette-ricePaper');
    expect(html).toContain('宣纸白');
    expect(html).not.toContain('palette-auto');
    expect(html).not.toContain('semantic-settings');
    expect(html).not.toContain('insight-readout');
  });
});
