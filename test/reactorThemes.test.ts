import { describe, expect, it } from 'vitest';
import { REACTOR_THEMES, mixThemeGradient, resolveReactorTheme } from '../src/visual/reactorThemes';

describe('reactor theme configuration', () => {
  it('provides three distinct authored palettes', () => {
    expect(Object.keys(REACTOR_THEMES)).toEqual(['violet', 'abyss', 'magma']);
    expect(new Set(Object.values(REACTOR_THEMES).map((theme) => theme.core)).size).toBe(3);
    expect(REACTOR_THEMES.violet.bloom).toBeGreaterThan(0);
  });

  it('keeps every theme inside one deep-blue sky and fog environment', () => {
    expect(new Set(Object.values(REACTOR_THEMES).map((theme) => theme.background)))
      .toEqual(new Set([0x020b24]));
    expect(new Set(Object.values(REACTOR_THEMES).map((theme) => theme.fog)))
      .toEqual(new Set([0x061a38]));
    expect(new Set(Object.values(REACTOR_THEMES).map((theme) => theme.gradient.join(','))).size)
      .toBe(3);
  });

  it('uses bright bloom baselines for the illuminated terrain treatment', () => {
    expect(REACTOR_THEMES.violet.bloom).toBeGreaterThanOrEqual(1.1);
    expect(REACTOR_THEMES.abyss.bloom).toBeGreaterThanOrEqual(0.94);
    expect(REACTOR_THEMES.magma.bloom).toBeGreaterThanOrEqual(1.23);
  });

  it('provides four authored gradient stops for every planetary theme', () => {
    expect(REACTOR_THEMES.violet.gradient).toEqual([0x08051f, 0x6d28d9, 0x67e8f9, 0xf8fbff]);
    expect(REACTOR_THEMES.abyss.gradient).toEqual([0x020b24, 0x1455d9, 0x06b6d4, 0xf2fdff]);
    expect(REACTOR_THEMES.magma.gradient).toEqual([0x26030d, 0xdc2626, 0xf59e0b, 0xfff3cf]);
    expect(new Set(Object.values(REACTOR_THEMES).map((theme) => theme.gradient.join(','))).size).toBe(3);
  });

  it('provides distinct atmosphere and aurora colors for every theme', () => {
    expect(REACTOR_THEMES.violet.atmosphere).toBe(0x322060);
    expect(REACTOR_THEMES.violet.aurora).toBe(0x72f1e8);
    expect(REACTOR_THEMES.abyss.atmosphere).toBe(0x063968);
    expect(REACTOR_THEMES.abyss.aurora).toBe(0x22d3ee);
    expect(REACTOR_THEMES.magma.atmosphere).toBe(0x54100e);
    expect(REACTOR_THEMES.magma.aurora).toBe(0xffb14e);
  });

  it('returns exact gradient endpoints', () => {
    expect(mixThemeGradient('violet', 0)).toBe(REACTOR_THEMES.violet.gradient[0]);
    expect(mixThemeGradient('violet', 1)).toBe(REACTOR_THEMES.violet.gradient[3]);
  });

  it('continuously interpolates RGB channels between adjacent stops', () => {
    expect(mixThemeGradient('violet', 1 / 6)).toBe(0x3b177c);
    expect(mixThemeGradient('violet', 1 / 2)).toBe(0x6a88e9);
    expect(mixThemeGradient('violet', 1 / 6)).not.toBe(REACTOR_THEMES.violet.gradient[0]);
    expect(mixThemeGradient('violet', 1 / 6)).not.toBe(REACTOR_THEMES.violet.gradient[1]);
  });

  it('lands exactly on interior stops and remains continuous around them', () => {
    const epsilon = 1e-7;

    expect(mixThemeGradient('violet', 1 / 3)).toBe(REACTOR_THEMES.violet.gradient[1]);
    expect(mixThemeGradient('violet', 2 / 3)).toBe(REACTOR_THEMES.violet.gradient[2]);
    expect(mixThemeGradient('violet', 1 / 3 - epsilon)).toBe(REACTOR_THEMES.violet.gradient[1]);
    expect(mixThemeGradient('violet', 1 / 3 + epsilon)).toBe(REACTOR_THEMES.violet.gradient[1]);
    expect(mixThemeGradient('violet', 2 / 3 - epsilon)).toBe(REACTOR_THEMES.violet.gradient[2]);
    expect(mixThemeGradient('violet', 2 / 3 + epsilon)).toBe(REACTOR_THEMES.violet.gradient[2]);
  });

  it('clamps finite and infinite amounts and treats NaN as the first stop', () => {
    expect(mixThemeGradient('abyss', -1)).toBe(REACTOR_THEMES.abyss.gradient[0]);
    expect(mixThemeGradient('abyss', 2)).toBe(REACTOR_THEMES.abyss.gradient[3]);
    expect(mixThemeGradient('abyss', Number.NEGATIVE_INFINITY)).toBe(REACTOR_THEMES.abyss.gradient[0]);
    expect(mixThemeGradient('abyss', Number.POSITIVE_INFINITY)).toBe(REACTOR_THEMES.abyss.gradient[3]);
    expect(mixThemeGradient('abyss', Number.NaN)).toBe(REACTOR_THEMES.abyss.gradient[0]);
  });

  it('maps semantic scenes when automatic color direction is selected', () => {
    expect(resolveReactorTheme('auto', 'sea')).toBe('abyss');
    expect(resolveReactorTheme('auto', 'city')).toBe('violet');
    expect(resolveReactorTheme('auto', 'landscape')).toBe('magma');
    expect(resolveReactorTheme('magma', 'sea')).toBe('magma');
  });
});
