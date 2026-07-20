import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('startup loading screen', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

  it('exists before the application module', () => {
    expect(html).toContain('id="startup-loader"');
    expect(html).toContain('role="progressbar"');
    expect(html.indexOf('id="startup-loader"')).toBeLessThan(html.indexOf('/src/main.tsx'));
    expect(html).toContain('id="startup-progress-fill"');
    expect(html).toContain('id="startup-percent">8%</');
    expect(html).toContain('唤醒声音引擎');
  });

  it('defines energy core, fade, failure and reduced-motion states', () => {
    expect(html).toContain('.startup-core');
    expect(html).toContain('linear-gradient(90deg');
    expect(html).toContain('#startup-loader[data-state="leaving"]');
    expect(html).toContain('#startup-loader[data-state="failed"]');
    expect(html).toContain('@media (prefers-reduced-motion: reduce)');
  });

  it('records the start time before loading the application module', () => {
    const startedAtIndex = html.indexOf('__MUSIC_SHOW_LOADER_STARTED_AT__');
    const moduleIndex = html.indexOf('/src/main.tsx');

    expect(startedAtIndex).toBeGreaterThan(html.indexOf('id="startup-loader"'));
    expect(startedAtIndex).toBeLessThan(moduleIndex);
  });
});
