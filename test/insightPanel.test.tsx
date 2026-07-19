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
        insight={{
          title: '', artist: '', lyrics: '', summary: '', theme: 'abstract', confidence: 0, source: 'fallback'
        }}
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
        insight={{
          title: '', artist: '', lyrics: '', summary: '', theme: 'abstract', confidence: 0, source: 'fallback'
        }}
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

  it('labels the compatible cameraRotation field as music-driven planet rotation', () => {
    const html = renderToStaticMarkup(
      <InsightPanel
        {...presetProps}
        insight={{
          title: '', artist: '', lyrics: '', summary: '', theme: 'abstract', confidence: 0, source: 'fallback'
        }}
        settings={{ ...defaultSettings, cameraRotation: true }}
        onSettingsChange={() => undefined}
        onResetSettings={() => undefined}
      />
    );

    expect(html).toContain('球体随音乐旋转');
    expect(html).not.toContain('镜头缓慢旋转');
  });

  it('renders selectable black and tech-green grid themes', () => {
    const html = renderToStaticMarkup(
      <InsightPanel
        {...presetProps}
        insight={{
          title: '', artist: '', lyrics: '', summary: '', theme: 'abstract', confidence: 0, source: 'fallback'
        }}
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
        insight={{
          title: '',
          artist: '',
          lyrics: '',
          summary: '',
          theme: 'abstract',
          confidence: 0,
          source: 'fallback'
        }}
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
        insight={{
          title: '', artist: '', lyrics: '', summary: '', theme: 'abstract', confidence: 0, source: 'fallback'
        }}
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
});
