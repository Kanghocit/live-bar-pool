import { Vector3 } from '@babylonjs/core';

/**
 * Sun loungers on the near deck. The scene builds them here and viewers who chat "nằm nghỉ"
 * lie on them, so both read the same spots. `top` is the world height of the cushion.
 */
export const SUNBEDS: { x: number; z: number; top: number }[] = [
  { x: -3.55, z: 9.6, top: 0.43 },
  { x: -1.15, z: 9.6, top: 0.43 },
  { x: 1.15, z: 9.6, top: 0.43 },
  { x: 3.55, z: 9.6, top: 0.43 },
];

export function sunbedSpot(i: number): Vector3 {
  const bed = SUNBEDS[i];
  // Middle of the cushion, a little toward the feet so the body sits on the pad, not the backrest.
  return new Vector3(bed.x, bed.top, bed.z + 0.55);
}
