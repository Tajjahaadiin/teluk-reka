import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeAngle, reflect } from '../src/reflection.ts';

test('initial mirror angle defaults to zero and stays on the 15° dial', () => {
  for (const value of [undefined, NaN, Infinity, -15]) assert.equal(normalizeAngle(value), 0);
  assert.equal(normalizeAngle(38), 45);
  assert.equal(normalizeAngle(180), 165);
  for (let i = 0; i <= 165; i += 15) assert.equal(normalizeAngle(i), i);
});

test('each 15° rotation moves the reflected ray 30°, including across zero', () => {
  assert.equal(reflect(0).direction, 330);
  for (let angle = 0; angle <= 165; angle += 15) {
    assert.equal(reflect((angle + 15) % 180).direction, (reflect(angle).direction + 30) % 360);
  }
});

test('only forward hits count and only receiver 1 solves the task', () => {
  const hits = [];
  const solutions = [];
  for (let angle = 0; angle <= 165; angle += 15) {
    const { hit, success } = reflect(angle);
    if (hit) hits.push([angle, hit.id]);
    if (success) solutions.push(angle);
  }
  assert.deepEqual(hits, [[15, 3], [45, 2], [75, 1]]);
  assert.deepEqual(solutions, [75]);
  assert.equal(reflect(165).hit, undefined); // points directly away from receiver 1
});
