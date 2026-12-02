import type { Wall } from '../../core/types';

/** normalSign points from the drawn wall face into the wall body. */
export function getWallInteriorSign(wall: Pick<Wall, 'normalSign'>): 1 | -1 {
  return wall.normalSign === -1 ? -1 : 1;
}

/** Signed local-Z offset from a straight wall's center toward its exterior. */
export function getStraightWallExteriorOffset(
  wall: Pick<Wall, 'normalSign'>,
  distanceFromWallCenter: number,
): number {
  return -getWallInteriorSign(wall) * Math.max(0, distanceFromWallCenter);
}
