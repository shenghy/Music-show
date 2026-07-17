export type FireworkLaunch = {
  tangentSpeed: number;
  bitangentSpeed: number;
  outwardSpeed: number;
  life: number;
  size: number;
};

export type FireworkParticleSample = {
  alive: boolean;
  verticalOffset: number;
  opacity: number;
};

const GRAVITY = 6.8;

export function createFireworkLaunch(seed: number, energy: number): FireworkLaunch {
  const safeSeed = Number.isFinite(seed) ? seed : 0;
  const strength = clampFinite(energy, 0, 1);
  const tangent = seeded(safeSeed, 11.7) * 2 - 1;
  const bitangent = seeded(safeSeed, 37.9) * 2 - 1;
  return {
    tangentSpeed: tangent * (2.4 + seeded(safeSeed, 54.3) * 4.2),
    bitangentSpeed: bitangent * (2.4 + seeded(safeSeed, 68.1) * 4.2),
    outwardSpeed: 12 + strength * 7 + seeded(safeSeed, 83.5) * 3,
    life: 0.5 + seeded(safeSeed, 97.3) * 0.52,
    size: 0.1 + strength * 0.12 + seeded(safeSeed, 121.9) * 0.11
  };
}

export function sampleFireworkParticle(
  age: number,
  life: number,
  outwardSpeed: number,
  target?: FireworkParticleSample
): FireworkParticleSample {
  const result = target ?? { alive: false, verticalOffset: 0, opacity: 0 };
  const safeAge = Number.isFinite(age) ? Math.max(0, age) : 0;
  const safeLife = Number.isFinite(life) ? Math.max(0, life) : 0;
  const speed = Number.isFinite(outwardSpeed) ? Math.max(0, outwardSpeed) : 0;
  if (safeLife <= 0 || safeAge >= safeLife) {
    result.alive = false;
    result.verticalOffset = 0;
    result.opacity = 0;
    return result;
  }
  const progress = clampFinite(safeAge / safeLife, 0, 1);
  result.alive = true;
  result.verticalOffset = speed * safeAge - 0.5 * GRAVITY * safeAge * safeAge;
  result.opacity = Math.pow(1 - progress, 1.6);
  return result;
}

function seeded(seed: number, salt: number): number {
  const value = Math.sin((seed + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function clampFinite(value: number, min: number, max: number): number {
  const finite = Number.isFinite(value) ? value : min;
  return Math.min(max, Math.max(min, finite));
}
