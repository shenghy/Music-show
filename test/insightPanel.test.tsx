import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { InsightPanel } from '../src/components/InsightPanel';
import { defaultSettings } from '../src/settings/defaultSettings';

describe('sound terrain console', () => {
  it('renders selectable black and tech-green grid themes', () => {
    const html = renderToStaticMarkup(
      <InsightPanel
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
    expect(html).toContain('>科技绿</button>');
  });

  it('renders persistent center and edge impact color controls', () => {
    const html = renderToStaticMarkup(
      <InsightPanel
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
});
