export const NIGHT_SKY_CAPACITY = 900;

export type NightStarSeed = {
  x: number;
  y: number;
  z: number;
  size: number;
  phase: number;
  speed: number;
  tint: number;
};

export function createNightStarSeed(index: number): NightStarSeed {
  const safeIndex = Number.isFinite(index) ? Math.max(0, Math.floor(index)) : 0;
  const tintSeed = hash(safeIndex, 79.31);
  return {
    x: hash(safeIndex, 11.17) * 2 - 1,
    y: 0.08 + hash(safeIndex, 23.83) * 0.92,
    z: hash(safeIndex, 37.41) * 2 - 1,
    size: 0.6 + hash(safeIndex, 48.29) * 1.8,
    phase: hash(safeIndex, 61.07),
    speed: 0.15 + hash(safeIndex, 72.53) * 0.3,
    tint: tintSeed < 0.9 ? 0 : tintSeed < 0.96 ? 1 : 2
  };
}

export function sampleStarTwinkle(seed: NightStarSeed, elapsed: number, treble: number): number {
  const time = Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0;
  const high = clamp(treble);
  const speed = Number.isFinite(seed?.speed) ? Math.max(0, seed.speed) : 0;
  const phase = clamp(seed?.phase);
  const tint = clamp(seed?.tint / 2);
  const wave = 0.5 + 0.5 * Math.sin(time * speed + phase * Math.PI * 2);
  return clamp(0.28 + wave * 0.42 + high * (0.04 + tint * 0.08));
}

function hash(index: number, salt: number): number {
  const value = Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
}
