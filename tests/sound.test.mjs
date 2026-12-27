import test from 'node:test'
import assert from 'node:assert/strict'
import { RECIPES, render } from '../src/survival/sound/bank.ts'
import { INSTRUMENTS, isHeld, notesOf, renderNote, takesOf } from '../src/survival/sound/instruments.ts'
import { arrivalPiece, calmPiece, duelPiece, fallenPiece, felledPiece } from '../src/survival/sound/score.ts'
import { blank, loudness, seeded, thump } from '../src/survival/sound/synth.ts'

const peakOf = wave => wave.reduce((most, value) => Math.max(most, Math.abs(value)), 0)

test('every sound is finite, never clips and is as loud as its recipe says', () => {
  for (const [name, recipe] of Object.entries(RECIPES)) {
    const { rate, sides } = render(name, 0)
    assert.equal(sides.length, recipe.wide ? 2 : 1, name)
    for (const side of sides) {
      assert.ok(side.every(Number.isFinite), `${name} has holes`)
      assert.ok(peakOf(side) < 0.95, `${name} clips`)
      assert.ok(Math.abs(loudness(side, rate) - recipe.level) < 1.5, `${name} is ${loudness(side, rate)} dB`)
    }
  }
})

test('sounds that end start and stop in silence, the others go round without a seam', () => {
  for (const [name, recipe] of Object.entries(RECIPES)) {
    const [wave] = render(name, 0).sides
    if (!recipe.loop) {
      assert.ok(Math.abs(wave[0]) < 0.01 && Math.abs(wave[wave.length - 1]) < 0.01, name)
      continue
    }
    let stride = 0
    for (let i = 1; i < wave.length; i += 1) stride = Math.max(stride, Math.abs(wave[i] - wave[i - 1]))
    assert.ok(Math.abs(wave[0] - wave[wave.length - 1]) <= stride, `${name} jumps at its seam`)
  }
})

test('the same take always sounds the same, another take does not', () => {
  const first = render('hitSpear', 1).sides[0]
  assert.deepEqual(render('hitSpear', 1).sides[0], first)
  assert.notDeepEqual(render('hitSpear', 2).sides[0], first)
})

test('a deeper blow has a lower tone', () => {
  const crossings = to => {
    const out = blank(0.4)
    thump(out, { from: to * 1.5, to, fall: 0.4, gain: 1, knock: 0 })
    let count = 0
    for (let i = 1; i < out.length; i += 1) if (out[i - 1] < 0 !== out[i] < 0) count += 1
    return count
  }
  assert.ok(crossings(50) < crossings(120))
})

test('held notes sit on their pitch', () => {
  for (const name of INSTRUMENTS.filter(isHeld)) {
    const take = 2
    const { rate, sides: [wave] } = renderNote(name, take)
    assert.equal(takesOf(name), notesOf(name).length)
    const hz = 440 * Math.pow(2, (notesOf(name)[take] - 69) / 12)
    const strength = pitch => {
      let re = 0
      let im = 0
      for (let i = 0; i < wave.length; i += 1) {
        const turn = (2 * Math.PI * pitch * i) / rate
        const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / wave.length)
        re += wave[i] * window * Math.cos(turn)
        im += wave[i] * window * Math.sin(turn)
      }
      return Math.hypot(re, im)
    }
    // A section is a little spread out, so its strength is gathered around the note.
    const around = middle => [-0.004, -0.002, 0, 0.002, 0.004].reduce((sum, off) => sum + strength(middle * (1 + off)), 0)
    assert.ok(around(hz) > 6 * around(hz * Math.pow(2, 0.5 / 12)), `${name} is out of tune`)
  }
})

test('every territory and the second life of the last ruler have their own music, and its second phase is faster', () => {
  const opening = map => JSON.stringify([duelPiece(map, 1).pace, ...Array.from({ length: 32 }, (_, step) => duelPiece(map, 1).play(step, 1))])
  assert.equal(new Set(Array.from({ length: 21 }, (_, map) => opening(map))).size, 21)
  for (let map = 0; map < 21; map += 1) assert.ok(duelPiece(map, 2).pace < duelPiece(map, 1).pace)
})

test('the score only asks for notes the orchestra can play', () => {
  const pieces = [calmPiece(null)]
  for (let map = 0; map < 21; map += 1) {
    pieces.push(duelPiece(map, 1), duelPiece(map, 2), arrivalPiece(map), felledPiece(map), fallenPiece(map), calmPiece(map))
  }
  for (const piece of pieces) {
    for (let lap = 0; lap < (piece.once ? 1 : 4); lap += 1) {
      for (let step = 0; step < piece.steps; step += 1) {
        for (const cue of piece.play(step, lap)) {
          assert.ok(INSTRUMENTS.includes(cue.on))
          assert.ok(cue.loud > 0 && cue.loud < 1.6, `${cue.on} at ${cue.loud}`)
          assert.ok(Math.abs(cue.pan ?? 0) <= 1)
          assert.equal(cue.for !== undefined, isHeld(cue.on), `${cue.on} is held or struck`)
          const notes = notesOf(cue.on)
          if (!notes) continue
          const nearest = Math.min(...notes.map(note => Math.abs(note - cue.midi)))
          assert.ok(nearest <= 8, `${cue.on} cannot reach ${cue.midi}`)
        }
      }
    }
  }
})

test('random numbers repeat for the same seed and spread evenly', () => {
  const a = seeded(5)
  const b = seeded(5)
  let sum = 0
  for (let i = 0; i < 4000; i += 1) {
    const value = a()
    assert.equal(value, b())
    sum += value
  }
  assert.ok(Math.abs(sum / 4000 - 0.5) < 0.03)
})
