export type GridMotionSeed = {
  weight: number;
  phase: number;
  bandMix: number;
};

export function createGridMotionSeed(index: number): GridMotionSeed {
  const safeIndex = Number.isFinite(index) ? Math.max(0, Math.floor(index)) : 0;
  return {
    weight: seeded(safeIndex, 17.31),
    phase: seeded(safeIndex, 43.77),
    bandMix: seeded(safeIndex, 91.13)
  };
}

export function sampleBassDrumhead(u: number, v: number, bass: number): number {
  const x = Number.isFinite(u) ? u : 1;
  const y = Number.isFinite(v) ? v : 1;
  const energy = clampFinite(bass, 0, 1);
  if (energy <= 0) {
    return 0;
  }
  const distance = Math.hypot(x, y);
  const radial = 1 - smoothstep(0.15, 1.25, distance);
  return clampFinite(energy * (0.28 + radial * 0.72), 0, 1);
}

export function sampleLocalGridPulse(
  seed: GridMotionSeed,
  mid: number,
  treble: number,
  elapsed: number
): number {
  const midEnergy = clampFinite(mid, 0, 1);
  const trebleEnergy = clampFinite(treble, 0, 1);
  const time = Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0;
  const weight = clampFinite(seed?.weight, 0, 1);
  const phase = clampFinite(seed?.phase, 0, 1);
  const bandMix = clampFinite(seed?.bandMix, 0, 1);
  const energy = midEnergy * (1 - bandMix * 0.58) + trebleEnergy * (0.42 + bandMix * 0.58);
  if (energy <= 0) {
    return 0;
  }

  const speed = 4.2 + bandMix * 5.6;
  const pulse = Math.pow(0.5 + 0.5 * Math.sin(time * speed + phase * Math.PI * 2), 3.2);
  const rotatingGroup = 0.35 + 0.65 * Math.pow(
    0.5 + 0.5 * Math.sin(time * 0.46 + phase * 11.7),
    2
  );
  const sparseWeight = 0.004 + smoothstep(0.84, 0.99, weight) * 0.996;
  return clampFinite(energy * sparseWeight * pulse * rotatingGroup, 0, 1);
}

export function writeLocalPulseNeighborhood(
  source: ArrayLike<number>,
  gridSize: number,
  elapsed: number,
  target: Float32Array
): Float32Array {
  target.fill(0);
  if (!Number.isInteger(gridSize) || gridSize <= 0) {
    return target;
  }
  const time = Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0;
  const count = Math.min(source.length, target.length, gridSize * gridSize);
  for (let index = 0; index < count; index += 1) {
    const pulse = clampFinite(source[index], 0, 1);
    if (pulse <= 0.01) {
      continue;
    }
    const row = Math.floor(index / gridSize);
    const column = index % gridSize;
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const nextRow = row + dy;
        const nextColumn = column + dx;
        if (nextRow < 0 || nextRow >= gridSize || nextColumn < 0 || nextColumn >= gridSize) {
          continue;
        }
        const ring = Math.max(Math.abs(dx), Math.abs(dy));
        const weight = ring === 0 ? 1 : ring === 1 ? 0.35 : 0.12;
        const delay = ring === 0 ? 1 : 0.9 + 0.1 * Math.sin(time * 5 - ring * 0.65);
        const targetIndex = nextRow * gridSize + nextColumn;
        target[targetIndex] = Math.max(target[targetIndex], pulse * weight * delay);
      }
    }
  }
  return target;
}

function seeded(index: number, salt: number): number {
  const value = Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function smoothstep(min: number, max: number, value: number): number {
  const amount = clampFinite((value - min) / (max - min), 0, 1);
  return amount * amount * (3 - 2 * amount);
}

function clampFinite(value: number, min: number, max: number): number {
  const finite = Number.isFinite(value) ? value : min;
  return Math.min(max, Math.max(min, finite));
}
