const FULL_TURN = Math.PI * 2;
const IDLE_SPEED = FULL_TURN / 60;
const SLOW_ACTIVE_SPEED = FULL_TURN / 30;
const FAST_ACTIVE_SPEED = FULL_TURN / 7;
const FAST_INTERVAL = 0.28;
const SLOW_INTERVAL = 1.1;
const ACCELERATION_TIME = 0.42;
const DECELERATION_TIME = 0.75;
const STOP_SPEED = 0.02;

export function samplePlanetTargetAngularSpeed(
  enabled: boolean,
  beatInterval: number,
  volume: number,
  beatPulse: number
): number {
  if (!enabled) return 0;
  const interval = clampFinite(beatInterval, FAST_INTERVAL, SLOW_INTERVAL);
  const level = clampFinite(volume, 0, 1);
  const beat = clampFinite(beatPulse, 0, 1);
  const tempo = 1 - smoothstep(FAST_INTERVAL, SLOW_INTERVAL, interval);
  const tempoPeriod = 30 + (7 - 30) * tempo;
  const tempoSpeed = FULL_TURN / tempoPeriod;
  const activity = smoothstep(0.02, 0.65, level * 0.85 + beat * 0.15);
  return IDLE_SPEED + (tempoSpeed - IDLE_SPEED) * activity;
}

export function dampPlanetAngularSpeed(
  currentSpeed: number,
  targetSpeed: number,
  delta: number
): number {
  const current = clampFinite(currentSpeed, 0, FAST_ACTIVE_SPEED);
  const target = clampFinite(targetSpeed, 0, FAST_ACTIVE_SPEED);
  const frameDelta = clampFinite(delta, 0, 1);
  const responseTime = target > current ? ACCELERATION_TIME : DECELERATION_TIME;
  const amount = 1 - Math.exp(-frameDelta / responseTime);
  const next = clampFinite(current + (target - current) * amount, 0, FAST_ACTIVE_SPEED);
  return target === 0 && next <= STOP_SPEED ? 0 : next;
}

export function advancePlanetRotationAngle(
  currentAngle: number,
  angularSpeed: number,
  delta: number
): number {
  const angle = clampFinite(currentAngle, 0, Number.MAX_SAFE_INTEGER) % FULL_TURN;
  const speed = clampFinite(angularSpeed, 0, FAST_ACTIVE_SPEED);
  const frameDelta = clampFinite(delta, 0, 1);
  return (angle + speed * frameDelta) % FULL_TURN;
}

function smoothstep(min: number, max: number, value: number): number {
  const amount = clampFinite((value - min) / (max - min), 0, 1);
  return amount * amount * (3 - 2 * amount);
}

function clampFinite(value: number, min: number, max: number): number {
  const finite = Number.isFinite(value) ? value : min;
  return Math.min(max, Math.max(min, finite));
}
