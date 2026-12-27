import {
  about, air, arch, beast, bell, between, blank, crumbs, dying, finish, glide, halved, looped,
  reversed, ring, seeded, settle, steady, thump, zap, RATE,
  type Mode, type Random, type Wave,
} from './synth.ts'

/**
 * Every sound of the duel, built from layers the way a sound crew stacks
 * recordings: a sharp edge that says when, a body that says how heavy, and a
 * tail that says where. Loudness is set here, once, for the whole mix.
 */

export interface Recipe {
  /** Length in seconds. */
  readonly for: number
  /** Loudness in the mix, in decibels. */
  readonly level: number
  /** Share that the court throws back. */
  readonly echo: number
  /** Different takes, so nothing sounds twice the same. */
  readonly takes?: number
  /** Seconds in which the end blends into the start; only for sounds that go on. */
  readonly loop?: number
  /** Left and right are rendered apart, for sounds that are all around. */
  readonly wide?: boolean
  readonly make: (out: Wave, random: Random, take: number) => void
}

const PLATE = [1, 1.34, 1.79, 2.41, 2.83, 3.46, 4.12, 5.03, 6.21, 7.38]
const BELL = [0.5, 1, 1.19, 1.5, 2, 2.52, 2.66, 3.01, 4.07, 5.33]
const SHELL = [1, 1.86, 2.74, 3.93, 5.2]
const GLASS = [1, 1.52, 2.17, 2.9, 3.71, 4.6]

/** Tones of a struck body: higher ones are quieter and die sooner. */
function modes(ratios: readonly number[], hz: number, fall: number, tilt = 0.7, damp = 0.9): Mode[] {
  return ratios.map((ratio, n) => [hz * ratio, fall / Math.pow(Math.max(0.5, ratio), damp), 1 / Math.pow(n + 1, tilt)])
}

/** The instant two hard things touch. */
function crack(out: Wave, random: Random, at: number, gain: number, seconds = 0.012, hz = 2600) {
  air(out, random, { at, for: seconds, gain, shape: dying(6, 0.02), pitch: steady(hz), q: 0.4, pass: 'high' })
}

/** Stones, sand and dust that come down after a blow. */
function debris(out: Wave, random: Random, at: number, seconds: number, gain: number) {
  crumbs(out, random, { at, for: seconds, gain, rate: glide(110, 7), hz: [260, 1900], fall: [0.02, 0.09], dry: 0.5 })
  crumbs(out, random, { at, for: seconds, gain: gain * 0.5, rate: glide(170, 14), hz: [1800, 6200], fall: [0.004, 0.02], dry: 0.7 })
  air(out, random, { at, for: seconds, gain: gain * 0.12, shape: dying(5, 0.06), pitch: glide(1500, 420), q: 0.5 })
}

/** Gold: a bell far away, for everything that is granted or saved. */
function gold(out: Wave, random: Random, at: number, gain: number, notes: readonly number[], step: number, fall: number) {
  notes.forEach((hz, n) => {
    ring(out, random, {
      at: at + n * step, gain: gain * (1 - n * 0.07), beat: 0.0016, bloom: 0.004,
      modes: [[hz, fall, 1], [hz * 2, fall * 0.55, 0.34], [hz * 3.01, fall * 0.3, 0.16], [hz * 5.4, fall * 0.12, 0.09]],
    })
  })
}

