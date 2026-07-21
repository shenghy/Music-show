import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  isPlaylistDrawerCloseKey,
  PlaylistDrawer,
  reducePlaylistDrawer
} from '../src/components/PlaylistDrawer';

describe('playlist drawer', () => {
  it('renders the open contract and accessible trigger', () => {
    const html = renderToStaticMarkup(
      <PlaylistDrawer open onOpenChange={() => undefined}>
        <div>播放队列</div>
      </PlaylistDrawer>
    );

    expect(html).toContain('playlist-drawer-shell open');
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('aria-label="收起播放队列"');
    expect(html).toContain('id="playlist-drawer"');
    expect(html).not.toContain('inert=""');
  });

  it('removes the closed drawer from the focus order', () => {
    const html = renderToStaticMarkup(
      <PlaylistDrawer open={false} onOpenChange={() => undefined}>
        <button>歌曲</button>
      </PlaylistDrawer>
    );

    expect(html).toContain('playlist-drawer-shell closed');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('inert=""');
    expect(html).toContain('aria-label="展开播放队列"');
  });

  it('reduces drawer actions and recognizes Escape', () => {
    expect(reducePlaylistDrawer(true, 'toggle')).toBe(false);
    expect(reducePlaylistDrawer(false, 'toggle')).toBe(true);
    expect(reducePlaylistDrawer(true, 'close')).toBe(false);
    expect(reducePlaylistDrawer(false, 'open')).toBe(true);
    expect(isPlaylistDrawerCloseKey('Escape')).toBe(true);
    expect(isPlaylistDrawerCloseKey('Enter')).toBe(false);
  });

  it('uses a full-width stage and 40 percent drawer surfaces', () => {
    const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
    const appShellRule = readRule(css, '.app-shell');
    const playlistDrawerRule = readRule(css, '.playlist-drawer-shell');
    const settingsDrawerRule = readRule(css, '.settings-drawer-shell');

    expect(appShellRule).toContain('position: relative');
    expect(playlistDrawerRule).toContain('background: rgba(4, 13, 30, 0.4)');
    expect(settingsDrawerRule).toContain('background: rgba(4, 13, 30, 0.4)');
    expect(playlistDrawerRule).not.toContain('opacity: 0.4');
    expect(settingsDrawerRule).not.toContain('opacity: 0.4');
  });
});

function readRule(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) {
    return '';
  }
  const end = css.indexOf('}', start);
  return css.slice(start, end + 1);
}
