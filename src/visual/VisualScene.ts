import type { AudioFeatures, VisualTheme } from '../types';

export interface VisualScene {
  id: string;
  theme: VisualTheme;
  init(): void;
  update(audioFeatures: AudioFeatures, elapsedTime: number): void;
  dispose(): void;
}
