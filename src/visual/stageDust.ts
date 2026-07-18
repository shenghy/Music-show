import { mapBeatIntervalToLightSpeed } from './tempoTracker';

export const STAGE_LIGHT_COUNT = 7;
export const STAGE_DUST_CAPACITY = 1200;
export const STAGE_DUST_VISIBILITY = 0.15;
export const STAGE_LIGHT_STRIDE = 11;
export const MOONLIGHT_COUNT = 5;
export const MOONLIGHT_COLORS = [0x8ecbff, 0x61d8ff, 0x718cff, 0x9a7dff, 0x62bfff] as const;

export type StageLightEnergy = {
  volume: number;
  mid: number;
  treble: number;
};

export function sampleMoonlightIntensity(volume: number, mid: number, beat: number): number {
  return Math.min(18, 4.2 + clamp(volume) * 6.2 + clamp(mid) * 3.8 + clamp(beat) * 2.2);
}

const COLORS = [
  [0.29, 0.66, 1],
  [0.33, 0.85, 1],
  [0.41, 0.47, 1],
  [0.54, 0.39, 1]
] as const;

export function createStageDustSeed(index: number, target = new Float32Array(4)): Float32Array {
  const safe = Number.isFinite(index) ? index : 0;
  for (let channel = 0; channel < 4; channel += 1) {
    target[channel] = hash(safe * 4 + channel, 31.73);
  }
  return target;
}

export function writeStageLightRig(
  elapsed: number,
  beatInterval: number,
  energy: StageLightEnergy,
  target = new Float32Array(STAGE_LIGHT_COUNT * STAGE_LIGHT_STRIDE)
): Float32Array {
  const time = Math.max(0, Number.isFinite(elapsed) ? elapsed : 0);
  const speed = mapBeatIntervalToLightSpeed(beatInterval);
  const volume = clamp(energy?.volume);
  const mid = clamp(energy?.mid);
  const treble = clamp(energy?.treble);
  const energyBoost = Math.min(1.45, 0.75 + volume * 0.65 + mid * 0.25 + treble * 0.35);
  for (let index = 0; index < STAGE_LIGHT_COUNT; index += 1) {
    const offset = index * STAGE_LIGHT_STRIDE;
    const phase = index * 0.897 + time * speed * (0.72 + index * 0.055);
    const originX = Math.sin(phase) * (18 + index * 2.7);
    const originY = 23 + Math.cos(phase * 0.71) * 7 + index * 0.8;
    const originZ = -8 + Math.cos(phase * 0.83) * 14;
    const targetX = Math.sin(phase * 1.37 + index) * 16;
    const targetY = 1.2;
    const targetZ = -8 + Math.cos(phase * 1.11) * 10;
    const dx = targetX - originX;
    const dy = targetY - originY;
    const dz = targetZ - originZ;
    const length = Math.max(0.0001, Math.hypot(dx, dy, dz));
    const color = COLORS[index % COLORS.length];

    target[offset] = originX;
    target[offset + 1] = originY;
    target[offset + 2] = originZ;
    target[offset + 3] = dx / length;
    target[offset + 4] = dy / length;
    target[offset + 5] = dz / length;
    target[offset + 6] = color[0];
    target[offset + 7] = color[1];
    target[offset + 8] = color[2];
    target[offset + 9] = 0.91 + hash(index, 13) * 0.05;
    target[offset + 10] = Math.min(
      1.45,
      (0.38 + 0.62 * Math.pow(0.5 + 0.5 * Math.sin(phase * 1.8), 2)) * energyBoost
    );
  }
  return target;
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
}

function hash(value: number, salt: number): number {
  const raw = Math.sin((value + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return raw - Math.floor(raw);
}
