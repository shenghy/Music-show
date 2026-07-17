import type { AudioFeatures, VisualTheme } from '../types';

type ThemePalette = {
  base: number;
  accent: number;
  highlight: number;
  fog: number;
};

export type ParticleColorFrame = {
  layer: 'water' | 'foam' | 'solid';
  z: number;
  energy: number;
  tone: number;
  crest: number;
};

export type ParticleRgb = {
  r: number;
  g: number;
  b: number;
};

export const THEME_PALETTES: Record<VisualTheme, ThemePalette> = {
  sea: { base: 0x12394a, accent: 0x7ed6e2, highlight: 0xf4ffff, fog: 0x071a21 },
  love_duet: { base: 0xff5d8f, accent: 0x7cc7ff, highlight: 0xffd166, fog: 0x130815 },
  landscape: { base: 0x53c46a, accent: 0xa7f070, highlight: 0xffe1a8, fog: 0x06100b },
  city: { base: 0xffc04d, accent: 0x40e7ff, highlight: 0xff5d73, fog: 0x050812 },
  abstract: { base: 0xb8ff58, accent: 0x67e8f9, highlight: 0xf8fafc, fog: 0x06090c }
};

const SEA_DEEP = hexToRgb(0x12394a);
const SEA_MID = hexToRgb(0x2f7b8b);
const SEA_SHALLOW = hexToRgb(0x84d2dc);
const SEA_FOAM = hexToRgb(0xf4ffff);

export function createParticleColor(
  theme: VisualTheme,
  frame: ParticleColorFrame,
  features: AudioFeatures,
  idle: boolean
): ParticleRgb {
  if (theme === 'sea') {
    const deepWater = mixRgb(SEA_DEEP, SEA_MID, clamp(frame.tone * 1.32, 0, 1));
    const shallowWater = mixRgb(deepWater, SEA_SHALLOW, clamp((frame.tone - 0.35) * 1.62, 0, 1));
    if (frame.layer === 'water') {
      const waterMusic = idle ? 0 : clamp(features.bassEnergy * 0.1 + features.midEnergy * 0.04 + features.beatPulse * 0.08, 0, 0.14);
      const liftedWater = mixRgb(shallowWater, SEA_SHALLOW, waterMusic * 0.35);
      return scaleRgb(liftedWater, 0.86 + frame.tone * 0.48 + frame.crest * 0.16 + waterMusic);
    }

    const foamMusic = idle ? 0 : clamp(features.trebleEnergy * 0.5 + features.beatPulse * 0.32 + features.volume * 0.18, 0, 1);
    const foam = mixRgb(shallowWater, SEA_FOAM, clamp(frame.crest * 0.82 + foamMusic * 0.22, 0, 0.98));
    const brightness = 0.72 + frame.tone * 0.22 + frame.crest * 0.2 + foamMusic * 0.28;
    return scaleRgb(foam, brightness);
  }

  const palette = THEME_PALETTES[theme];
  const baseColor = hexToRgb(palette.base);
  const accentColor = hexToRgb(palette.accent);
  const highlightColor = hexToRgb(palette.highlight);
  const color = mixRgb(baseColor, accentColor, Math.min(1, frame.energy * 1.15));
  const highlighted = mixRgb(color, highlightColor, Math.max(0, features.beatPulse - 0.48) * frame.energy);
  const depthLift = clamp((frame.z + 68) / 136, 0, 1);
  const brightness = idle ? 0.62 + depthLift * 0.56 : 0.66 + frame.energy * 0.68 + features.beatPulse * 0.24;
  return scaleRgb(highlighted, brightness);
}

function hexToRgb(hex: number): ParticleRgb {
  return {
    r: ((hex >> 16) & 255) / 255,
    g: ((hex >> 8) & 255) / 255,
    b: (hex & 255) / 255
  };
}

function mixRgb(from: ParticleRgb, to: ParticleRgb, amount: number): ParticleRgb {
  const t = clamp(amount, 0, 1);
  return {
    r: from.r + (to.r - from.r) * t,
    g: from.g + (to.g - from.g) * t,
    b: from.b + (to.b - from.b) * t
  };
}

function scaleRgb(color: ParticleRgb, brightness: number): ParticleRgb {
  const scale = clamp(brightness, 0, 1.24);
  return {
    r: clamp(color.r * scale, 0, 1),
    g: clamp(color.g * scale, 0, 1),
    b: clamp(color.b * scale, 0, 1)
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
