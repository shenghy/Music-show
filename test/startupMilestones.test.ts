import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('startup milestone wiring', () => {
  it('reports module and settings milestones', () => {
    expect(read('../src/main.tsx')).toContain("reportStartupStage('modules')");
    expect(read('../src/App.tsx')).toContain("reportStartupStage('settings')");
  });

  it('completes only after the first visual frame update', () => {
    const stage = read('../src/components/VisualizerStage.tsx');

    expect(stage).toContain("reportStartupStage('terrain')");
    expect(stage).toContain("reportStartupStage('firstFrame')");
    expect(stage).toMatch(/director\.update\([\s\S]*completeStartup\(\);/);
  });

  it('keeps startup failures visible', () => {
    const main = read('../src/main.tsx');

    expect(main).toContain("window.addEventListener('error'");
    expect(main).toContain("window.addEventListener('unhandledrejection'");
    expect(main).toContain('failStartup();');
  });
});
