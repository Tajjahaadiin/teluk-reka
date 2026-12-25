export const ANGLE_STEP = 15;
export const TARGET = 1;
export const RECEIVER_RADIUS = 15;
export const INCOMING = 30;

// Angles increase counterclockwise from the right. SVG's y-axis points down.
export function pointAt(degrees: number, distance: number) {
  const radians = degrees * Math.PI / 180;
  return { x: distance * Math.cos(radians), y: -distance * Math.sin(radians) };
}

export const receivers = [120, 60, 0].map((direction, index) => ({
  id: index + 1, direction, ...pointAt(direction, 96),
}));

export function normalizeAngle(angle: number): number {
  if (!Number.isFinite(angle)) return 0;
  return Math.max(0, Math.min(165, Math.round(angle / ANGLE_STEP) * ANGLE_STEP));
}

export function reflect(angle: number) {
  // Reflect across the mirror line, not its normal.
  const direction = (2 * angle - INCOMING + 360) % 360;
  const ray = pointAt(direction, 1);
  const hit = receivers.find(({ x, y }) => {
    const forward = ray.x * x + ray.y * y;
    const separation = Math.abs(ray.x * y - ray.y * x);
    return forward > 0 && separation <= RECEIVER_RADIUS;
  });
  return { direction, hit, success: hit?.id === TARGET };
}
