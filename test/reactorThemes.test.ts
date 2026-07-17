import { describe, expect, it } from 'vitest';
import { REACTOR_THEMES, resolveReactorTheme } from '../src/visual/reactorThemes';

describe('reactor theme configuration', () => {
  it('provides three distinct authored palettes', () => {
    expect(Object.keys(REACTOR_THEMES)).toEqual(['violet', 'abyss', 'magma']);
    expect(new Set(Object.values(REACTOR_THEMES).map((theme) => theme.core)).size).toBe(3);
    expect(REACTOR_THEMES.violet.bloom).toBeGreaterThan(0);
  });

  it('maps semantic scenes when automatic color direction is selected', () => {
    expect(resolveReactorTheme('auto', 'sea')).toBe('abyss');
    expect(resolveReactorTheme('auto', 'city')).toBe('violet');
    expect(resolveReactorTheme('auto', 'landscape')).toBe('magma');
    expect(resolveReactorTheme('magma', 'sea')).toBe('magma');
  });
});
