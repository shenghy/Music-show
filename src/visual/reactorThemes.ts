import type { ReactorTheme, ReactorThemeSelection, VisualTheme } from '../types';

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

export const REACTOR_THEMES: Record<ReactorTheme, ReactorThemeConfig> = {
  violet: {
    background: 0x030108,
    fog: 0x0b061c,
    base: 0x271052,
    core: 0xb84cff,
    spark: 0xeee1ff,
    light: 0x8e3dff,
    bloom: 0.92,
    gradient: [0x08051f, 0x6d28d9, 0x67e8f9, 0xf8fbff],
    atmosphere: 0x322060,
    aurora: 0x72f1e8
  },
  abyss: {
    background: 0x01080e,
    fog: 0x041728,
    base: 0x06314b,
    core: 0x00b8ff,
    spark: 0xcdf8ff,
    light: 0x147dff,
    bloom: 0.76,
    gradient: [0x020b24, 0x1455d9, 0x06b6d4, 0xf2fdff],
    atmosphere: 0x063968,
    aurora: 0x22d3ee
  },
  magma: {
    background: 0x0b0201,
    fog: 0x250503,
    base: 0x4a0b05,
    core: 0xff3b12,
    spark: 0xffe2a6,
    light: 0xff2400,
    bloom: 1.05,
    gradient: [0x26030d, 0xdc2626, 0xf59e0b, 0xfff3cf],
    atmosphere: 0x54100e,
    aurora: 0xffb14e
  }
};

export function mixThemeGradient(theme: ReactorTheme, amount: number): number {
  const gradient = REACTOR_THEMES[theme].gradient;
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