export const RECIPES = {
  // --- The hero's weapons ------------------------------------------------------

  swingFist: {
    for: 0.27, level: -27, echo: 0.1, takes: 3,
    make(out, random) {
      const top = about(random, 1450, 0.16)
      air(out, random, { for: 0.26, gain: 1, shape: bell(0.42), pitch: arch(380, top, 420, 0.44), q: 0.95, flutter: 0.5 })
      air(out, random, { for: 0.26, gain: 0.55, shape: bell(0.46), pitch: arch(110, 230, 120, 0.46), q: 1.1 })
    },
  },
  swingSpear: {
    for: 0.42, level: -24, echo: 0.14, takes: 3,
    make(out, random) {
      const top = about(random, 1750, 0.12)
      air(out, random, { for: 0.41, gain: 1, shape: bell(0.44, 1.3), pitch: arch(330, top, 380, 0.46), q: 1.3, flutter: 0.4 })
      air(out, random, { for: 0.38, gain: 0.34, shape: bell(0.47, 1.8), pitch: arch(1100, top * 2.1, 1200, 0.48), q: 7, flutter: 0.3 })
      air(out, random, { for: 0.41, gain: 0.6, shape: bell(0.45), pitch: arch(100, 250, 110, 0.45), q: 1 })
    },
  },
  swingHeavy: {
    for: 0.62, level: -19, echo: 0.2, takes: 2,
    make(out, random) {
      const top = about(random, 820, 0.1)
      air(out, random, { for: 0.6, gain: 1, shape: bell(0.4, 1.2), pitch: arch(150, top, 170, 0.42), q: 0.95, flutter: 0.45 })
      air(out, random, { for: 0.5, gain: 0.32, shape: bell(0.46, 2), pitch: arch(700, 2600, 640, 0.48), q: 3.2, flutter: 0.4 })
      air(out, random, { for: 0.62, gain: 0.8, shape: bell(0.38), pitch: arch(60, 130, 58, 0.4), q: 1.1 })
    },
  },
  thrust: {
    for: 0.5, level: -20, echo: 0.18, takes: 2,
    make(out, random) {
      air(out, random, { for: 0.46, gain: 1, shape: bell(0.62, 1.5), pitch: arch(240, about(random, 2300, 0.1), 700, 0.66), q: 1.2, flutter: 0.3 })
      air(out, random, { for: 0.5, gain: 0.75, shape: bell(0.55), pitch: arch(80, 210, 90, 0.6), q: 1 })
      ring(out, random, { at: 0.24, gain: 0.02, modes: modes(PLATE, 2100, 0.3), bloom: 0.03 })
    },
  },
  whirl: {
    for: 1, level: -18, echo: 0.22, takes: 1,
    make(out, random) {
      for (const [at, loud, top] of [[0, 1.15, 1350], [0.27, 0.8, 1150], [0.52, 0.45, 820]] as const) {
        air(out, random, { at, for: 0.44, gain: loud, shape: bell(0.46, 1.2), pitch: arch(210, top, 240, 0.48), q: 1.1, flutter: 0.3 })
        air(out, random, { at, for: 0.42, gain: loud * 0.26, shape: bell(0.48, 2), pitch: arch(1000, top * 2.6, 900, 0.5), q: 6 })
      }
      air(out, random, { for: 0.98, gain: 0.8, shape: bell(0.24), pitch: arch(60, 145, 60, 0.3), q: 1 })
    },
  },

  hitFist: {
    for: 0.5, level: -16, echo: 0.16, takes: 4,
    make(out, random) {
      crack(out, random, 0, 1.6, 0.01, 1500)
      thump(out, { from: about(random, 210, 0.12), to: 58, bend: 0.03, fall: 0.3, gain: 2.1, drive: 2.4 })
      air(out, random, { for: 0.16, gain: 1, shape: dying(7), pitch: glide(about(random, 1300, 0.2), 480), q: 0.8 })
      ring(out, random, { gain: 0.24, modes: modes(SHELL, about(random, 390, 0.14), 0.13, 0.6), beat: 0.01 })
      crumbs(out, random, { at: 0.008, for: 0.14, gain: 0.55, rate: glide(260, 40), hz: [500, 2600], fall: [0.006, 0.026], dry: 0.6 })
    },
  },
  hitSpear: {
    for: 0.62, level: -16, echo: 0.18, takes: 4,
    make(out, random) {
      crack(out, random, 0, 1.5, 0.008, 3600)
      air(out, random, { for: 0.13, gain: 0.95, shape: dying(7), pitch: glide(about(random, 5200, 0.12), 2300), q: 0.7 })
      air(out, random, { at: 0.012, for: 0.2, gain: 0.8, shape: dying(6, 0.05), pitch: glide(1250, 420), q: 1.3, flutter: 0.7 })
      thump(out, { from: about(random, 175, 0.1), to: 52, bend: 0.032, fall: 0.32, gain: 1.8, drive: 2.2 })
      ring(out, random, { gain: 0.055, modes: modes(PLATE, about(random, 1980, 0.06), 0.42), beat: 0.005 })
      crumbs(out, random, { at: 0.01, for: 0.17, gain: 0.42, rate: glide(220, 30), hz: [420, 2200], fall: [0.008, 0.03], dry: 0.55 })
    },
  },
  hitBolt: {
    for: 0.55, level: -17, echo: 0.2, takes: 3,
    make(out, random) {
      crack(out, random, 0, 1.2, 0.008, 2400)
      zap(out, { for: 0.16, gain: 0.7, shape: dying(6), pitch: glide(about(random, 1700, 0.1), 210, 0.6), ratio: 1.41, bend: 3 })
      thump(out, { from: 190, to: 55, bend: 0.03, fall: 0.28, gain: 1.4, drive: 2 })
      air(out, random, { for: 0.24, gain: 0.8, shape: dying(6), pitch: glide(2600, 620), q: 0.8, flutter: 0.4 })
      crumbs(out, random, { at: 0.02, for: 0.32, gain: 0.35, rate: glide(150, 20), hz: [1500, 6000], fall: [0.004, 0.02] })
    },
  },
  /** Under every heavy blow. */
  weight: {
    for: 1.05, level: -14, echo: 0.3, takes: 2,
    make(out, random) {
      crack(out, random, 0, 1.3, 0.014, 900)
      thump(out, { from: 128, to: 41, bend: 0.055, fall: 0.62, gain: 2.4, drive: 3 })
      thump(out, { from: 330, to: 92, bend: 0.02, fall: 0.16, gain: 1, drive: 2 })
      air(out, random, { for: 0.3, gain: 1.1, shape: dying(7), pitch: glide(900, 210), q: 0.6 })
      debris(out, random, 0.05, 0.7, 0.5)
    },
  },
  /** On top of a blow that finds a weak spot. */
  keen: {
    for: 1.1, level: -17, echo: 0.34, takes: 2,
    make(out, random) {
      crack(out, random, 0, 0.8, 0.006, 5200)
      ring(out, random, { gain: 0.32, modes: modes(PLATE, about(random, 2350, 0.05), 0.95, 0.4), beat: 0.0035 })
      air(out, random, { for: 0.2, gain: 0.7, shape: dying(6), pitch: glide(7400, 3000), q: 0.8 })
      thump(out, { from: 150, to: 60, fall: 0.25, gain: 0.7, drive: 2 })
    },
  },
  /** The blow into a broken guard. */
  execution: {
    for: 2.6, level: -9.5, echo: 0.42,
    make(out, random) {
      crack(out, random, 0, 2, 0.016, 1100)
      thump(out, { from: 118, to: 30, bend: 0.09, fall: 1.5, gain: 2.8, drive: 3.4 })
      thump(out, { from: 420, to: 74, bend: 0.024, fall: 0.3, gain: 1.7, drive: 2.6 })
      air(out, random, { at: 0.005, for: 0.42, gain: 1.5, shape: dying(6), pitch: glide(2100, 240), q: 0.7, flutter: 0.75 })
      air(out, random, { at: 0.06, for: 0.36, gain: 0.8, shape: bell(0.25), pitch: glide(5200, 1500), q: 1, flutter: 0.8 })
      ring(out, random, { gain: 0.16, modes: modes(PLATE, 612, 2, 0.5), beat: 0.005, bloom: 0.004 })
      ring(out, random, { gain: 0.09, modes: modes(PLATE, 1730, 1.3, 0.5), beat: 0.004 })
      crumbs(out, random, { at: 0.03, for: 0.8, gain: 0.8, rate: glide(300, 14), hz: [420, 3600], fall: [0.008, 0.05], dry: 0.55 })
    },
  },

  shot: {
    for: 0.75, level: -16, echo: 0.24, takes: 3,
    make(out, random) {
      crack(out, random, 0, 1.6, 0.007, 3000)
      zap(out, { for: 0.2, gain: 1, shape: dying(6.5), pitch: glide(about(random, 2300, 0.08), 150, 0.45), ratio: 0.5, bend: 2.4 })
      air(out, random, { for: 0.2, gain: 1.1, shape: dying(6), pitch: glide(3400, 520), q: 0.7 })
      thump(out, { from: 165, to: 46, bend: 0.035, fall: 0.3, gain: 2, drive: 2.6 })
      air(out, random, { at: 0.05, for: 0.65, gain: 0.16, shape: dying(4.5, 0.08), pitch: glide(5200, 1900), q: 1.4 })
    },
  },
  shotHeavy: {
    for: 1.7, level: -11, echo: 0.36,
    make(out, random) {
      crack(out, random, 0, 2, 0.014, 1700)
      zap(out, { for: 0.55, gain: 1.1, shape: dying(5), pitch: glide(1900, 62, 0.4), ratio: 0.5, bend: 4.5 })
      zap(out, { for: 0.34, gain: 0.5, shape: dying(6), pitch: glide(5200, 700, 0.5), ratio: 1.51, bend: 2 })
      air(out, random, { for: 0.5, gain: 1.4, shape: dying(6), pitch: glide(2600, 190), q: 0.6, flutter: 0.4 })
      thump(out, { from: 140, to: 34, bend: 0.07, fall: 0.95, gain: 2.6, drive: 3.2 })
      crumbs(out, random, { at: 0.05, for: 1.1, gain: 0.5, rate: glide(190, 9), hz: [1200, 7000], fall: [0.004, 0.03] })
    },
  },
  dry: {
    for: 0.3, level: -24, echo: 0.08,
    make(out, random) {
      for (const [at, loud] of [[0, 1], [0.075, 0.55]] as const) {
        crack(out, random, at, loud, 0.005, 2400)
        ring(out, random, { at, gain: loud * 0.4, modes: [[1420, 0.05, 1], [2350, 0.035, 0.7], [3900, 0.02, 0.5]] })
      }
      air(out, random, { at: 0.02, for: 0.26, gain: 0.07, shape: dying(5), pitch: glide(4600, 2600), q: 1.2 })
    },
  },
  /** The charge is complete. */
  ready: {
    for: 1.2, level: -21, echo: 0.36,
    make(out, random) {
      ring(out, random, { gain: 0.4, modes: modes(BELL, 1174.7, 1.2, 0.8), beat: 0.0022, bloom: 0.003 })
      air(out, random, { for: 0.35, gain: 0.3, shape: dying(5), pitch: glide(2400, 7200), q: 1.4 })
      thump(out, { from: 120, to: 66, fall: 0.35, gain: 0.7, drive: 1.6 })
    },
  },

  // --- Guard, flesh and feet -----------------------------------------------------

  parry: {
    for: 2.3, level: -11, echo: 0.44,
    make(out, random) {
      crack(out, random, 0, 2.6, 0.007, 3200)
      ring(out, random, { gain: 0.4, modes: modes(PLATE, 1115, 1.9, 0.34, 0.75), beat: 0.0042 })
      ring(out, random, { gain: 0.2, modes: modes(PLATE, 1662, 1.4, 0.4, 0.8), beat: 0.003 })
      ring(out, random, { gain: 0.24, modes: [[318, 0.5, 1], [527, 0.36, 0.8], [742, 0.3, 0.6]], beat: 0.006 })
      air(out, random, { for: 0.12, gain: 1, shape: dying(7), pitch: glide(6800, 2400), q: 0.6 })
      thump(out, { from: 172, to: 46, bend: 0.04, fall: 0.55, gain: 1.7, drive: 2.4 })
      crumbs(out, random, { at: 0.015, for: 0.5, gain: 0.45, rate: glide(260, 12), hz: [2600, 8500], fall: [0.006, 0.04], dry: 0.2 })
    },
  },
  block: {
    for: 0.85, level: -15, echo: 0.26, takes: 3,
    make(out, random) {
      crack(out, random, 0, 1.5, 0.009, 1700)
      ring(out, random, { gain: 0.4, modes: modes(PLATE, about(random, 318, 0.06), 0.36, 0.45, 0.7), beat: 0.008 })
      ring(out, random, { gain: 0.1, modes: modes(PLATE, about(random, 1420, 0.05), 0.4, 0.5), beat: 0.006 })
      thump(out, { from: 158, to: 52, bend: 0.04, fall: 0.34, gain: 1.9, drive: 2.4 })
      air(out, random, { for: 0.14, gain: 0.8, shape: dying(7), pitch: glide(1900, 600), q: 0.7 })
    },
  },
  guard: {
    for: 0.5, level: -29, echo: 0.16, takes: 2,
    make(out, random) {
      air(out, random, { for: 0.2, gain: 0.7, shape: bell(0.4), pitch: arch(300, 900, 420, 0.5), q: 1 })
      ring(out, random, { at: 0.07, gain: 0.16, modes: modes(PLATE, about(random, 890, 0.05), 0.4, 0.6), bloom: 0.01 })
    },
  },
  deflect: {
    for: 0.8, level: -19, echo: 0.3, takes: 3,
    make(out, random) {
      const hz = about(random, 1580, 0.1)
      crack(out, random, 0, 1, 0.005, 4200)
      ring(out, random, { gain: 0.4, modes: modes(PLATE, hz, 0.6, 0.6), beat: 0.004 })
      zap(out, { at: 0.01, for: 0.3, gain: 0.16, shape: dying(5), pitch: glide(hz * 1.9, hz * 0.8), ratio: 0.02, bend: 1.5 })
    },
  },
  shatter: {
    for: 1.9, level: -12, echo: 0.36,
    make(out, random) {
      crack(out, random, 0, 2, 0.012, 2600)
      thump(out, { from: 210, to: 48, bend: 0.04, fall: 0.5, gain: 1.9, drive: 2.6 })
      ring(out, random, { gain: 0.3, modes: modes(GLASS, 1180, 0.8, 0.4), beat: 0.012 })
      crumbs(out, random, { for: 1.2, gain: 0.34, rate: glide(420, 12), hz: [1900, 8000], fall: [0.03, 0.2], dry: 0.05 })
      crumbs(out, random, { at: 0.02, for: 0.6, gain: 0.8, rate: glide(240, 14), hz: [600, 2300], fall: [0.01, 0.06], dry: 0.35 })
      air(out, random, { for: 0.4, gain: 0.6, shape: dying(6), pitch: glide(5600, 2100), q: 0.6 })
    },
  },
  /** The boss loses its footing: a deep crack that keeps ringing. */
  stance: {
    for: 3.2, level: -9.5, echo: 0.5,
    make(out, random) {
      crack(out, random, 0, 2.2, 0.018, 900)
      thump(out, { from: 142, to: 33, bend: 0.075, fall: 1.7, gain: 2.7, drive: 3 })
      ring(out, random, { gain: 0.36, modes: modes(BELL, 196, 3, 0.45, 0.8), beat: 0.004, bloom: 0.006 })
      ring(out, random, { gain: 0.2, modes: modes(PLATE, 742, 2.2, 0.4, 0.8), beat: 0.005, bloom: 0.012 })
      air(out, random, { for: 0.34, gain: 1.4, shape: dying(6), pitch: glide(3200, 320), q: 0.6 })
      crumbs(out, random, { at: 0.01, for: 0.9, gain: 0.8, rate: glide(300, 10), hz: [600, 5200], fall: [0.01, 0.07], dry: 0.35 })
    },
  },
  hurt: {
    for: 0.8, level: -13, echo: 0.2, takes: 3,
    make(out, random) {
      crack(out, random, 0, 1.4, 0.012, 1100)
      thump(out, { from: about(random, 148, 0.1), to: 46, bend: 0.04, fall: 0.42, gain: 2.4, drive: 3 })
      air(out, random, { for: 0.22, gain: 1.1, shape: dying(7), pitch: glide(1050, 300), q: 0.8, flutter: 0.5 })
      // The helmet rings from the inside.
      ring(out, random, { at: 0.004, gain: 0.16, modes: modes(PLATE, about(random, 505, 0.05), 0.55, 0.7), beat: 0.006 })
      crumbs(out, random, { at: 0.03, for: 0.4, gain: 0.35, rate: glide(120, 16), hz: [900, 3800], fall: [0.008, 0.05], dry: 0.3 })
    },
  },
  roll: {
    for: 0.66, level: -25, echo: 0.12, takes: 3,
    make(out, random) {
      air(out, random, { for: 0.56, gain: 0.8, shape: u => bell(0.24)(u) + 0.6 * bell(0.66)(u), pitch: arch(500, 1250, 420, 0.3), q: 0.8, flutter: 0.85 })
      thump(out, { at: 0.13, from: 128, to: 68, bend: 0.02, fall: 0.12, gain: 0.9, drive: 1.6 })
      thump(out, { at: about(random, 0.31, 0.06), from: 118, to: 60, bend: 0.02, fall: 0.15, gain: 1, drive: 1.6 })
      crumbs(out, random, { at: 0.1, for: 0.42, gain: 0.5, rate: u => 40 + 300 * bell(0.35)(u), hz: [900, 5200], fall: [0.004, 0.016], dry: 0.75 })
      ring(out, random, { at: 0.32, gain: 0.03, modes: modes(PLATE, about(random, 2300, 0.1), 0.16) })
    },
  },
  slip: {
    for: 0.4, level: -26, echo: 0.12, takes: 2,
    make(out, random) {
      air(out, random, { for: 0.3, gain: 0.9, shape: bell(0.3), pitch: arch(420, about(random, 1350, 0.1), 380, 0.34), q: 0.9, flutter: 0.6 })
      crumbs(out, random, { at: 0.02, for: 0.24, gain: 0.45, rate: glide(320, 40), hz: [1200, 5600], fall: [0.004, 0.014], dry: 0.75 })
      thump(out, { at: 0.2, from: 120, to: 72, bend: 0.015, fall: 0.08, gain: 0.6 })
    },
  },
  leap: {
    for: 0.36, level: -28, echo: 0.1, takes: 2,
    make(out, random) {
      thump(out, { from: 140, to: 80, bend: 0.015, fall: 0.07, gain: 0.7 })
      air(out, random, { for: 0.34, gain: 0.8, shape: bell(0.36), pitch: arch(360, about(random, 1050, 0.1), 460, 0.45), q: 0.8, flutter: 0.6 })
      crumbs(out, random, { for: 0.1, gain: 0.4, rate: steady(260), hz: [1400, 5200], fall: [0.004, 0.012], dry: 0.8 })
    },
  },
  land: {
    for: 0.5, level: -22, echo: 0.16, takes: 3,
    make(out, random) {
      crack(out, random, 0, 0.6, 0.008, 1300)
      thump(out, { from: about(random, 150, 0.1), to: 56, bend: 0.022, fall: 0.2, gain: 1.7, drive: 2 })
      thump(out, { at: 0.045, from: 130, to: 70, bend: 0.02, fall: 0.1, gain: 0.7 })
      crumbs(out, random, { for: 0.3, gain: 0.6, rate: glide(420, 24), hz: [800, 4800], fall: [0.005, 0.02], dry: 0.7 })
      ring(out, random, { at: 0.012, gain: 0.03, modes: modes(PLATE, about(random, 1900, 0.1), 0.2) })
    },
  },
  stepStone: {
    for: 0.2, level: -35, echo: 0.14, takes: 6,
    make(out, random) {
      const toe = about(random, 0.052, 0.25)
      crack(out, random, 0, 0.8, 0.006, about(random, 1800, 0.2))
      thump(out, { from: about(random, 175, 0.12), to: 92, bend: 0.012, fall: 0.055, gain: 1 })
      ring(out, random, { gain: 0.12, modes: modes(SHELL, about(random, 640, 0.15), 0.04, 0.5), beat: 0 })
      air(out, random, { at: toe, for: 0.06, gain: 0.32, shape: dying(6), pitch: steady(about(random, 2300, 0.2)), q: 0.7 })
      crumbs(out, random, { at: 0.004, for: 0.13, gain: 0.34, rate: glide(300, 40), hz: [1800, 6400], fall: [0.003, 0.009], dry: 0.8 })
    },
  },
  stepSand: {
    for: 0.24, level: -35, echo: 0.05, takes: 5,
    make(out, random) {
      thump(out, { from: 115, to: 70, bend: 0.02, fall: 0.06, gain: 0.6 })
      air(out, random, { for: 0.2, gain: 0.7, shape: bell(0.2, 1.2), pitch: arch(800, about(random, 2300, 0.15), 1300, 0.4), q: 0.8, flutter: 0.6 })
      crumbs(out, random, { for: 0.18, gain: 0.5, rate: u => 80 + 700 * bell(0.3)(u), hz: [1600, 5200], fall: [0.002, 0.007], dry: 0.9 })
    },
  },
  stepWater: {
    for: 0.46, level: -31, echo: 0.12, takes: 4,
    make(out, random) {
      air(out, random, { for: 0.26, gain: 0.8, shape: bell(0.16), pitch: arch(650, about(random, 1900, 0.15), 900, 0.3), q: 0.7, flutter: 0.7 })
      drops(out, random, 0.03, 0.34, 0.4, 34)
      thump(out, { from: 130, to: 76, bend: 0.02, fall: 0.07, gain: 0.7 })
    },
  },
  /** Buckles and plates, now and then with a step. */
  gear: {
    for: 0.24, level: -41, echo: 0.1, takes: 5,
    make(out, random) {
      for (let n = 0; n < 3; n += 1) {
        ring(out, random, { at: between(random, 0, 0.06), gain: 0.4 / (n + 1), modes: modes(PLATE, between(random, 1900, 3600), 0.11, 0.5), beat: 0.01 })
      }
      air(out, random, { for: 0.14, gain: 0.12, shape: bell(0.3), pitch: steady(1500), q: 0.7, flutter: 0.6 })
    },
  },
  draw: {
    for: 0.75, level: -26, echo: 0.24, takes: 3,
    make(out, random) {
      const hz = about(random, 1650, 0.08)
      air(out, random, { for: 0.24, gain: 0.7, shape: bell(0.7), pitch: glide(1500, 5200), q: 2.4, flutter: 0.4 })
      ring(out, random, { at: 0.17, gain: 0.2, modes: modes(PLATE, hz, 0.6, 0.5), beat: 0.004, bloom: 0.012 })
      crack(out, random, 0.17, 0.4, 0.006, 2600)
      air(out, random, { for: 0.3, gain: 0.4, shape: bell(0.4), pitch: arch(260, 700, 320, 0.5), q: 0.9 })
    },
  },

  // --- Grace ---------------------------------------------------------------------

  drink: {
    for: 0.95, level: -26, echo: 0.12,
    make(out, random) {
      ring(out, random, { gain: 0.2, modes: modes(GLASS, 2350, 0.16, 0.6) })
      for (const at of [0.2, 0.44, 0.68]) {
        zap(out, { at, for: 0.1, gain: 0.9, shape: bell(0.35), pitch: glide(about(random, 165, 0.08), 330), ratio: 2, bend: 0.5 })
        zap(out, { at: at + 0.06, for: 0.05, gain: 0.35, shape: bell(0.4), pitch: glide(480, 860), ratio: 1, bend: 0.2 })
        air(out, random, { at, for: 0.13, gain: 0.28, shape: bell(0.5), pitch: arch(420, 950, 500, 0.5), q: 2 })
      }
    },
  },
  heal: {
    for: 2.6, level: -18, echo: 0.46,
    make(out, random) {
      gold(out, random, 0, 0.34, [587.3, 740, 880, 1174.7, 1480], 0.055, 1.9)
      air(out, random, { for: 1.5, gain: 0.3, shape: bell(0.22), pitch: arch(700, 4200, 1800, 0.35), q: 0.8 })
      thump(out, { from: 98, to: 73.4, bend: 0.12, fall: 1.3, gain: 0.85, drive: 1.4, attack: 0.05 })
      crumbs(out, random, { at: 0.12, for: 1.7, gain: 0.26, rate: glide(46, 9), hz: [2900, 7800], fall: [0.08, 0.3], dry: 0 })
    },
  },
  /** Time holds its breath after a dodge at the last moment. */
  mercy: {
    for: 1.7, level: -18, echo: 0.44,
    make(out, random) {
      air(out, random, { for: 0.7, gain: 1, shape: bell(0.2), pitch: glide(2600, 170, 0.6), q: 1.1 })
      thump(out, { at: 0.03, from: 105, to: 44, bend: 0.12, fall: 0.8, gain: 1.4, drive: 1.8, attack: 0.02 })
      gold(out, random, 0.05, 0.22, [880, 1318.5], 0.07, 1.4)
    },
  },
  /** A gift: a relic, a new garment, an open road. */
  grace: {
    for: 3.4, level: -19, echo: 0.5,
    make(out, random) {
      gold(out, random, 0, 0.3, [293.7, 440, 587.3, 740, 880, 1174.7], 0.085, 2.8)
      air(out, random, { for: 2.4, gain: 0.2, shape: bell(0.3), pitch: arch(900, 5200, 2200, 0.4), q: 0.8 })
      crumbs(out, random, { at: 0.3, for: 2.4, gain: 0.2, rate: glide(34, 8), hz: [3000, 8200], fall: [0.1, 0.4], dry: 0 })
    },
  },

  // --- The boss --------------------------------------------------------------------

  /** Breath and air drawn in; it is loudest exactly when the blow lands. */
  windup: {
    for: 0.85, level: -20, echo: 0.24, takes: 3,
    make(out, random) {
      beast(out, random, { for: 0.8, gain: 0.7, shape: u => bell(0.42)(u) * 0.9, pitch: arch(48, about(random, 78, 0.1), 56, 0.5), mouth: arch(0.12, 0.5, 0.2, 0.55), size: 0.72, rough: 0.9, breath: 0.35 })
      air(out, random, { for: 0.85, gain: 0.75, shape: u => Math.pow(u, 2.4) * Math.min(1, (1 - u) * 22), pitch: glide(260, about(random, 2100, 0.1), 1.6), q: 1.2, flutter: 0.35 })
      air(out, random, { for: 0.85, gain: 0.6, shape: u => Math.pow(u, 2) * Math.min(1, (1 - u) * 22), pitch: glide(70, 190), q: 1 })
    },
  },
  lunge: {
    for: 0.95, level: -15, echo: 0.28, takes: 2,
    make(out, random) {
      air(out, random, { for: 0.9, gain: 1, shape: bell(0.26, 1.3), pitch: arch(130, about(random, 760, 0.1), 120, 0.3), q: 0.8, flutter: 0.5 })
      air(out, random, { for: 0.9, gain: 1, shape: bell(0.24), pitch: arch(50, 115, 48, 0.3), q: 0.9 })
      air(out, random, { for: 0.6, gain: 0.34, shape: bell(0.3, 1.6), pitch: arch(600, 2400, 500, 0.34), q: 2, flutter: 0.4 })
      thump(out, { from: 96, to: 45, fall: 0.4, gain: 1, drive: 2 })
    },
  },
  slam: {
    for: 2.4, level: -10.5, echo: 0.4, takes: 3,
    make(out, random) {
      crack(out, random, 0, 2, 0.02, 700)
      thump(out, { from: about(random, 112, 0.08), to: 31, bend: 0.08, fall: 1.15, gain: 2.8, drive: 3.4 })
      thump(out, { from: 260, to: 70, bend: 0.024, fall: 0.24, gain: 1.4, drive: 2.4 })
      air(out, random, { for: 0.55, gain: 1.5, shape: dying(6.5), pitch: glide(1500, 150), q: 0.55, flutter: 0.35 })
      ring(out, random, { gain: 0.1, modes: modes(SHELL, about(random, 215, 0.1), 0.34, 0.5), beat: 0.012 })
      debris(out, random, 0.06, 1.7, 0.85)
      air(out, random, { at: 0.05, for: 1.7, gain: 0.42, shape: dying(4.6, 0.08), pitch: glide(160, 60), q: 0.7, pass: 'low', flutter: 0.6 })
    },
  },
  /** Ground that breaks open. */
  quake: {
    for: 2.6, level: -13, echo: 0.36, takes: 2,
    make(out, random) {
      thump(out, { from: 92, to: 29, bend: 0.12, fall: 1.4, gain: 2.2, drive: 3 })
      air(out, random, { for: 2.4, gain: 1.4, shape: dying(3.6, 0.03), pitch: glide(210, 62), q: 0.7, pass: 'low', flutter: 0.8 })
      for (let n = 0; n < 6; n += 1) {
        const at = n * 0.09 + between(random, 0, 0.05)
        crack(out, random, at, 1.1 / (1 + n * 0.3), 0.014, between(random, 700, 1900))
        ring(out, random, { at, gain: 0.2 / (1 + n * 0.3), modes: modes(SHELL, between(random, 180, 420), 0.12, 0.5), beat: 0.01 })
      }
      debris(out, random, 0.08, 2, 1)
    },
  },
  launch: {
    for: 0.8, level: -18, echo: 0.28, takes: 3,
    make(out, random) {
      thump(out, { from: 210, to: 66, bend: 0.03, fall: 0.22, gain: 1.4, drive: 2 })
      zap(out, { for: 0.34, gain: 0.55, shape: dying(5), pitch: glide(about(random, 420, 0.15), 1150, 0.7), ratio: 1.5, bend: 2.2 })
      air(out, random, { for: 0.7, gain: 0.8, shape: bell(0.14), pitch: glide(3000, 480), q: 0.9, flutter: 0.4 })
    },
  },
  /** Storm and sea that turn around the boss. */
  maelstrom: {
    for: 3, level: -16, echo: 0.3,
    make(out, random) {
      const turn = (speed: number, from: number) => (u: number) => 0.55 + 0.45 * Math.sin(Math.PI * 2 * (from + speed * u * (0.6 + 0.6 * u)))
      const swell = bell(0.42, 0.7)
      air(out, random, { for: 3, gain: 1, shape: u => swell(u) * turn(7, 0)(u), pitch: u => 380 + 520 * turn(7, 0.2)(u), q: 0.9, flutter: 0.3 })
      air(out, random, { for: 3, gain: 0.5, shape: u => swell(u) * turn(7, 0.45)(u), pitch: u => 1500 + 1500 * turn(7, 0.6)(u), q: 1.2, flutter: 0.5 })
      air(out, random, { for: 3, gain: 1, shape: u => swell(u) * (0.7 + 0.3 * turn(7, 0.8)(u)), pitch: steady(95), q: 0.8, pass: 'low', flutter: 0.4 })
      drops(out, random, 0.3, 2.3, 0.3, 40)
    },
  },
  /** Lightning close by: a tear, then the sky rolls it away. */
  thunder: {
    for: 2.6, level: -12, echo: 0.42, takes: 2,
    make(out, random) {
      crack(out, random, 0, 2.6, 0.02, 1500)
      crumbs(out, random, { for: 0.34, gain: 1.1, rate: glide(900, 160), hz: [700, 5200], fall: [0.002, 0.008], dry: 0.9 })
      air(out, random, { for: 0.4, gain: 1.3, shape: dying(5), pitch: glide(4200, 700), q: 0.5, flutter: 0.95 })
      thump(out, { from: 130, to: 36, bend: 0.06, fall: 0.8, gain: 2, drive: 3 })
      air(out, random, { at: 0.08, for: 2.4, gain: 1.1, shape: dying(4, 0.08), pitch: glide(420, 70), q: 0.6, pass: 'low', flutter: 0.95 })
    },
  },
  dive: {
    for: 0.95, level: -17, echo: 0.3,
    make(out, random) {
      air(out, random, { for: 0.92, gain: 1, shape: u => Math.pow(u, 1.3) * Math.min(1, (1 - u) * 14), pitch: glide(2600, 420, 1.3), q: 2.6, flutter: 0.25 })
      air(out, random, { for: 0.92, gain: 0.9, shape: u => Math.pow(u, 1.8) * Math.min(1, (1 - u) * 14), pitch: glide(420, 110), q: 0.8, flutter: 0.4 })
    },
  },
  /** It is gone from one place and stands in another. */
  warp: {
    for: 1.3, level: -16, echo: 0.44, takes: 2,
    make(out, random) {
      const pull = blank(0.42)
      air(pull, random, { for: 0.42, gain: 1, shape: dying(6), pitch: glide(3000, 260), q: 1 })
      ring(pull, random, { gain: 0.16, modes: modes(GLASS, 420, 0.4, 0.5), beat: 0.02 })
      reversed(pull).forEach((value, i) => { out[i] += value })
      thump(out, { at: 0.42, from: 150, to: 34, bend: 0.06, fall: 0.7, gain: 2, drive: 2.6 })
      air(out, random, { at: 0.42, for: 0.7, gain: 0.7, shape: dying(6), pitch: glide(1300, 180), q: 0.8, flutter: 0.6 })
    },
  },
  roarDeep: {
    for: 2.9, level: -11, echo: 0.46, takes: 2,
    make(out, random) {
      const top = about(random, 92, 0.06)
      const shape = (u: number) => Math.pow(bell(0.3, 0.6)(u), 0.8)
      beast(out, random, { for: 2.7, gain: 1, shape, pitch: arch(52, top, 40, 0.34), mouth: arch(0.1, 0.95, 0.24, 0.36), size: 0.78, rough: 0.85, breath: 0.5 })
      beast(out, random, { at: 0.02, for: 2.6, gain: 0.7, shape, pitch: arch(77, top * 1.52, 58, 0.34), mouth: arch(0.15, 0.85, 0.2, 0.4), size: 0.6, rough: 1, breath: 0.8 })
      air(out, random, { for: 2.6, gain: 0.55, shape: u => shape(u) * 0.9, pitch: arch(700, 2300, 600, 0.34), q: 0.9, flutter: 0.8 })
      air(out, random, { for: 2.7, gain: 0.45, shape, pitch: arch(60, 105, 52, 0.34), q: 1.2, flutter: 0.5 })
    },
  },
  roarShrill: {
    for: 2.6, level: -12, echo: 0.46, takes: 2,
    make(out, random) {
      const top = about(random, 265, 0.06)
      const shape = (u: number) => Math.pow(bell(0.26, 0.6)(u), 0.8)
      beast(out, random, { for: 2.4, gain: 0.9, shape, pitch: arch(120, top, 96, 0.3), mouth: arch(0.2, 1, 0.4, 0.34), size: 1.15, rough: 0.75, breath: 0.6 })
      beast(out, random, { for: 2.5, gain: 0.85, shape, pitch: arch(58, 96, 44, 0.32), mouth: arch(0.1, 0.8, 0.2, 0.36), size: 0.7, rough: 0.95, breath: 0.6 })
      air(out, random, { for: 2.3, gain: 0.4, shape: u => shape(u), pitch: arch(1500, 3900, 1100, 0.3), q: 2.2, flutter: 0.7 })
    },
  },
  groan: {
    for: 1.5, level: -15, echo: 0.34, takes: 2,
    make(out, random) {
      beast(out, random, { for: 1.4, gain: 1, shape: u => Math.pow(bell(0.12, 0.7)(u), 0.9), pitch: glide(about(random, 104, 0.08), 38), mouth: arch(0.8, 0.6, 0.1, 0.3), size: 0.76, rough: 0.9, breath: 0.6 })
      air(out, random, { for: 1.2, gain: 0.2, shape: bell(0.14), pitch: glide(1900, 500), q: 0.9, flutter: 0.7 })
    },
  },
  /** The last breath, and the body turning into dust. */
  dying: {
    for: 4.2, level: -12.5, echo: 0.5,
    make(out, random) {
      beast(out, random, { for: 3, gain: 1, shape: u => Math.pow(bell(0.1, 0.6)(u), 0.8), pitch: glide(118, 26, 0.8), mouth: arch(0.9, 0.7, 0.05, 0.35), size: 0.74, rough: 1, breath: 0.7 })
      beast(out, random, { at: 0.06, for: 2.6, gain: 0.6, shape: bell(0.1, 0.7), pitch: glide(176, 44), mouth: arch(0.9, 0.5, 0.1, 0.3), size: 0.95, rough: 1, breath: 0.9 })
      thump(out, { from: 104, to: 30, bend: 0.12, fall: 1.8, gain: 0.9, drive: 2.6 })
      air(out, random, { at: 0.7, for: 3.4, gain: 0.34, shape: bell(0.4), pitch: arch(1200, 4800, 2400, 0.5), q: 0.7, flutter: 0.4 })
      crumbs(out, random, { at: 0.9, for: 3, gain: 0.22, rate: u => 20 + 110 * bell(0.4)(u), hz: [2600, 8600], fall: [0.03, 0.22], dry: 0.1 })
    },
  },

  // --- What the blows of each boss leave behind, in the order of the territories ------

  blastTide: {
    for: 1.9, level: -14, echo: 0.32, takes: 2,
    make(out, random) {
      thump(out, { from: 120, to: 40, bend: 0.06, fall: 0.6, gain: 2, drive: 2.4 })
      air(out, random, { for: 0.9, gain: 1.4, shape: dying(5.5), pitch: arch(700, 1500, 380, 0.12), q: 0.5, flutter: 0.5 })
      air(out, random, { at: 0.1, for: 1.6, gain: 0.5, shape: dying(4.4, 0.1), pitch: glide(4600, 2600), q: 0.6, flutter: 0.6 })
      drops(out, random, 0.1, 1.4, 0.55, 80)
    },
  },
  blastBolt: {
    for: 1.7, level: -13.5, echo: 0.34, takes: 2,
    make(out, random) {
      crack(out, random, 0, 2.2, 0.014, 2000)
      crumbs(out, random, { for: 0.5, gain: 1.6, rate: glide(800, 60), hz: [1400, 8000], fall: [0.002, 0.007], dry: 0.85 })
      zap(out, { for: 0.42, gain: 0.5, shape: dying(5), pitch: glide(3200, 130, 0.5), ratio: 0.5, bend: 5 })
      thump(out, { from: 160, to: 42, bend: 0.04, fall: 0.5, gain: 1.9, drive: 2.8 })
      air(out, random, { at: 0.05, for: 1.4, gain: 0.6, shape: dying(4.6, 0.05), pitch: glide(700, 110), q: 0.6, pass: 'low', flutter: 0.9 })
    },
  },
  blastMagma: {
    for: 2, level: -13, echo: 0.32, takes: 2,
    make(out, random) {
      thump(out, { from: 104, to: 33, bend: 0.07, fall: 0.85, gain: 2.3, drive: 3 })
      air(out, random, { for: 1.4, gain: 1.5, shape: dying(5, 0.03), pitch: arch(300, 720, 130, 0.1), q: 0.5, flutter: 0.75 })
      crumbs(out, random, { at: 0.04, for: 1.7, gain: 0.8, rate: glide(150, 16), hz: [700, 3600], fall: [0.004, 0.02], dry: 0.75 })
      debris(out, random, 0.05, 1.1, 0.5)
    },
  },
  blastPrism: {
    for: 2.1, level: -14, echo: 0.44, takes: 2,
    make(out, random) {
      const hz = about(random, 1046, 0.04)
      crack(out, random, 0, 1.4, 0.008, 3800)
      ring(out, random, { gain: 0.3, modes: modes(GLASS, hz, 1.5, 0.4), beat: 0.003, bloom: 0.002 })
      crumbs(out, random, { at: 0.01, for: 1.2, gain: 0.24, rate: glide(260, 14), hz: [1800, 7600], fall: [0.05, 0.26], dry: 0.02 })
      thump(out, { from: 190, to: 50, bend: 0.04, fall: 0.5, gain: 2.3, drive: 2.4 })
      air(out, random, { for: 0.5, gain: 0.7, shape: dying(6), pitch: glide(6000, 1600), q: 0.7 })
    },
  },
  blastReactor: {
    for: 1.9, level: -13.5, echo: 0.34, takes: 2,
    make(out, random) {
      thump(out, { from: 150, to: 38, bend: 0.05, fall: 0.7, gain: 2, drive: 3 })
      zap(out, { for: 1.1, gain: 0.62, shape: dying(5), pitch: glide(about(random, 540, 0.06), 55, 0.5), ratio: 2.01, bend: 4 })
      zap(out, { at: 0.02, for: 0.6, gain: 0.26, shape: dying(5), pitch: glide(1700, 380), ratio: 1.5, bend: 2.5 })
      air(out, random, { for: 0.6, gain: 1, shape: dying(6), pitch: glide(2800, 300), q: 0.6, flutter: 0.4 })
      ring(out, random, { gain: 0.08, modes: modes(PLATE, 480, 0.9, 0.5), beat: 0.008 })
    },
  },
  blastGale: {
    for: 1.9, level: -14, echo: 0.42, takes: 2,
    make(out, random) {
      crack(out, random, 0, 1.1, 0.012, 2600)
      air(out, random, { for: 1.4, gain: 1.3, shape: dying(5, 0.05), pitch: arch(900, 2700, 260, 0.1), q: 1.1, flutter: 0.5 })
      air(out, random, { for: 1.6, gain: 0.34, shape: bell(0.16), pitch: glide(3900, 900), q: 9, flutter: 0.3 })
      ring(out, random, { gain: 0.1, modes: modes(BELL, about(random, 659, 0.03), 1.5, 0.6), beat: 0.004, bloom: 0.02 })
      thump(out, { from: 135, to: 40, bend: 0.06, fall: 0.6, gain: 1.9, drive: 2.4 })
    },
  },
  blastVoid: {
    for: 2.3, level: -12.5, echo: 0.46, takes: 2,
    make(out, random) {
      thump(out, { from: 88, to: 26, bend: 0.14, fall: 1.4, gain: 2.5, drive: 3.4 })
      zap(out, { for: 1.5, gain: 0.5, shape: dying(4.6, 0.02), pitch: glide(233, 41, 0.6), ratio: 1.414, bend: 3.2 })
      air(out, random, { for: 0.9, gain: 1.2, shape: dying(6), pitch: glide(1300, 110), q: 0.7, flutter: 0.6 })
      air(out, random, { at: 0.1, for: 1.9, gain: 0.3, shape: bell(0.2), pitch: glide(2600, 900), q: 3, flutter: 0.9 })
      ring(out, random, { gain: 0.1, modes: [[116.5, 1.8, 1], [123.5, 1.7, 0.9], [174.6, 1.4, 0.6], [185, 1.3, 0.5]], beat: 0.006, bloom: 0.03 })
    },
  },

  // --- The rulers of the deep -----------------------------------------------------------

  /** A body that breaks out of the sand and throws half the beach into the air. */
  blastSand: {
    for: 2.1, level: -12.5, echo: 0.32, takes: 2,
    make(out, random) {
      thump(out, { from: 118, to: 34, bend: 0.08, fall: 0.9, gain: 2.5, drive: 3 })
      air(out, random, { for: 1, gain: 1.5, shape: dying(5, 0.03), pitch: arch(420, 1900, 300, 0.14), q: 0.45, flutter: 0.6 })
      air(out, random, { at: 0.16, for: 1.8, gain: 0.55, shape: dying(3.8, 0.12), pitch: glide(5200, 2100), q: 0.6, flutter: 0.75 })
      debris(out, random, 0.12, 1.6, 0.9)
    },
  },
  /** A wet, charged slap that keeps on crawling over the stone. */
  blastSting: {
    for: 1.8, level: -13.5, echo: 0.38, takes: 2,
    make(out, random) {
      thump(out, { from: 170, to: 44, bend: 0.05, fall: 0.6, gain: 2, drive: 2.6 })
      zap(out, { for: 1.2, gain: 0.42, shape: dying(4.4, 0.02), pitch: glide(about(random, 880, 0.08), 196, 0.6), ratio: 1.26, bend: 3.4 })
      crumbs(out, random, { for: 1.2, gain: 1, rate: glide(420, 24), hz: [1800, 8800], fall: [0.002, 0.009], dry: 0.8 })
      ring(out, random, { gain: 0.1, modes: modes(BELL, about(random, 740, 0.03), 1.4, 0.6), beat: 0.005, bloom: 0.02 })
      drops(out, random, 0.05, 0.9, 0.4, 60)
    },
  },
  /** Deep water that closes over something. */
  blastMaw: {
    for: 2.2, level: -12.5, echo: 0.42, takes: 2,
    make(out, random) {
      thump(out, { from: 96, to: 27, bend: 0.12, fall: 1.2, gain: 2.5, drive: 3.2 })
      air(out, random, { for: 1.1, gain: 1.3, shape: dying(5.5), pitch: arch(520, 900, 120, 0.1), q: 0.7, flutter: 0.5 })
      ring(out, random, { gain: 0.09, modes: modes(BELL, about(random, 294, 0.02), 1.9, 0.6), beat: 0.006, bloom: 0.03 })
      drops(out, random, 0.12, 1.7, 0.6, 46)
    },
  },
  blastCoral: {
    for: 1.8, level: -13, echo: 0.34, takes: 2,
    make(out, random) {
      crack(out, random, 0, 1.8, 0.014, 1700)
      thump(out, { from: 140, to: 40, bend: 0.05, fall: 0.6, gain: 2.2, drive: 2.8 })
      ring(out, random, { gain: 0.22, modes: modes(SHELL, about(random, 620, 0.08), 0.34, 0.5), beat: 0.01 })
      crumbs(out, random, { at: 0.02, for: 1.2, gain: 0.8, rate: glide(240, 16), hz: [900, 4800], fall: [0.012, 0.07], dry: 0.35 })
      air(out, random, { for: 0.4, gain: 1, shape: dying(6), pitch: glide(2200, 380), q: 0.6 })
    },
  },
  /** The whole sea falls onto the court. */
  blastOcean: {
    for: 3, level: -11.5, echo: 0.44, takes: 2,
    make(out, random) {
      thump(out, { from: 92, to: 28, bend: 0.13, fall: 1.5, gain: 2.4, drive: 3.2 })
      air(out, random, { for: 1.6, gain: 1.5, shape: dying(4.4, 0.03), pitch: arch(520, 1500, 220, 0.12), q: 0.4, flutter: 0.6 })
      air(out, random, { at: 0.14, for: 2.7, gain: 0.7, shape: dying(3.4, 0.14), pitch: glide(5200, 1900), q: 0.5, flutter: 0.7 })
      air(out, random, { for: 2.6, gain: 0.8, shape: dying(3.6, 0.06), pitch: glide(170, 58), q: 0.7, pass: 'low', flutter: 0.6 })
      drops(out, random, 0.3, 2.2, 0.6, 90)
    },
  },
  /** A trident that was made for whales meets stone. */
  blastKing: {
    for: 2.4, level: -12.5, echo: 0.42, takes: 3,
    make(out, random) {
      crack(out, random, 0, 1.9, 0.014, 1500)
      thump(out, { from: 112, to: 30, bend: 0.08, fall: 1, gain: 2.5, drive: 3.2 })
      ring(out, random, { gain: 0.15, modes: modes(BELL, about(random, 392, 0.04), 1.9, 0.6), beat: 0.005, bloom: 0.012 })
      air(out, random, { at: 0.03, for: 1.5, gain: 1.1, shape: dying(4.6, 0.05), pitch: arch(700, 1500, 240, 0.1), q: 0.5, flutter: 0.6 })
      drops(out, random, 0.12, 1.6, 0.5, 60)
      debris(out, random, 0.05, 1, 0.5)
    },
  },
  /** Three metres of iron out of the sky. */
  anchor: {
    for: 2.3, level: -12, echo: 0.38, takes: 3,
    make(out, random) {
      crack(out, random, 0, 2, 0.016, 900)
      thump(out, { from: 132, to: 31, bend: 0.07, fall: 0.9, gain: 2.7, drive: 3.4 })
      ring(out, random, { gain: 0.24, modes: modes(PLATE, about(random, 196, 0.05), 1.7, 0.55), beat: 0.006 })
      crumbs(out, random, { at: 0.03, for: 1.1, gain: 0.7, rate: glide(130, 14), hz: [500, 2600], fall: [0.02, 0.09], dry: 0.25 })
      debris(out, random, 0.04, 1.3, 0.8)
    },
  },
  /** Chains are torn out of the sand and pulled tight, all at once. */
  chain: {
    for: 1.7, level: -13, echo: 0.36, takes: 2,
    make(out, random) {
      for (let n = 0; n < 11; n += 1) {
        ring(out, random, { at: n * 0.011 + between(random, 0, 0.006), gain: 0.12 * (0.5 + n * 0.06), modes: modes(PLATE, between(random, 700, 1500), 0.16, 0.5), beat: 0.012 })
      }
      crack(out, random, 0.12, 2.2, 0.014, 1900)
      zap(out, { at: 0.12, for: 0.7, gain: 0.34, shape: dying(5), pitch: glide(210, 118, 0.6), ratio: 2.76, bend: 2.2 })
      thump(out, { at: 0.12, from: 170, to: 46, bend: 0.04, fall: 0.5, gain: 2.1, drive: 3 })
      air(out, random, { at: 0.12, for: 0.8, gain: 0.8, shape: dying(5, 0.04), pitch: glide(2600, 700), q: 0.6, flutter: 0.6 })
      crumbs(out, random, { at: 0.2, for: 1.2, gain: 0.4, rate: glide(90, 12), hz: [900, 3600], fall: [0.01, 0.05], dry: 0.3 })
    },
  },
  /** An old mine goes off in shallow water. */
  mine: {
    for: 1.8, level: -13, echo: 0.36, takes: 4,
    make(out, random) {
      crack(out, random, 0, 1.6, 0.012, 1300)
      thump(out, { from: about(random, 138, 0.1), to: 34, bend: 0.06, fall: 0.75, gain: 2.5, drive: 3.4 })
      air(out, random, { for: 0.7, gain: 1.3, shape: dying(5.5, 0.02), pitch: glide(1700, 240), q: 0.5, flutter: 0.5 })
      air(out, random, { at: 0.08, for: 1.5, gain: 0.5, shape: dying(3.8, 0.12), pitch: glide(4800, 2000), q: 0.6, flutter: 0.75 })
      drops(out, random, 0.16, 1.3, 0.5, 70)
    },
  },
  /** A breath of air opens under the sea: the one good sound in all this. */
  breather: {
    for: 1.6, level: -16, echo: 0.46, takes: 2,
    make(out, random) {
      air(out, random, { for: 0.9, gain: 0.8, shape: bell(0.3), pitch: arch(500, 1900, 1300, 0.4), q: 0.8, flutter: 0.4 })
      ring(out, random, { at: 0.12, gain: 0.3, modes: modes(GLASS, about(random, 784, 0.01), 1.2, 0.7), beat: 0.004, bloom: 0.02 })
      ring(out, random, { at: 0.22, gain: 0.22, modes: modes(GLASS, about(random, 1175, 0.01), 1, 0.7), beat: 0.004, bloom: 0.02 })
      drops(out, random, 0.05, 1.1, 0.5, 38)
    },
  },
  /** Jaws of steel fall shut. */
  bite: {
    for: 1, level: -13.5, echo: 0.3, takes: 3,
    make(out, random) {
      air(out, random, { for: 0.09, gain: 0.8, shape: u => u * u, pitch: glide(500, 2400), q: 1 })
      crack(out, random, 0.085, 2.2, 0.012, 1500)
      crack(out, random, 0.104, 1.3, 0.008, 3000)
      thump(out, { at: 0.085, from: 240, to: 60, bend: 0.03, fall: 0.34, gain: 2.3, drive: 3 })
      ring(out, random, { at: 0.085, gain: 0.26, modes: modes(PLATE, about(random, 520, 0.08), 0.55, 0.5), beat: 0.012 })
      air(out, random, { at: 0.09, for: 0.3, gain: 0.8, shape: dying(6), pitch: glide(1500, 300), q: 0.8, flutter: 0.5 })
    },
  },
  /** One bolt out of a storm: shorter than thunder, there are many. */
  bolt: {
    for: 1.5, level: -13.5, echo: 0.4, takes: 4,
    make(out, random) {
      crack(out, random, 0, 2.4, 0.016, about(random, 1900, 0.2))
      crumbs(out, random, { for: 0.22, gain: 1.3, rate: glide(1000, 180), hz: [900, 6800], fall: [0.002, 0.007], dry: 0.9 })
      zap(out, { for: 0.2, gain: 0.4, shape: dying(6), pitch: glide(about(random, 2600, 0.15), 170, 0.5), ratio: 0.5, bend: 5 })
      thump(out, { from: about(random, 150, 0.1), to: 42, bend: 0.05, fall: 0.5, gain: 2, drive: 3 })
      air(out, random, { at: 0.05, for: 1.35, gain: 0.8, shape: dying(4.4, 0.06), pitch: glide(560, 90), q: 0.6, pass: 'low', flutter: 0.9 })
    },
  },
  /** A wall of water that runs outwards over the stones. */
  surf: {
    for: 2.8, level: -15, echo: 0.32, takes: 2,
    make(out, random) {
      const swell = bell(0.24, 0.8)
      air(out, random, { for: 2.7, gain: 1, shape: swell, pitch: arch(360, about(random, 900, 0.1), 300, 0.28), q: 0.5, flutter: 0.6 })
      air(out, random, { for: 2.7, gain: 0.55, shape: bell(0.34, 0.8), pitch: arch(2600, 4600, 2200, 0.4), q: 0.5, flutter: 0.75 })
      air(out, random, { for: 2.7, gain: 0.9, shape: swell, pitch: steady(88), q: 0.8, pass: 'low', flutter: 0.4 })
      drops(out, random, 0.4, 2, 0.4, 70)
    },
  },
  /** Rows of coral that shoot out of the ground, one stem after the other. */
  coral: {
    for: 1.7, level: -13, echo: 0.34, takes: 2,
    make(out, random) {
      thump(out, { from: 104, to: 36, bend: 0.08, fall: 0.8, gain: 1.8, drive: 3 })
      for (let n = 0; n < 9; n += 1) {
        const at = n * 0.034 + between(random, 0, 0.014)
        const loud = 1 / (1 + n * 0.13)
        crack(out, random, at, 1.2 * loud, 0.01, between(random, 1300, 2900))
        ring(out, random, { at, gain: 0.17 * loud, modes: modes(SHELL, 330 * Math.pow(1.13, n) * between(random, 0.95, 1.05), 0.2, 0.5), beat: 0.01 })
        thump(out, { at, from: 230, to: 90, fall: 0.09, gain: 0.7 * loud, drive: 2 })
      }
      debris(out, random, 0.3, 1.2, 0.6)
    },
  },
  /** Small lights that are let go, each with a voice of its own. */
  lure: {
    for: 1.1, level: -18, echo: 0.46, takes: 4,
    make(out, random, take) {
      const hz = [587, 880, 698, 1047][take]
      ring(out, random, { gain: 0.4, modes: modes(GLASS, hz, 0.8, 0.8), beat: 0.006, bloom: 0.012 })
      zap(out, { for: 0.4, gain: 0.2, shape: bell(0.2), pitch: glide(hz / 2, hz, 0.7), ratio: 1.5, bend: 1.2 })
      air(out, random, { for: 0.4, gain: 0.5, shape: bell(0.18), pitch: glide(900, 2400), q: 1.4, flutter: 0.4 })
    },
  },
  /** The hero's great blade goes through armour. */
  hitCleave: {
    for: 0.95, level: -14.5, echo: 0.24, takes: 4,
    make(out, random) {
      crack(out, random, 0, 1.8, 0.01, 2700)
      air(out, random, { for: 0.2, gain: 1.1, shape: dying(6), pitch: glide(about(random, 4300, 0.12), 1200), q: 0.7 })
      thump(out, { from: about(random, 160, 0.1), to: 44, bend: 0.045, fall: 0.5, gain: 2.2, drive: 2.8 })
      ring(out, random, { gain: 0.1, modes: modes(PLATE, about(random, 980, 0.06), 0.8, 0.6), beat: 0.006 })
      air(out, random, { at: 0.02, for: 0.34, gain: 0.9, shape: dying(5, 0.05), pitch: glide(1000, 260), q: 1.1, flutter: 0.7 })
      crumbs(out, random, { at: 0.015, for: 0.3, gain: 0.5, rate: glide(200, 24), hz: [380, 2400], fall: [0.01, 0.04], dry: 0.5 })
    },
  },
  /** An anchor meets a shell. */
  hitAnchor: {
    for: 1.3, level: -13.5, echo: 0.28, takes: 4,
    make(out, random) {
      crack(out, random, 0, 1.8, 0.014, 1000)
      thump(out, { from: about(random, 148, 0.1), to: 38, bend: 0.055, fall: 0.7, gain: 2.6, drive: 3.2 })
      ring(out, random, { gain: 0.2, modes: modes(PLATE, about(random, 392, 0.05), 1, 0.6), beat: 0.007 })
      air(out, random, { for: 0.26, gain: 1, shape: dying(6.5), pitch: glide(1100, 240), q: 0.6 })
      crumbs(out, random, { at: 0.012, for: 0.5, gain: 0.7, rate: glide(170, 14), hz: [300, 2100], fall: [0.012, 0.05], dry: 0.5 })
    },
  },

  // --- Sounds that go on for as long as something lasts --------------------------------

  holding: {
    for: 1.3, level: -24, echo: 0.2, loop: 0.3,
    make(out, random) {
      zap(out, { for: 1.3, gain: 0.6, shape: steady(1), pitch: steady(148), ratio: 223 / 148, bend: 1.4 })
      zap(out, { for: 1.3, gain: 0.3, shape: steady(1), pitch: steady(296), ratio: 149 / 296, bend: 1 })
      air(out, random, { for: 1.3, gain: 0.36, shape: steady(1), pitch: steady(1500), q: 1.6, flutter: 0.6 })
    },
  },
  grinding: {
    for: 1.5, level: -18, echo: 0.24, loop: 0.3,
    make(out, random) {
      air(out, random, { for: 1.5, gain: 1, shape: u => 0.62 + 0.38 * Math.sin(u * Math.PI * 2 * 10), pitch: u => 720 + 260 * Math.sin(u * Math.PI * 2 * 10 + 0.7), q: 1.5, flutter: 0.3 })
      air(out, random, { for: 1.5, gain: 0.9, shape: u => 0.7 + 0.3 * Math.sin(u * Math.PI * 2 * 10 + 1), pitch: steady(120), q: 0.9, pass: 'low' })
      crumbs(out, random, { for: 1.5, gain: 0.9, rate: steady(130), hz: [1100, 5600], fall: [0.004, 0.03], dry: 0.45 })
    },
  },
  beam: {
    for: 1.7, level: -17, echo: 0.3, loop: 0.3,
    make(out, random) {
      zap(out, { for: 1.7, gain: 0.8, shape: steady(1), pitch: steady(110), ratio: 155 / 154, bend: 2.6 })
      zap(out, { for: 1.7, gain: 0.3, shape: steady(1), pitch: steady(923 / 1.4), ratio: 463 / 923, bend: 1.8 })
      air(out, random, { for: 1.7, gain: 0.6, shape: steady(1), pitch: steady(3200), q: 0.8, flutter: 0.5 })
      air(out, random, { for: 1.7, gain: 0.5, shape: steady(1), pitch: steady(170), q: 0.9, flutter: 0.4 })
    },
  },

  /** The dragon's breath: fire that sounds like a waterfall. */
  breath: {
    for: 1.9, level: -14, echo: 0.3, loop: 0.35,
    make(out, random) {
      air(out, random, { for: 1.9, gain: 1, shape: steady(1), pitch: steady(620), q: 0.4, flutter: 0.75 })
      air(out, random, { for: 1.9, gain: 0.55, shape: steady(1), pitch: steady(2900), q: 0.5, flutter: 0.6 })
      air(out, random, { for: 1.9, gain: 1, shape: steady(1), pitch: steady(120), q: 0.8, pass: 'low', flutter: 0.6 })
      crumbs(out, random, { for: 1.9, gain: 0.45, rate: steady(70), hz: [600, 3200], fall: [0.004, 0.02], dry: 0.7 })
    },
  },

  // --- Menus and the frame around the duel ---------------------------------------------

  uiMove: {
    for: 0.09, level: -39, echo: 0.04, takes: 2,
    make(out, random) {
      ring(out, random, { gain: 0.5, modes: [[about(random, 930, 0.02), 0.045, 1], [1690, 0.03, 0.4]], beat: 0 })
      air(out, random, { for: 0.03, gain: 0.3, shape: dying(6), pitch: steady(2600), q: 0.8 })
    },
  },
  uiPick: {
    for: 0.9, level: -27, echo: 0.3,
    make(out, random) {
      thump(out, { from: 190, to: 98, bend: 0.02, fall: 0.13, gain: 0.8 })
      ring(out, random, { gain: 0.3, modes: modes(BELL, 587.3, 0.75, 0.9), beat: 0.0018, bloom: 0.002 })
      air(out, random, { for: 0.2, gain: 0.2, shape: dying(6), pitch: steady(3000), q: 0.8 })
    },
  },
  uiBack: {
    for: 0.4, level: -31, echo: 0.2,
    make(out, random) {
      thump(out, { from: 150, to: 82, bend: 0.03, fall: 0.14, gain: 0.8 })
      ring(out, random, { gain: 0.18, modes: modes(BELL, 392, 0.34, 1), beat: 0.0018 })
      air(out, random, { for: 0.22, gain: 0.25, shape: bell(0.25), pitch: glide(1500, 500), q: 0.9 })
    },
  },
  uiOpen: {
    for: 1, level: -28, echo: 0.3,
    make(out, random) {
      air(out, random, { for: 0.5, gain: 0.8, shape: bell(0.4), pitch: arch(420, 1700, 700, 0.5), q: 0.7, flutter: 0.8 })
      crumbs(out, random, { for: 0.4, gain: 0.3, rate: steady(130), hz: [1800, 5600], fall: [0.003, 0.01], dry: 0.9 })
      thump(out, { at: 0.12, from: 110, to: 62, bend: 0.04, fall: 0.35, gain: 0.8 })
    },
  },
  uiDeny: {
    for: 0.36, level: -29, echo: 0.1,
    make(out, random) {
      for (const at of [0, 0.09]) {
        thump(out, { at, from: 170, to: 104, bend: 0.02, fall: 0.1, gain: 0.8, drive: 2 })
        ring(out, random, { at, gain: 0.12, modes: modes(SHELL, 310, 0.09, 0.6), beat: 0 })
      }
    },
  },
  lockOn: {
    for: 0.45, level: -29, echo: 0.18,
    make(out, random) {
      crack(out, random, 0, 0.5, 0.004, 3600)
      ring(out, random, { gain: 0.3, modes: modes(PLATE, 1760, 0.3, 0.8), beat: 0.003 })
      ring(out, random, { at: 0.055, gain: 0.2, modes: modes(PLATE, 2349, 0.24, 0.9), beat: 0.003 })
    },
  },
  /** A deep gong for the great words on the screen. */
  gong: {
    for: 6, level: -13, echo: 0.5,
    make(out, random) {
      thump(out, { from: 92, to: 36.7, bend: 0.1, fall: 2, gain: 1.8, drive: 2.2, attack: 0.004 })
      ring(out, random, { gain: 0.4, modes: modes(BELL, 146.8, 6, 0.2, 0.7), beat: 0.0022, bloom: 0.02 })
      ring(out, random, { gain: 0.26, modes: modes(PLATE, 218, 4.4, 0.25, 0.7), beat: 0.006, bloom: 0.12 })
      air(out, random, { for: 0.3, gain: 0.5, shape: dying(6), pitch: glide(1200, 260), q: 0.7 })
    },
  },
  /** Air that rushes towards the moment something happens. */
  riser: {
    for: 1.5, level: -19, echo: 0.36,
    make(out, random) {
      const climb = (u: number) => Math.pow(u, 2.6) * Math.min(1, (1 - u) * 30)
      air(out, random, { for: 1.5, gain: 1, shape: climb, pitch: glide(280, 3600, 1.4), q: 1, flutter: 0.3 })
      zap(out, { for: 1.5, gain: 0.3, shape: climb, pitch: glide(55, 146.8, 1.4), ratio: 1.503, bend: 2 })
    },
  },

  // --- The place itself -------------------------------------------------------------------

  sea: {
    for: 17, level: -30, echo: 0, loop: 3, wide: true,
    make(out, random) {
      const first = random()
      const wave = (turns: number, from: number, sharp: number) => (u: number) =>
        Math.pow(0.5 - 0.5 * Math.cos(Math.PI * 2 * (turns * u * (17 / 14) + from)), sharp)
      const near = wave(2, first * 0.2, 2.2)
      const far = wave(3, 0.4 + first * 0.2, 1.4)
      air(out, random, { for: 17, gain: 1, shape: u => 0.16 + 0.84 * near(u), pitch: u => 260 + 640 * near(u), q: 0.45, flutter: 0.25 })
      air(out, random, { for: 17, gain: 0.55, shape: u => 0.1 + 0.9 * far(u), pitch: u => 900 + 1700 * far(u), q: 0.5, flutter: 0.3 })
      air(out, random, { for: 17, gain: 0.9, shape: u => 0.4 + 0.6 * near(u), pitch: steady(120), q: 0.7, pass: 'low' })
    },
  },
  wind: {
    for: 15, level: -32, echo: 0, loop: 3, wide: true,
    make(out, random) {
      const gust = (from: number) => (u: number) => {
        const x = Math.PI * 2 * u * (15 / 12)
        return 0.5 + 0.28 * Math.sin(x + from) + 0.22 * Math.sin(2 * x + from * 2.3)
      }
      const a = gust(random() * 6)
      const b = gust(random() * 6)
      air(out, random, { for: 15, gain: 1, shape: u => 0.25 + 0.75 * a(u), pitch: u => 260 + 260 * a(u), q: 0.8, flutter: 0.3 })
      air(out, random, { for: 15, gain: 0.32, shape: u => b(u) * b(u), pitch: u => 620 + 520 * b(u), q: 9, flutter: 0.2 })
      air(out, random, { for: 15, gain: 0.5, shape: u => 0.4 + 0.6 * b(u), pitch: steady(90), q: 0.7, pass: 'low', flutter: 0.4 })
    },
  },
  storm: {
    for: 15, level: -26, echo: 0, loop: 3, wide: true,
    make(out, random) {
      const x = (u: number) => Math.PI * 2 * u * (15 / 12)
      const from = random() * 6
      const gust = (u: number) => 0.55 + 0.27 * Math.sin(2 * x(u) + from) + 0.18 * Math.sin(3 * x(u) + from * 1.7)
      air(out, random, { for: 15, gain: 1, shape: u => 0.35 + 0.65 * gust(u), pitch: u => 300 + 520 * gust(u), q: 0.7, flutter: 0.45 })
      air(out, random, { for: 15, gain: 0.36, shape: u => gust(u) * gust(u), pitch: u => 800 + 1000 * gust(u), q: 7, flutter: 0.3 })
      air(out, random, { for: 15, gain: 1.1, shape: u => 0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(x(u) + from), 3), pitch: steady(75), q: 0.8, pass: 'low', flutter: 0.9 })
    },
  },
} satisfies Record<string, Recipe>

