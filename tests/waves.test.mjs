import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SINGLE_AMPLITUDE,
  TARGET_HEIGHT,
  combinedWave,
  heightDifference,
  isSolved,
  markerHeight,
  normalizePhase,
  singleWave,
} from '../src/waves.ts';

const close = (actual, expected, epsilon = 1e-9) => {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `expected ${actual} to be within ${epsilon} of ${expected}`,
  );
};

test('normalizePhase keeps integer degrees in 0..359 and defaults invalid input to 0', () => {
  assert.equal(normalizePhase(0), 0);
  assert.equal(normalizePhase(180), 180);
  assert.equal(normalizePhase(359.6), 0);
  assert.equal(normalizePhase(360), 0);
  assert.equal(normalizePhase(725), 5);
  assert.equal(normalizePhase(-90), 270);
  assert.equal(normalizePhase(Number.NaN), 0);
  assert.equal(normalizePhase(Number.POSITIVE_INFINITY), 0);
});

test('identical waves with zero phase difference peak at twice a single wave', () => {
  const x = Math.PI / 2;
  close(singleWave(x), SINGLE_AMPLITUDE);
  close(combinedWave(0, x), 2 * SINGLE_AMPLITUDE);
  close(combinedWave(0, x), 1);
  close(markerHeight(0), 1);
  close(markerHeight(0), 2 * singleWave(x));
});

test('opposite-phase waves cancel everywhere at 180 degrees', () => {
  for (let i = 0; i <= 32; i += 1) {
    const x = (i / 32) * Math.PI * 2;
    close(combinedWave(180, x), 0, 1e-12);
  }
  close(markerHeight(180), 0, 1e-12);
  close(heightDifference(180), -TARGET_HEIGHT, 1e-12);
  assert.equal(isSolved(180), true);
});

test('180 degrees is the only integer phase that solves the target', () => {
  assert.equal(isSolved(0), false);
  assert.equal(isSolved(90), false);
  assert.equal(isSolved(179), false);
  assert.equal(isSolved(180), true);
  assert.equal(isSolved(181), false);
  assert.equal(isSolved(270), false);
  const solutions = [];
  for (let phase = 0; phase <= 360; phase += 1) {
    if (isSolved(phase)) solutions.push(phase);
  }
  assert.deepEqual(solutions, [180]);
});

test('marker height is the same normalized value used by the wave graph', () => {
  for (const phase of [0, 30, 90, 135, 180, 225, 315]) {
    close(markerHeight(phase), combinedWave(phase, Math.PI / 2), 1e-12);
    close(heightDifference(phase), markerHeight(phase) - TARGET_HEIGHT, 1e-12);
  }
});
