import type { AudioFeatures, SongInsight, VisualTheme } from '../types';

export interface VisualScene {
  id: string;
  theme: VisualTheme;
  init(): void;
  update(audioFeatures: AudioFeatures, elapsedTime: number, insight: SongInsight): void;
  dispose(): void;
}
