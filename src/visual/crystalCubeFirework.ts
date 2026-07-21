export const CRYSTAL_CUBE_FIREWORK = Object.freeze({
  capacity: 720,
  screenTargetRange: [0.85, 1.05] as const,
  fadeStart: 0.85,
  minimumTravelDistance: 42,
  maximumTravelDistance: 88,
  gravity: 6.8,
  lifetimeRange: [1.45, 1.9] as const
});

export type CubeVisibility = {
  opacity: number;
  scale: number;
};

export type CubeRotation = {
  axisX: number;
  axisY: number;
  axisZ: number;
  angularSpeed: number;
};

export function sampleCubeScreenTarget(seed: number): number {
  const unit = seeded(finiteOr(seed, 0), 17.31);
  return mix(
    CRYSTAL_CUBE_FIREWORK.screenTargetRange[0],
    CRYSTAL_CUBE_FIREWORK.screenTargetRange[1],
    unit
  );
}

export function sampleCubeLifetime(seed: number, energy: number): number {
  const strength = clamp01(finiteOr(energy, 0));
  const variation = seeded(finiteOr(seed, 0), 29.73);
  const authored = mix(
    CRYSTAL_CUBE_FIREWORK.lifetimeRange[0],
    CRYSTAL_CUBE_FIREWORK.lifetimeRange[1],
    variation * 0.72 + strength * 0.28
  );
  return clamp(
    authored,
    CRYSTAL_CUBE_FIREWORK.lifetimeRange[0],
    CRYSTAL_CUBE_FIREWORK.lifetimeRange[1]
  );
}

export function solveCubeUpwardSpeed(
  distance: number,
  life: number,
  gravity: number
): number {
  const safeDistance = clamp(
    finiteOr(distance, CRYSTAL_CUBE_FIREWORK.minimumTravelDistance),
    0,
    CRYSTAL_CUBE_FIREWORK.maximumTravelDistance * 1.25
  );
  const safeLife = clamp(
    finiteOr(life, CRYSTAL_CUBE_FIREWORK.lifetimeRange[0]),
    0.05,
    CRYSTAL_CUBE_FIREWORK.lifetimeRange[1]
  );
  const safeGravity = clamp(finiteOr(gravity, CRYSTAL_CUBE_FIREWORK.gravity), 0, 30);
  return (safeDistance + 0.5 * safeGravity * safeLife * safeLife) / safeLife;
}

export function sampleCubeVisibility(
  progress: number,
  target?: CubeVisibility
): CubeVisibility {
  const result = target ?? { opacity: 1, scale: 1 };
  const safeProgress = clamp01(finiteOr(progress, 0));
  if (safeProgress <= CRYSTAL_CUBE_FIREWORK.fadeStart) {
    result.opacity = 1;
    result.scale = 1;
    return result;
  }
  const fadeProgress = clamp01(
    (safeProgress - CRYSTAL_CUBE_FIREWORK.fadeStart)
      / (1 - CRYSTAL_CUBE_FIREWORK.fadeStart)
  );
  const fade = 1 - smoothstep01(fadeProgress);
  result.opacity = fade;
  result.scale = fade;
  return result;
}

export function createCubeRotation(seed: number, target?: CubeRotation): CubeRotation {
  const result = target ?? { axisX: 0, axisY: 0, axisZ: 0, angularSpeed: 0 };
  const safeSeed = finiteOr(seed, 0);
  let axisX = seeded(safeSeed, 43.19) * 2 - 1;
  let axisY = seeded(safeSeed, 57.83) * 2 - 1;
  let axisZ = seeded(safeSeed, 71.47) * 2 - 1;
  const length = Math.hypot(axisX, axisY, axisZ) || 1;
  axisX /= length;
  axisY /= length;
  axisZ /= length;
  result.axisX = axisX;
  result.axisY = axisY;
  result.axisZ = axisZ;
  const direction = seeded(safeSeed, 89.11) < 0.5 ? -1 : 1;
  result.angularSpeed = direction * mix(1.8, 5.6, seeded(safeSeed, 97.37));
  return result;
}

function seeded(seed: number, salt: number): number {
  const value = Math.sin((seed + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function smoothstep01(value: number): number {
  const clamped = clamp01(value);
  return clamped * clamped * (3 - 2 * clamped);
}

function mix(start: number, end: number, amount: number): number {
  return start + (end - start) * clamp01(amount);
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
