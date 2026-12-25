import test from 'node:test'
import assert from 'node:assert/strict'
import { legs, pilot } from '../src/pilot.ts'

test('every leg offers exactly one correct choice', () => {
  assert.equal(legs.length, 3)
  for (let step = 0; step < legs.length; step++) {
    const correct = legs[step].options.filter(value => pilot(step, value).ok)
    assert.deepEqual(correct, [[180], [75], [3]][step], `leg ${step}`)
  }
})

test('wrong choices explain the miss for each leg', () => {
  assert.deepEqual(pilot(0, 90), {
    ok: false,
    message: 'Tinggi di penanda masih 0,5. Coba geser setengah putaran.',
  })
  assert.deepEqual(pilot(0, 360), {
    ok: false,
    message: 'Tinggi di penanda masih 1. Coba geser setengah putaran.',
  })

  assert.deepEqual(pilot(1, 45), {
    ok: false,
    message: 'Cahaya menuju 60°. Putar cermin lebih besar agar mencapai 120°.',
  })
  assert.deepEqual(pilot(1, 90), {
    ok: false,
    message: 'Cahaya menuju 150°. Putar cermin lebih kecil agar mencapai 120°.',
  })

  assert.deepEqual(pilot(2, 1), {
    ok: false,
    message: 'Momen kiri 2, kanan 6. Geser beban kiri lebih jauh dari poros.',
  })
  assert.deepEqual(pilot(2, 2), {
    ok: false,
    message: 'Momen kiri 4, kanan 6. Geser beban kiri lebih jauh dari poros.',
  })
})

test('invalid steps and unavailable commands throw RangeError', () => {
  for (const [step, value] of [[-1, 180], [3, 180], [Number.NaN, 180], [1, 0], [1, Number.NaN], [2, 4]]) {
    assert.throws(() => pilot(step, value), RangeError, `${step}, ${value}`)
  }
})
