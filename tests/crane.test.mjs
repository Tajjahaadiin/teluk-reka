import test from 'node:test';
import assert from 'node:assert/strict';
import { balance, normalizeLoad } from '../src/torque.ts';

test('load controls use integer slots from 1 to 5, defaulting to 1', () => {
  assert.deepEqual(normalizeLoad({ mass: NaN, distance: Infinity }), { mass: 1, distance: 1 });
  assert.deepEqual(normalizeLoad({ mass: 0, distance: 8 }), { mass: 1, distance: 5 });
  assert.deepEqual(normalizeLoad({ mass: 1.7, distance: 3.1 }), { mass: 2, distance: 3 });
});

test('moving the left load by one slot breaks balance in the expected direction', () => {
  for (const distance of [2, 3, 4]) {
    const result = balance({ mass: 2, distance });
    assert.equal(result.left, 2 * distance);
    assert.equal(result.right, 6);
    assert.equal(result.success, distance === 3);
    assert.equal(Math.sign(result.tilt), Math.sign(3 - distance));
  }
});

test('only 2 × 3 solves the task; 3 × 2 balances but repeats the fixed distance', () => {
  const solutions = [];
  for (let mass = 1; mass <= 5; mass++) {
    for (let distance = 1; distance <= 5; distance++) {
      if (balance({ mass, distance }).success) solutions.push([mass, distance]);
    }
  }
  assert.deepEqual(solutions, [[2, 3]]);
  assert.equal(balance({ mass: 3, distance: 2 }).tilt, 0);
});
