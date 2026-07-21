import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  isSettingsDrawerCloseKey,
  reduceSettingsDrawer,
  SettingsDrawer
} from '../src/components/SettingsDrawer';

function renderDrawer(open: boolean): string {
  return renderToStaticMarkup(
    <SettingsDrawer open={open} onOpenChange={() => undefined}>
      <div className="drawer-child">settings</div>
    </SettingsDrawer>
  );
}

describe('settings drawer', () => {
  it('keeps its content mounted while exposing the closed state', () => {
    const html = renderDrawer(false);

    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('settings-drawer-shell closed');
    expect(html).toContain('drawer-child');
    expect(html).toContain('aria-hidden="true"');
  });

  it('exposes the open state and accessible close control', () => {
    const html = renderDrawer(true);

    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('settings-drawer-shell open');
    expect(html).toContain('aria-label="关闭设置面板"');
    expect(html).toContain('id="settings-drawer"');
  });

  it('defines deterministic toggle and keyboard close behavior', () => {
    expect(reduceSettingsDrawer(false, 'toggle')).toBe(true);
    expect(reduceSettingsDrawer(true, 'toggle')).toBe(false);
    expect(reduceSettingsDrawer(true, 'close')).toBe(false);
    expect(reduceSettingsDrawer(false, 'open')).toBe(true);
    expect(isSettingsDrawerCloseKey('Escape')).toBe(true);
    expect(isSettingsDrawerCloseKey('Enter')).toBe(false);
  });
});

describe('settings drawer presentation', () => {
  it('uses a full-width stage and a 40 percent responsive glass overlay', () => {
    const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');

    expect(css).not.toContain('grid-template-columns: 280px minmax(480px, 1fr);');
    expect(css).toContain('.app-shell {\n  position: relative;');
    expect(css).toContain('.settings-trigger');
    expect(css).toContain('top: 50%');
    expect(css).toContain('.settings-drawer-shell');
    expect(css).toContain('position: fixed');
    expect(css).toContain('width: min(350px, 88vw)');
    expect(css).toContain('background: rgba(4, 13, 30, 0.4)');
    expect(css).toContain('backdrop-filter: blur(24px)');
    expect(css).toContain('transform 280ms');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
  });
});
