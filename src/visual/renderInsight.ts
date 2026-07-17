import type { SongInsight, VisualTheme } from '../types';

export function createRenderInsight(insight: SongInsight, visualTheme: VisualTheme): SongInsight {
  if (insight.theme === visualTheme) {
    return insight;
  }

  return {
    ...insight,
    theme: visualTheme
  };
}
