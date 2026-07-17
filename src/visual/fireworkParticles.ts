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
    tangentSpeed: tangent * (0.55 + seeded(safeSeed, 54.3) * 1.15),
    bitangentSpeed: bitangent * (0.55 + seeded(safeSeed, 68.1) * 1.15),
    outwardSpeed: 3.6 + strength * 2.8 + seeded(safeSeed, 83.5) * 1.1,
    life: 0.5 + seeded(safeSeed, 97.3) * 0.52,
    size: 0.1 + strength * 0.12 + seeded(safeSeed, 121.9) * 0.11
  };
}

export function sampleFireworkParticle(
  age: number,
  life: number,
  outwardSpeed: number
): FireworkParticleSample {
  const safeAge = Number.isFinite(age) ? Math.max(0, age) : 0;
  const safeLife = Number.isFinite(life) ? Math.max(0, life) : 0;
  const speed = Number.isFinite(outwardSpeed) ? Math.max(0, outwardSpeed) : 0;
  if (safeLife <= 0 || safeAge >= safeLife) {
    return { alive: false, verticalOffset: 0, opacity: 0 };
  }
  const progress = clampFinite(safeAge / safeLife, 0, 1);
  return {
    alive: true,
    verticalOffset: speed * safeAge - 0.5 * GRAVITY * safeAge * safeAge,
    opacity: Math.pow(1 - progress, 1.6)
  };
}

function seeded(seed: number, salt: number): number {
  const value = Math.sin((seed + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function clampFinite(value: number, min: number, max: number): number {
  const finite = Number.isFinite(value) ? value : min;
  return Math.min(max, Math.max(min, finite));
}