export type SoundName = keyof typeof RECIPES

/** Drops that fall back into water: small bubbles that chirp upwards. */
function drops(out: Wave, random: Random, at: number, seconds: number, gain: number, perSecond: number) {
  let t = 0
  while (t < seconds) {
    t += -Math.log(1 - random() * 0.999) / perSecond
    if (t >= seconds) break
    const hz = 500 * Math.pow(6, random())
    zap(out, { at: at + t, for: between(random, 0.014, 0.05), gain: gain * Math.pow(random(), 1.8), shape: bell(0.18), pitch: glide(hz, hz * between(random, 1.15, 1.9)), ratio: 1, bend: 0 })
  }
}

export interface Take {
  readonly rate: number
  readonly sides: readonly Wave[]
}

/** One take of a sound, ready to play. */
export function render(name: SoundName, take: number): Take {
  const recipe: Recipe = RECIPES[name]
  const names = Object.keys(RECIPES)
  const sides: Wave[] = []
  for (let side = 0; side < (recipe.wide ? 2 : 1); side += 1) {
    const random = seeded(names.indexOf(name) * 131 + take * 17 + side * 7)
    let out = blank(recipe.for)
    recipe.make(out, random, take)
    if (recipe.loop) {
      out = looped(out, recipe.loop)
      settle(out, recipe.level)
    } else {
      finish(out, recipe.level)
    }
    sides.push(recipe.wide ? halved(out) : out)
  }
  return { rate: recipe.wide ? RATE / 2 : RATE, sides }
}
