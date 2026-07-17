import type { ReactorTheme, ReactorThemeSelection, VisualTheme } from '../types';

export type ReactorThemeConfig = {
  background: number;
  fog: number;
  base: number;
  core: number;
  spark: number;
  light: number;
  bloom: number;
};

export const REACTOR_THEMES: Record<ReactorTheme, ReactorThemeConfig> = {
  violet: {
    background: 0x030108,
    fog: 0x0b061c,
    base: 0x271052,
    core: 0xb84cff,
    spark: 0xeee1ff,
    light: 0x8e3dff,
    bloom: 0.92
  },
  abyss: {
    background: 0x01080e,
    fog: 0x041728,
    base: 0x06314b,
    core: 0x00b8ff,
    spark: 0xcdf8ff,
    light: 0x147dff,
    bloom: 0.76
  },
  magma: {
    background: 0x0b0201,
    fog: 0x250503,
    base: 0x4a0b05,
    core: 0xff3b12,
    spark: 0xffe2a6,
    light: 0xff2400,
    bloom: 1.05
  }
};

export function resolveReactorTheme(selection: ReactorThemeSelection, semanticTheme: VisualTheme): ReactorTheme {
  if (selection !== 'auto') {
    return selection;
  }

  if (semanticTheme === 'sea') {
    return 'abyss';
  }
  if (semanticTheme === 'landscape') {
    return 'magma';
  }
  return 'violet';
}
