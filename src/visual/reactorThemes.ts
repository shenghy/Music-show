import type { GridTheme, ReactorTheme, ReactorThemeSelection, VisualTheme } from '../types';

export type ReactorThemeConfig = {
  background: number;
  fog: number;
  base: number;
  core: number;
  spark: number;
  light: number;
  bloom: number;
  readonly gradient: readonly [number, number, number, number];
  readonly atmosphere: number;
  readonly aurora: number;
};

export type GridThemeConfig = Pick<ReactorThemeConfig, 'base' | 'core' | 'gradient'>;

export const REACTOR_THEMES: Record<ReactorTheme, ReactorThemeConfig> = {
  violet: {
    background: 0x041a3d,
    fog: 0x08264f,
    base: 0x271052,
    core: 0xb84cff,
    spark: 0xeee1ff,
    light: 0x8e3dff,
    bloom: 1.1,
    gradient: [0x08051f, 0x6d28d9, 0x67e8f9, 0xf8fbff],
    atmosphere: 0x322060,
    aurora: 0x72f1e8
  },
  abyss: {
    background: 0x041a3d,
    fog: 0x08264f,
    base: 0x06314b,
    core: 0x00b8ff,
    spark: 0xcdf8ff,
    light: 0x147dff,
    bloom: 0.94,
    gradient: [0x020b24, 0x1455d9, 0x06b6d4, 0xf2fdff],
    atmosphere: 0x063968,
    aurora: 0x22d3ee
  },
  magma: {
    background: 0x041a3d,
    fog: 0x08264f,
    base: 0x4a0b05,
    core: 0xff3b12,
    spark: 0xffe2a6,
    light: 0xff2400,
    bloom: 1.23,
    gradient: [0x26030d, 0xdc2626, 0xf59e0b, 0xfff3cf],
    atmosphere: 0x54100e,
    aurora: 0xffb14e
  }
};

export const GRID_THEMES: Record<GridTheme, GridThemeConfig> = {
  violet: REACTOR_THEMES.violet,
  abyss: REACTOR_THEMES.abyss,
  magma: REACTOR_THEMES.magma,
  black: {
    base: 0x080a0d,
    core: 0x8b96a5,
    gradient: [0x020304, 0x11161d, 0x36404b, 0xaab6c4]
  },
  techGreen: {
    base: 0x031c13,
    core: 0x39ff88,
    gradient: [0x011008, 0x064e32, 0x18c96e, 0xa7ffd0]
  }
};

export function mixThemeGradient(theme: GridTheme, amount: number): number {
  const gradient = GRID_THEMES[theme].gradient;
  const clampedAmount = Number.isNaN(amount) ? 0 : Math.min(1, Math.max(0, amount));
  const scaledAmount = clampedAmount * (gradient.length - 1);
  const stopIndex = Math.min(Math.floor(scaledAmount), gradient.length - 2);
  const localAmount = scaledAmount - stopIndex;
  const start = gradient[stopIndex];
  const end = gradient[stopIndex + 1];

  return (mixColorChannel(start, end, localAmount, 16) << 16)
    | (mixColorChannel(start, end, localAmount, 8) << 8)
    | mixColorChannel(start, end, localAmount, 0);
}

function mixColorChannel(start: number, end: number, amount: number, shift: number): number {
  const startChannel = (start >> shift) & 0xff;
  const endChannel = (end >> shift) & 0xff;
  return Math.round(startChannel + (endChannel - startChannel) * amount);
}

export function resolveReactorTheme(selection: ReactorThemeSelection, semanticTheme: VisualTheme): ReactorTheme {
  if (selection === 'violet' || selection === 'abyss' || selection === 'magma') {
    return selection;
  }

  return resolveSemanticTheme(semanticTheme);
}

export function resolveGridTheme(selection: ReactorThemeSelection, semanticTheme: VisualTheme): GridTheme {
  return selection === 'auto' ? resolveSemanticTheme(semanticTheme) : selection;
}

function resolveSemanticTheme(semanticTheme: VisualTheme): ReactorTheme {
  if (semanticTheme === 'sea') {
    return 'abyss';
  }
  if (semanticTheme === 'landscape') {
    return 'magma';
  }
  return 'violet';
}
