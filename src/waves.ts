export const PHASE_MIN = 0;
export const PHASE_MAX = 360;
export const TARGET_HEIGHT = 0;
export const SOLVE_TOLERANCE = 1e-6;

/** Single wave amplitude after normalization (two in-phase waves peak at 1). */
export const SINGLE_AMPLITUDE = 0.5;

/** Horizontal position of the height marker in the wave cross-section. */
export const MARKER_X = Math.PI / 2;

/** Round to an integer degree and wrap into 0..359. Invalid input becomes 0. */
export function normalizePhase(phase: number): number {
  if (!Number.isFinite(phase)) return PHASE_MIN;
  const rounded = Math.round(phase);
  return ((rounded % 360) + 360) % 360;
}

export function phaseRadians(phase: number): number {
  return (normalizePhase(phase) * Math.PI) / 180;
}

/** One wave, normalized to half of the maximum combined peak. */
export function singleWave(x: number): number {
  return SINGLE_AMPLITUDE * Math.sin(x);
}

/** Sum of two identical waves separated by `phase` degrees, normalized to [-1, 1]. */
export function combinedWave(phase: number, x: number): number {
  const radians = phaseRadians(phase);
  return singleWave(x) + singleWave(x + radians);
}

/** Water height at the marker, using the same normalization as the graph. */
export function markerHeight(phase: number): number {
  return combinedWave(phase, MARKER_X);
}

/** Marker height relative to the target line. */
export function heightDifference(phase: number): number {
  return markerHeight(phase) - TARGET_HEIGHT;
}

/** True only when the marker sits on the target line. 180° always solves. */
export function isSolved(phase: number): boolean {
  return Math.abs(heightDifference(phase)) <= SOLVE_TOLERANCE;
}
