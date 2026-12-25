export interface Load {
  mass: number;
  distance: number;
}

export const RIGHT = { mass: 3, distance: 2 } as const;

function slot(value: number): number {
  return Number.isFinite(value) ? Math.max(1, Math.min(5, Math.round(value))) : 1;
}

export function normalizeLoad(value: Load): Load {
  return { mass: slot(value.mass), distance: slot(value.distance) };
}

export function balance({ mass, distance }: Load) {
  const left = mass * distance;
  const right = RIGHT.mass * RIGHT.distance;
  const difference = right - left;
  return {
    left, right, difference,
    // Positive SVG rotation lowers the right side. Only the moments decide balance.
    tilt: Math.max(-14, Math.min(14, difference * 2.5)),
    success: difference === 0 && distance !== RIGHT.distance,
  };
}
