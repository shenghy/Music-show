export const STAGE_RIBBON_COUNT = 7;
export const STAGE_RIBBON_SEGMENTS = 24;

export const STAGE_RIBBON_COLORS = [
  0x8de8ff,
  0x54cfff,
  0x6388ff,
  0x9d6bff,
  0x53e5dc,
  0x6aa8ff,
  0xc27aff
] as const;

export type StageRibbonSeed = {
  phase: number;
  bend: number;
  width: number;
  color: number;
};

export type StageRibbonResponse = {
  width: number;
  speed: number;
  bend: number;
  shimmer: number;
  opacity: number;
};

export function createStageRibbonSeed(index: number): StageRibbonSeed {
  const safe = Number.isFinite(index) ? Math.floor(index) : 0;
  return {
    phase: hash(safe, 11.7) * Math.PI * 2,
    bend: 0.72 + hash(safe, 23.1) * 0.56,
    width: 0.78 + hash(safe, 41.9) * 0.44,
    color: STAGE_RIBBON_COLORS[positiveModulo(safe, STAGE_RIBBON_COLORS.length)]
  };
}

export function sampleStageRibbonResponse(
  bass: number,
  mid: number,
  treble: number,
  beat: number,
  target: StageRibbonResponse = { width: 0, speed: 0, bend: 0, shimmer: 0, opacity: 0 }
): StageRibbonResponse {
  const safeBass = clamp(bass);
  const safeMid = clamp(mid);
  const safeTreble = clamp(treble);
  const safeBeat = clamp(beat);
  target.width = 0.72 + safeBass * 0.56;
  target.speed = 0.08 + safeMid * 0.52 + safeBeat * 0.12;
  target.bend = 0.08 + safeMid * 0.18 + safeBass * 0.08 + safeBeat * 0.08;
  target.shimmer = 0.08 + safeTreble * 0.32 + safeBeat * 0.08;
  target.opacity = 0.12 + safeBass * 0.1 + safeMid * 0.1 + safeTreble * 0.06 + safeBeat * 0.04;
  return target;
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
}

function positiveModulo(value: number, divisor: number): number {
  return ((value % divisor) + divisor) % divisor;
}

function hash(value: number, salt: number): number {
  const raw = Math.sin((value + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return raw - Math.floor(raw);
}
