import {
  about, air, bell, blank, crumbs, dying, ensemble, finish, glide, halved, reversed, ring, seeded, settle, steady, thump,
  NOTE_RATE, RATE,
  type Mode, type Random, type Wave,
} from './synth.ts'
import type { Take } from './bank.ts'

/**
 * The orchestra: held notes of a choir, strings and horns, and everything that
 * is struck or plucked. Held notes go round for as long as the music wants.
 */

export const hertz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12)

/** Resonances of a throat or a wooden body: middle, width and height in hertz. */
type Hump = readonly [number, number, number]
const humps = (hz: number, list: readonly Hump[], floor: number) =>
  list.reduce((sum, [middle, width, height]) => sum + height / (1 + Math.pow((hz - middle) / width, 2)), floor)

const AH: readonly Hump[] = [[560, 130, 1], [1010, 150, 0.6], [2450, 260, 0.2], [3150, 320, 0.13]]
const WOOD: readonly Hump[] = [[240, 90, 0.7], [440, 120, 0.8], [980, 260, 0.6], [2500, 900, 0.7]]
const BELLOW: readonly Hump[] = [[340, 220, 0.8], [720, 380, 1], [1300, 500, 0.5]]

interface Section {
  /** The notes that are rendered; those between are played a little faster or slower. */
  readonly notes: readonly number[]
  readonly spread: number
  readonly tone: (hz: number, n: number) => number
  readonly noise?: (hz: number) => number
}

const SECTIONS = {
  choir: {
    notes: [38, 43, 48, 53, 58, 63, 68, 74],
    spread: 24,
    tone: (hz, n) => (humps(hz, AH, 0.012) * Math.pow(n, -0.75)) / (1 + Math.pow(hz / 4200, 4)),
    noise: hz => humps(hz, AH, 0) * 0.5,
  },
  strings: {
    notes: [26, 31, 36, 41, 46, 51, 56, 61, 66, 71, 76],
    spread: 13,
    tone: (hz, n) => (humps(hz, WOOD, 0.3) * Math.pow(n, -0.85)) / (1 + Math.pow(hz / 4600, 4)),
    noise: hz => humps(hz, WOOD, 0) * 0.28,
  },
  horns: {
    notes: [31, 36, 41, 46, 51, 56, 61],
    spread: 7,
    tone: (hz, n) => (humps(hz, BELLOW, 0.2) * Math.pow(n, -0.5)) / (1 + Math.pow(hz / 1900, 3)),
  },
} satisfies Record<string, Section>

const PLATE = [1, 1.34, 1.79, 2.41, 2.83, 3.46, 4.12, 5.03, 6.21, 7.38]
const CHIME = [0.5, 1, 1.19, 1.5, 2, 2.52, 2.66, 3.01, 4.07, 5.33]
const falling = (ratios: readonly number[], hz: number, fall: number, tilt: number, damp: number): Mode[] =>
  ratios.map((ratio, n) => [hz * ratio, fall / Math.pow(Math.max(0.5, ratio), damp), Math.pow(n + 1, -tilt)])

interface Struck {
  readonly for: number
  readonly level: number
  /** One take per note, or `takes` of the same sound. */
  readonly notes?: readonly number[]
  readonly takes?: number
  readonly make: (out: Wave, random: Random, hz: number) => void
}

