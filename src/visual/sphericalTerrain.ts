export type Vec3Tuple = readonly [number, number, number];

export type SphereFrame = {
  readonly position: Vec3Tuple;
  readonly normal: Vec3Tuple;
  readonly tangent: Vec3Tuple;
  readonly bitangent: Vec3Tuple;
  readonly u: number;
  readonly v: number;
};

export function createSphereFrames(gridSize: number, radius: number): SphereFrame[] {
  if (!Number.isFinite(gridSize) || !Number.isInteger(gridSize) || gridSize <= 0) {
    throw new RangeError('gridSize must be a positive finite integer');
  }
  if (!Number.isFinite(radius) || radius <= 0) {
    throw new RangeError('radius must be a positive finite number');
  }

  const frames: SphereFrame[] = [];

  for (let latitudeIndex = 0; latitudeIndex < gridSize; latitudeIndex += 1) {
    const v = (latitudeIndex + 0.5) / gridSize;
    const polarAngle = v * Math.PI;
    const sinPolar = Math.sin(polarAngle);
    const cosPolar = Math.cos(polarAngle);
    const longitudeOffset = latitudeIndex % 2 === 0 ? 0 : 0.5;

    for (let longitudeIndex = 0; longitudeIndex < gridSize; longitudeIndex += 1) {
      const u = (longitudeIndex + longitudeOffset) / gridSize;
      const azimuth = u * Math.PI * 2;
      const sinAzimuth = Math.sin(azimuth);
      const cosAzimuth = Math.cos(azimuth);
      const normal: Vec3Tuple = [
        sinPolar * cosAzimuth,
        cosPolar,
        sinPolar * sinAzimuth
      ];
      const tangent: Vec3Tuple = [-sinAzimuth, 0, cosAzimuth];
      const bitangent: Vec3Tuple = [
        cosPolar * cosAzimuth,
        -sinPolar,
        cosPolar * sinAzimuth
      ];

      frames.push({
        position: [normal[0] * radius, normal[1] * radius, normal[2] * radius],
        normal,
        tangent,
        bitangent,
        u,
        v
      });
    }
  }

  return frames;
}