const STRUCK = {
  /** A drum as tall as a man. */
  taiko: {
    for: 1.7, level: -7.5, takes: 3,
    make(out, random) {
      // All drums are tuned to D; the score moves them along with its key.
      const skin = about(random, 73.4, 0.006)
      thump(out, { from: skin * 2.1, to: skin, bend: 0.03, fall: 1.25, gain: 2.2, drive: 2.4 })
      ring(out, random, { gain: 0.5, beat: 0.004, modes: [[skin * 1.59, 0.7, 1], [skin * 2.14, 0.5, 0.8], [skin * 2.65, 0.4, 0.7], [skin * 3.6, 0.26, 0.6]] })
      air(out, random, { for: 0.1, gain: 1.6, shape: dying(7), pitch: glide(about(random, 1700, 0.15), 380), q: 0.6 })
      air(out, random, { for: 0.4, gain: 0.5, shape: dying(6), pitch: steady(260), q: 0.7 })
    },
  },
  tom: {
    for: 0.75, level: -12, takes: 3,
    make(out, random) {
      const skin = about(random, 110, 0.012)
      thump(out, { from: skin * 1.8, to: skin, bend: 0.03, fall: 0.5, gain: 1.8, drive: 2 })
      ring(out, random, { gain: 0.35, beat: 0.005, modes: [[skin * 1.59, 0.3, 1], [skin * 2.14, 0.22, 0.7], [skin * 2.9, 0.14, 0.5]] })
      air(out, random, { for: 0.06, gain: 0.9, shape: dying(7), pitch: glide(about(random, 2100, 0.12), 600), q: 0.6 })
    },
  },
  /** Sticks on the rim of the drum. */
  rim: {
    for: 0.2, level: -20, takes: 3,
    make(out, random) {
      ring(out, random, { gain: 0.6, beat: 0.006, modes: falling([1, 1.7, 2.6, 3.9], about(random, 620, 0.04), 0.07, 0.6, 0.8) })
      air(out, random, { for: 0.025, gain: 0.8, shape: dying(6), pitch: steady(2600), q: 0.6 })
    },
  },
  anvil: {
    for: 1.5, level: -17, takes: 2,
    make(out, random) {
      ring(out, random, { gain: 0.4, beat: 0.003, modes: falling(PLATE, about(random, 880, 0.004), 1.3, 0.45, 0.8) })
      air(out, random, { for: 0.02, gain: 1, shape: dying(6), pitch: steady(3400), q: 0.5 })
      thump(out, { from: 210, to: 120, fall: 0.12, gain: 0.7 })
    },
  },
  crash: {
    for: 3.4, level: -15,
    make(out, random) {
      air(out, random, { for: 3.3, gain: 1, shape: dying(6), pitch: glide(6200, 3400), q: 0.45, flutter: 0.2 })
      ring(out, random, { gain: 0.05, beat: 0.01, modes: falling(PLATE, 1310, 2.4, 0.2, 0.5) })
      crumbs(out, random, { for: 0.2, gain: 0.5, rate: glide(700, 80), hz: [2500, 9000], fall: [0.02, 0.1], dry: 0.4 })
    },
  },
  /** The crash turned around, leading into a new part. */
  surge: {
    for: 2.4, level: -18,
    make(out, random) {
      const back = blank(2.35)
      air(back, random, { for: 2.35, gain: 1, shape: dying(5.4), pitch: glide(5200, 1500), q: 0.5 })
      reversed(back).forEach((value, i) => { out[i] += value })
    },
  },
  toll: {
    for: 6, level: -17, notes: [50, 62],
    make(out, random, hz) {
      ring(out, random, { gain: 0.5, beat: 0.0016, bloom: 0.004, modes: falling(CHIME, hz, 5.4, 0.55, 0.85) })
      air(out, random, { for: 0.05, gain: 0.3, shape: dying(6), pitch: steady(1800), q: 0.6 })
    },
  },
  harp: {
    for: 3, level: -18, notes: [45, 50, 55, 60, 65, 70, 75],
    make(out, random, hz) {
      const modes: Mode[] = []
      for (let n = 1; n <= 14 && n * hz < 9000; n += 1) {
        // Plucked at a third of its length, so every third overtone is missing.
        const loud = Math.abs(Math.sin((n * Math.PI) / 3.1)) * Math.pow(n, -0.55)
        modes.push([hz * n * Math.sqrt(1 + 0.00007 * n * n), 3.1 / Math.pow(n, 0.75), loud])
      }
      ring(out, random, { gain: 0.6, beat: 0.0007, bloom: 0.0014, modes })
      air(out, random, { for: 0.03, gain: 0.35, shape: dying(6), pitch: steady(1500), q: 0.7 })
      air(out, random, { for: 0.5, gain: 0.03, shape: bell(0.1), pitch: steady(hz * 2), q: 6 })
    },
  },
} satisfies Record<string, Struck>

export type Held = keyof typeof SECTIONS
export type Hit = keyof typeof STRUCK
export type Instrument = Held | Hit

export const notesOf = (name: Instrument): readonly number[] | undefined =>
  name in SECTIONS ? SECTIONS[name as Held].notes : (STRUCK[name as Hit] as Struck).notes
export const isHeld = (name: Instrument): name is Held => name in SECTIONS

export const INSTRUMENTS = [...Object.keys(SECTIONS), ...Object.keys(STRUCK)] as readonly Instrument[]
export const takesOf = (name: Instrument): number =>
  notesOf(name)?.length ?? (STRUCK[name as Hit] as Struck).takes ?? 1

/** One note or take of an instrument, ready to play. */
export function renderNote(name: Instrument, take: number): Take {
  const random = seeded(4000 + INSTRUMENTS.indexOf(name) * 131 + take * 17)
  if (isHeld(name)) {
    const { notes, spread, tone, ...rest }: Section = SECTIONS[name]
    const wave = ensemble(random, {
      hz: hertz(notes[take]),
      spread,
      noise: rest.noise,
      // No two overtones of a real section are equally strong.
      tone: (hz, n) => tone(hz, n) * (0.75 + 0.5 * random()),
    })
    settle(wave, -18, NOTE_RATE)
    return { rate: NOTE_RATE, sides: [wave] }
  }
  const struck: Struck = STRUCK[name]
  const out = blank(struck.for)
  struck.make(out, random, struck.notes ? hertz(struck.notes[take]) : 0)
  finish(out, struck.level)
  return struck.for > 2 ? { rate: RATE / 2, sides: [halved(out)] } : { rate: RATE, sides: [out] }
}
