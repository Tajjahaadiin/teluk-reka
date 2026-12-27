import type { Instrument } from './instruments.ts'

/**
 * The music as notes on paper: every territory has its own harmony, key, pace
 * and leading voice, and the second phase of a boss drives the same piece to the
 * edge. Sixteen steps make a bar; the player asks step by step what sounds.
 */

export interface Cue {
  readonly on: Instrument
  readonly midi?: number
  /** Half steps by which a drum is tuned up or down. */
  readonly tune?: number
  /** Length in steps, for notes that are held. */
  readonly for?: number
  readonly loud: number
  readonly pan?: number
  /** Overtones above this pitch are muted; soft players sound dull. */
  readonly bright?: number
  /** Seconds in which a held note swells and fades. */
  readonly rise?: number
  readonly fall?: number
  /** Bows that move back and forth, in beats per second. */
  readonly shiver?: number
  /** Steps it comes after the beat. */
  readonly late?: number
}

export interface Piece {
  /** Seconds of one step. */
  readonly pace: number
  readonly steps: number
  /** Played once instead of round and round. */
  readonly once?: boolean
  play(step: number, lap: number): Cue[]
}

const BAR = 16
type Chord = readonly [number, number, number, number]
/** Step, length and pitch. */
type Line = readonly (readonly [number, number, number])[]

interface Harmony {
  readonly chords: readonly Chord[]
  readonly line: Line
}

const HARMONIES: readonly Harmony[] = [
  // The shore: a minor hymn that leans on the note above its home.
  {
    chords: [
      [38, 50, 53, 57], [34, 50, 53, 58], [31, 50, 55, 58], [33, 49, 55, 57],
      [38, 50, 53, 62], [39, 46, 55, 63], [34, 50, 55, 62], [33, 52, 57, 61],
    ],
    line: [
      [0, 12, 50], [12, 4, 52], [16, 16, 53], [32, 12, 55], [44, 4, 53], [48, 16, 52],
      [64, 12, 57], [76, 4, 58], [80, 16, 55], [96, 8, 58], [104, 8, 57], [112, 8, 57], [120, 8, 61],
    ],
  },
  // The lament: the bass walks down in half steps while the melody climbs.
  {
    chords: [
      [38, 57, 62, 65], [37, 57, 61, 64], [36, 57, 60, 65], [35, 55, 62, 67],
      [34, 55, 62, 67], [33, 55, 61, 64], [39, 55, 58, 63], [33, 52, 57, 61],
    ],
    line: [
      [0, 8, 65], [8, 8, 69], [16, 12, 67], [28, 4, 64], [32, 8, 69], [40, 8, 72], [48, 12, 71], [60, 4, 67],
      [64, 8, 70], [72, 8, 74], [80, 12, 73], [92, 4, 69], [96, 8, 70], [104, 8, 67], [112, 8, 69], [120, 8, 73],
    ],
  },
  // The fortress: two chords that do not belong together.
  {
    chords: [
      [38, 45, 53, 57], [38, 45, 53, 57], [34, 46, 53, 61], [37, 46, 53, 58],
      [31, 46, 50, 58], [39, 46, 55, 58], [33, 45, 52, 61], [33, 45, 49, 57],
    ],
    line: [
      [0, 6, 50], [6, 2, 50], [8, 8, 53], [16, 16, 45], [32, 6, 49], [38, 2, 49], [40, 8, 53], [48, 16, 46],
      [64, 6, 50], [70, 2, 50], [72, 8, 55], [80, 8, 51], [88, 8, 55], [96, 8, 52], [104, 8, 49], [112, 16, 45],
    ],
  },
  // The abyss: everything circles around one low note.
  {
    chords: [
      [38, 50, 53, 57], [38, 51, 55, 58], [38, 50, 53, 57], [36, 51, 55, 60],
      [34, 49, 53, 58], [33, 50, 53, 57], [39, 51, 55, 58], [33, 49, 52, 57],
    ],
    line: [
      [0, 12, 57], [12, 4, 58], [16, 8, 58], [24, 8, 55], [32, 12, 57], [44, 4, 53], [48, 8, 63], [56, 8, 60],
      [64, 12, 61], [76, 4, 58], [80, 8, 57], [88, 8, 62], [96, 8, 63], [104, 8, 67], [112, 8, 64], [120, 8, 61],
    ],
  },
  // The hunter: two notes next to each other that come closer and closer.
  {
    chords: [
      [38, 50, 53, 57], [38, 50, 53, 57], [39, 51, 55, 58], [38, 50, 53, 57],
      [31, 50, 55, 58], [32, 51, 56, 60], [33, 52, 55, 58], [33, 49, 52, 57],
    ],
    line: [
      [0, 6, 50], [6, 2, 51], [8, 8, 50], [16, 6, 53], [22, 2, 51], [24, 8, 50], [32, 12, 55], [44, 4, 58], [48, 16, 57],
      [64, 6, 58], [70, 2, 57], [72, 8, 55], [80, 6, 60], [86, 2, 58], [88, 8, 56], [96, 12, 58], [108, 4, 55], [112, 8, 57], [120, 8, 61],
    ],
  },
  // The storm: chords that have no business following each other, like flashes in the dark.
  {
    chords: [
      [38, 57, 62, 65], [34, 58, 61, 65], [42, 57, 61, 66], [38, 57, 62, 65],
      [31, 58, 62, 67], [39, 58, 63, 67], [33, 55, 61, 64], [33, 57, 61, 64],
    ],
    line: [
      [0, 12, 69], [12, 4, 65], [16, 12, 70], [28, 4, 65], [32, 12, 69], [44, 4, 66], [48, 16, 65],
      [64, 8, 70], [72, 8, 74], [80, 12, 75], [92, 4, 70], [96, 8, 73], [104, 8, 70], [112, 16, 69],
    ],
  },
  // The lantern: a lullaby, sung by something that is not a mother.
  {
    chords: [
      [38, 53, 57, 62], [38, 55, 58, 62], [38, 53, 57, 62], [37, 55, 57, 64],
      [34, 53, 58, 62], [41, 53, 57, 60], [39, 55, 58, 63], [33, 52, 57, 61],
    ],
    line: [
      [0, 8, 62], [8, 4, 65], [12, 4, 64], [16, 12, 62], [28, 4, 58], [32, 8, 57], [40, 4, 62], [44, 4, 65], [48, 16, 64],
      [64, 8, 65], [72, 4, 62], [76, 4, 58], [80, 16, 60], [96, 8, 63], [104, 8, 58], [112, 8, 57], [120, 8, 61],
    ],
  },
  // The knight: a proud call that never quite reaches the major.
  {
    chords: [
      [38, 50, 57, 62], [36, 52, 55, 60], [34, 53, 58, 62], [36, 55, 60, 64],
      [31, 55, 58, 62], [41, 53, 57, 62], [39, 55, 58, 63], [33, 52, 57, 61],
    ],
    line: [
      [0, 6, 50], [6, 2, 53], [8, 8, 57], [16, 6, 55], [22, 2, 52], [24, 8, 48], [32, 6, 53], [38, 2, 55], [40, 8, 58], [48, 12, 60], [60, 4, 57],
      [64, 6, 58], [70, 2, 57], [72, 8, 55], [80, 8, 57], [88, 8, 53], [96, 6, 55], [102, 2, 53], [104, 8, 51], [112, 8, 52], [120, 8, 61],
    ],
  },
  // The ocean: the hymn of the shore again, grown wide and terrible.
  {
    chords: [
      [38, 53, 57, 62], [34, 53, 58, 65], [31, 55, 58, 67], [39, 55, 58, 67],
      [41, 57, 60, 65], [36, 55, 60, 64], [32, 56, 60, 63], [33, 57, 61, 64],
    ],
    line: [
      [0, 12, 62], [12, 4, 64], [16, 8, 65], [24, 8, 70], [32, 12, 69], [44, 4, 67], [48, 16, 67],
      [64, 8, 69], [72, 8, 72], [80, 12, 72], [92, 4, 67], [96, 8, 68], [104, 8, 72], [112, 8, 73], [120, 8, 69],
    ],
  },
  // The first diver: a sailor's song whose last line nobody remembers.
  {
    chords: [
      [38, 53, 57, 62], [38, 53, 58, 62], [31, 55, 58, 62], [37, 55, 57, 64],
      [41, 53, 57, 62], [39, 55, 58, 63], [34, 53, 58, 65], [33, 55, 61, 64],
    ],
    line: [
      [0, 6, 57], [6, 2, 57], [8, 4, 62], [12, 4, 60], [16, 12, 58], [28, 4, 57], [32, 6, 55], [38, 2, 55], [40, 4, 58], [44, 4, 57], [48, 16, 52],
      [64, 6, 53], [70, 2, 55], [72, 4, 57], [76, 4, 60], [80, 12, 58], [92, 4, 55], [96, 8, 53], [104, 8, 58], [112, 8, 57], [120, 8, 61],
    ],
  },
  // His second life: the same song, and now the sea sings it.
  {
    chords: [
      [38, 57, 62, 65], [32, 56, 60, 65], [31, 58, 62, 67], [37, 57, 61, 64],
      [34, 58, 62, 65], [40, 55, 58, 64], [39, 58, 63, 67], [33, 57, 61, 64],
    ],
    line: [
      [0, 6, 69], [6, 2, 69], [8, 4, 74], [12, 4, 72], [16, 12, 72], [28, 4, 68], [32, 6, 70], [38, 2, 70], [40, 8, 74], [48, 16, 73],
      [64, 6, 74], [70, 2, 72], [72, 8, 70], [80, 12, 76], [92, 4, 70], [96, 8, 75], [104, 8, 70], [112, 8, 73], [120, 8, 69],
    ],
  },
]

/** Rest between the notes of a pulse. */
const _ = -1
interface Gait {
  /** Which voice of the chord the low strings strike. */
  readonly calm: readonly number[]
  readonly wild: readonly number[]
  /** Loudness of the great drum on every step. */
  readonly drum: readonly number[]
  readonly wildDrum: readonly number[]
  readonly iron: readonly number[]
}

const GAITS = {
  march: {
    calm: [0, _, _, 0, _, _, 0, _, 0, _, _, 2, _, _, 1, _],
    wild: [0, 0, 3, 0, 1, 0, 0, 3, 0, 0, 2, 0, 1, 0, 2, 1],
    drum: [1, 0, 0, 0, 0, 0, 0.55, 0, 0, 0, 0.7, 0, 0, 0, 0, 0],
    wildDrum: [1, 0, 0, 0.55, 0, 0, 0.8, 0, 0.7, 0, 0, 0.7, 0, 0, 0.6, 0],
    iron: [0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0, 0, 0, 0.7, 0, 0, 0],
  },
  chase: {
    calm: [0, _, 0, 0, _, 0, 2, _, 0, _, 0, 0, _, 1, 2, _],
    wild: [0, 0, 1, 0, 0, 2, 0, 0, 1, 0, 0, 2, 0, 1, 3, 2],
    drum: [1, 0, 0, 0.45, 0, 0, 0, 0, 0.8, 0, 0, 0.45, 0, 0, 0.4, 0],
    wildDrum: [1, 0, 0.4, 0.6, 0, 0.4, 0.7, 0, 0.9, 0, 0.4, 0.6, 0, 0.7, 0.5, 0.5],
    iron: [0, 0, 0, 0, 0.45, 0, 0, 0, 0, 0, 0, 0, 0.6, 0, 0, 0.3],
  },
  giant: {
    calm: [0, _, _, _, 0, _, _, _, 0, _, _, _, 1, _, 2, _],
    wild: [0, _, 0, 0, 1, _, 0, 0, 0, _, 0, 2, 1, 2, 3, 1],
    drum: [1, 0, 0, 0, 0, 0, 0, 0, 0.9, 0, 0, 0, 0, 0, 0.5, 0],
    wildDrum: [1, 0, 0, 0, 0.7, 0, 0.6, 0, 1, 0, 0, 0.6, 0.7, 0, 0.8, 0],
    iron: [0, 0, 0, 0, 0.8, 0, 0, 0, 0, 0, 0, 0, 0.8, 0, 0, 0],
  },
  // Steps in the sand that hurry whenever nobody listens.
  hunt: {
    calm: [0, 1, _, _, 0, 1, _, _, 0, 1, _, 0, 1, _, 0, 1],
    wild: [0, 1, 0, 1, 0, 1, 0, 2, 0, 1, 0, 1, 0, 2, 3, 2],
    drum: [1, 0.4, 0, 0, 0, 0, 0, 0, 0.75, 0.4, 0, 0, 0, 0, 0, 0],
    wildDrum: [1, 0.5, 0, 0, 0.7, 0.45, 0, 0, 1, 0.5, 0, 0.6, 0, 0.6, 0.7, 0.8],
    iron: [0, 0, 0, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0, 0, 0, 0.7],
  },
  // Three, three, two: a knight in the saddle.
  ride: {
    calm: [0, _, 1, 0, _, 2, 0, 1, 0, _, 1, 0, _, 2, 1, 2],
    wild: [0, 1, 2, 0, 1, 2, 0, 3, 0, 1, 2, 0, 2, 3, 2, 1],
    drum: [1, 0, 0, 0.6, 0, 0, 0.7, 0, 0.9, 0, 0, 0.6, 0, 0, 0.5, 0],
    wildDrum: [1, 0, 0.4, 0.8, 0, 0.4, 0.9, 0.4, 1, 0, 0.4, 0.8, 0, 0.5, 0.8, 0.6],
    iron: [0.6, 0, 0, 0, 0, 0, 0.45, 0, 0, 0, 0, 0.5, 0, 0, 0.6, 0],
  },
  // Blow, blow, and one that lets you wait.
  duel: {
    calm: [0, _, 0, _, _, 1, _, 0, 0, _, 2, _, _, 0, 1, _],
    wild: [0, 0, 2, 0, 1, 0, 3, 0, 0, 1, 2, 0, 0, 3, 2, 1],
    drum: [1, 0, 0.6, 0, 0, 0, 0, 0.8, 0, 0, 0.5, 0, 0, 0, 0, 0],
    wildDrum: [1, 0, 0.7, 0, 0.5, 0, 0, 0.9, 0.4, 0, 0.8, 0, 0, 0.7, 0.5, 0.6],
    iron: [0, 0, 0, 0, 0, 0, 0, 0.6, 0, 0, 0, 0, 0, 0, 0.8, 0],
  },
} satisfies Record<string, Gait>

interface Score {
  readonly harmony: number
  /** Half steps away from D. */
  readonly key: number
  /** Beats per minute. */
  readonly tempo: number
  readonly gait: keyof typeof GAITS
  readonly lead: 'horns' | 'strings' | 'choir'
  /** A harp glitters above it, like light in deep water. */
  readonly glitter?: boolean
}

/** The seven rulers; their overclocked shadows play the same music, lower and faster. */
const SCORES: readonly Score[] = [
  { harmony: 0, key: 0, tempo: 84, gait: 'march', lead: 'horns' },
  { harmony: 1, key: 2, tempo: 96, gait: 'chase', lead: 'strings' },
  { harmony: 2, key: -2, tempo: 74, gait: 'giant', lead: 'horns' },
  { harmony: 3, key: 3, tempo: 82, gait: 'march', lead: 'choir' },
  { harmony: 2, key: -4, tempo: 70, gait: 'giant', lead: 'choir' },
  { harmony: 1, key: -3, tempo: 100, gait: 'chase', lead: 'strings' },
  { harmony: 3, key: 0, tempo: 78, gait: 'giant', lead: 'choir' },
]
/** The rulers of the deep, who cast no shadow. */
const DEEP_SCORES: readonly Score[] = [
  { harmony: 4, key: 1, tempo: 92, gait: 'hunt', lead: 'horns' },
  { harmony: 5, key: -1, tempo: 104, gait: 'chase', lead: 'strings', glitter: true },
  { harmony: 6, key: -3, tempo: 68, gait: 'giant', lead: 'choir', glitter: true },
  { harmony: 7, key: 2, tempo: 106, gait: 'ride', lead: 'horns' },
  { harmony: 8, key: -2, tempo: 88, gait: 'march', lead: 'choir' },
  // The first of them all, and what he becomes when he may not die.
  { harmony: 9, key: 0, tempo: 98, gait: 'duel', lead: 'horns' },
  { harmony: 10, key: 0, tempo: 102, gait: 'duel', lead: 'choir', glitter: true },
]
const RAGE_TEMPO = 1.12
const WILD_TEMPO = 1.14

/** How strongly each group plays, lap by lap. */
interface Forces {
  readonly choir: number
  readonly lead: number
  readonly high: number
  readonly drums: number
  readonly pulse: number
}
const CALM: readonly Forces[] = [
  { choir: 0.4, lead: 0, high: 0, drums: 0.85, pulse: 0.85 },
  { choir: 0.85, lead: 0.9, high: 0, drums: 0.9, pulse: 0.9 },
  { choir: 0.3, lead: 0, high: 0.8, drums: 0.55, pulse: 1 },
  { choir: 1, lead: 1, high: 0.6, drums: 1, pulse: 1 },
]
const WILD: readonly Forces[] = [
  { choir: 1, lead: 0.9, high: 0.8, drums: 1, pulse: 1 },
  { choir: 1, lead: 1, high: 1, drums: 1, pulse: 1 },
  { choir: 0.55, lead: 0, high: 1, drums: 0.6, pulse: 1 },
  { choir: 1, lead: 1, high: 1, drums: 1, pulse: 1 },
]

const SEATS = [-0.45, -0.15, 0.2, 0.5]
/** Moves a note by octaves until it lies just above `low`. */
const near = (midi: number, low: number) => low + ((((midi - low) % 12) + 12) % 12)

function scoreOf(map: number) {
  const index = Math.max(0, Math.trunc(map) || 0)
  const deep = index - SCORES.length * 2
  if (deep >= 0) return { ...DEEP_SCORES[deep % DEEP_SCORES.length], rage: false }
  const score = SCORES[index % SCORES.length]
  const rage = index >= SCORES.length
  return { ...score, rage, key: score.key - (rage ? 1 : 0), tempo: score.tempo * (rage ? RAGE_TEMPO : 1) }
}

/** The fight itself. */
export function duelPiece(map: number, phase: 1 | 2): Piece {
  const { harmony, key, tempo, gait, lead, glitter, rage } = scoreOf(map)
  const { chords, line } = HARMONIES[harmony]
  const wild = phase === 2
  const { calm, wild: rush, drum, wildDrum, iron } = GAITS[gait]
  const pulse = wild || rage ? rush : calm
  const drums = wild ? wildDrum : drum
  const pace = 15 / (tempo * (wild ? WILD_TEMPO : 1))
  const steps = chords.length * BAR
  const surgeAt = steps - Math.round(2.35 / pace)

  return {
    pace,
    steps,
    play(step, lap) {
      const bar = Math.floor(step / BAR)
      const at = step % BAR
      const chord = chords[bar].map(midi => midi + key)
      const force = wild ? WILD[lap % WILD.length] : lap === 0 && !rage ? CALM[0] : CALM[1 + ((lap + (rage ? 0 : -1)) % 3)]
      const cues: Cue[] = []

      if (at === 0) {
        // The floor everything stands on.
        cues.push({ on: 'strings', midi: chord[0], for: BAR, loud: 0.5, bright: wild ? 1000 : 700, rise: 0.12, fall: 0.5 })
        if (wild) cues.push({ on: 'horns', midi: chord[0] + 12, for: BAR * 0.8, loud: 0.3, bright: 700, rise: 0.05, fall: 0.5 })
        const sing = lap === 0 && !wild && !rage && bar < 4 ? 0 : force.choir
        if (sing > 0) {
          chord.forEach((midi, voice) => {
            if (voice === 0) midi = near(midi, 38)
            cues.push({ on: 'choir', midi, for: BAR, loud: sing * (voice === 3 ? 0.5 : 0.38), pan: SEATS[voice], bright: wild ? 5200 : 2400, rise: wild ? 0.14 : 0.4, fall: 0.8 })
          })
          if (wild) cues.push({ on: 'choir', midi: chord[3] + 12, for: BAR, loud: sing * 0.3, pan: 0.1, bright: 5600, rise: 0.2, fall: 0.8 })
        }
        if (force.high > 0) {
          cues.push({ on: 'strings', midi: near(chord[3], 62), for: BAR, loud: force.high * (wild ? 0.34 : 0.26), pan: -0.4, bright: 4600, rise: 0.5, fall: 0.6, shiver: wild ? 13 : 0 })
          cues.push({ on: 'strings', midi: near(chord[2], 60), for: BAR, loud: force.high * 0.2, pan: 0.4, bright: 4200, rise: 0.6, fall: 0.6, shiver: wild ? 12 : 0 })
        }
      }

      if (force.lead > 0) {
        for (const [from, length, midi] of line) {
          if (from !== step) continue
          const low = lead === 'horns' || midi < 60
          cues.push({ on: lead, midi: midi + key, for: length, loud: force.lead * (lead === 'choir' ? 0.62 : 0.66), pan: low ? 0.12 : -0.12, bright: wild ? 4800 : 2900, rise: 0.07, fall: 0.3 })
          if (lead !== 'horns') cues.push({ on: 'horns', midi: near(midi + key, 46), for: length, loud: force.lead * 0.36, pan: 0.25, bright: 1300, rise: 0.06, fall: 0.3 })
          if (wild) cues.push({ on: 'horns', midi: near(midi + key, 38), for: length, loud: force.lead * 0.42, pan: 0.2, bright: 1500, rise: 0.04, fall: 0.25 })
        }
      }

      // Up through the chord and down again, one octave above everything else.
      if (glitter && force.lead + force.high > 0 && at % 2 === 0) {
        const place = [1, 2, 3, 4, 3, 2, 4, 3][(at / 2 + bar * 3) % 8]
        const midi = near(place === 4 ? chord[1] + 12 : chord[place], 56 + place * 3)
        cues.push({ on: 'harp', midi, loud: (wild ? 0.5 : 0.42) - 0.08 * (at % 4 ? 1 : 0), pan: -0.5 + place * 0.25, late: 0.04 })
      }

      const voice = pulse[at]
      if (voice >= 0) {
        const strong = at === 0 || drums[at] > 0
        const midi = voice === 0 ? near(chord[0], 36) : near(chord[voice], near(chord[0], 36))
        const loud = force.pulse * (strong ? 1.25 : 0.75)
        cues.push({ on: 'strings', midi, for: 0.7, loud, pan: at & 1 ? 0.22 : -0.22, bright: strong ? 5200 : 3000, rise: 0.006, fall: 0.11 })
        if (strong) cues.push({ on: 'strings', midi: midi - 12, for: 0.8, loud: loud * 0.8, bright: 2200, rise: 0.006, fall: 0.14 })
      }

      const hit = drums[at] * force.drums
      if (hit > 0) cues.push({ on: 'taiko', tune: key, loud: hit, pan: at % 6 === 0 ? -0.12 : 0.12 })
      if (wild && !hit && at & 1) cues.push({ on: 'tom', tune: key, loud: 0.22 * force.drums, pan: 0.3 })
      if ((wild || gait === 'giant') && iron[at] > 0) cues.push({ on: 'anvil', tune: key, loud: iron[at] * force.drums * (wild ? 0.7 : 0.4), pan: 0.35 })
      if (!wild && gait !== 'giant' && at % 4 === 2) cues.push({ on: 'rim', loud: 0.4 * force.drums, pan: -0.35 })
      // Every fourth bar rolls over into the next.
      if (bar % 4 === 3 && at >= 10) cues.push({ on: 'tom', tune: key, loud: (0.3 + (at - 10) * 0.1) * force.drums, pan: 0.4 - (at - 10) * 0.16 })
      if (step === 0) cues.push({ on: 'crash', loud: wild ? 0.9 : 0.6 })
      if (step === surgeAt) cues.push({ on: 'surge', loud: 0.8 })
      return cues
    },
  }
}

const DAWN: readonly Chord[] = [
  [38, 57, 62, 65], [34, 57, 62, 65], [31, 58, 62, 65], [33, 57, 62, 64],
  [41, 57, 60, 65], [40, 55, 60, 64], [34, 58, 62, 65], [33, 57, 61, 64],
]
const DAWN_LINE: Line = [
  [64, 12, 69], [76, 4, 72], [80, 16, 67], [96, 8, 65], [104, 8, 62], [112, 8, 64], [120, 8, 61],
]
const PLUCK = [0, 1, 2, 3, 2, 3, 1, 2]

/** Title and wardrobe, and what remains when a duel is over: a harp and a far choir. */
export function calmPiece(map: number | null): Piece {
  const key = map === null ? 0 : scoreOf(map).key
  return {
    pace: 15 / 58,
    steps: DAWN.length * BAR,
    play(step, lap) {
      const bar = Math.floor(step / BAR)
      const at = step % BAR
      const chord = DAWN[bar].map(midi => midi + key)
      const cues: Cue[] = []
      if (at === 0) {
        cues.push({ on: 'strings', midi: chord[0], for: BAR, loud: 0.36, bright: 480, rise: 0.9, fall: 1.4 })
        if (bar === 0) cues.push({ on: 'toll', midi: 50 + key, loud: 0.55 })
        if (lap > 0 || bar >= 2) {
          for (const voice of [1, 2, 3]) {
            cues.push({ on: 'choir', midi: chord[voice], for: BAR, loud: 0.3, pan: SEATS[voice], bright: 1050, rise: 1.3, fall: 1.7 })
          }
        }
      }
      if (at % 2 === 0) {
        const voice = PLUCK[at / 2]
        const midi = voice === 0 ? near(chord[0], 45) : chord[voice]
        cues.push({ on: 'harp', midi, loud: at === 0 ? 0.6 : 0.36 + 0.08 * (voice % 2), pan: -0.3 + voice * 0.18, late: at === 0 ? 0 : 0.05 })
        if (at === 8 && bar % 2 === 1) cues.push({ on: 'harp', midi: chord[3] + 12, loud: 0.26, pan: 0.45, late: 0.1 })
      }
      if (lap % 2 === 1) {
        for (const [from, length, midi] of DAWN_LINE) {
          if (from === step) cues.push({ on: 'strings', midi: midi + key, for: length, loud: 0.32, pan: -0.25, bright: 2400, rise: 0.35, fall: 0.7 })
        }
      }
      return cues
    },
  }
}

/** One group of notes at one moment of a piece that is played once. */
const swell = (chord: readonly number[], length: number, loud: number, bright: number, rise: number, fall: number): Cue[] =>
  chord.flatMap((midi, voice) => [
    { on: 'choir' as const, midi: Math.max(38, midi), for: length, loud, pan: SEATS[voice % 4], bright, rise, fall },
    { on: 'strings' as const, midi, for: length, loud: loud * 0.7, pan: -SEATS[voice % 4], bright: bright * 0.8, rise, fall },
  ])

/** The boss shows itself: a held breath that leads into the fight. */
export function arrivalPiece(map: number): Piece {
  const { key } = scoreOf(map)
  return {
    pace: 0.12,
    steps: 32,
    once: true,
    play(step) {
      if (step === 0) {
        return [
          { on: 'strings', midi: 38 + key, for: 30, loud: 0.7, bright: 700, rise: 0.8, fall: 0.6 },
          { on: 'strings', midi: 26 + key, for: 30, loud: 0.6, bright: 420, rise: 0.8, fall: 0.6 },
          { on: 'choir', midi: 45 + key, for: 30, loud: 0.4, bright: 1200, rise: 2, fall: 0.6, pan: -0.3 },
        ]
      }
      if (step === 9) {
        return [
          { on: 'taiko', tune: key, loud: 1 },
          { on: 'horns', midi: 38 + key, for: 16, loud: 0.8, bright: 1500, rise: 0.05, fall: 0.9 },
          { on: 'horns', midi: 45 + key, for: 16, loud: 0.6, bright: 1300, rise: 0.05, fall: 0.9, pan: 0.3 },
          { on: 'choir', midi: 51 + key, for: 22, loud: 0.42, bright: 1700, rise: 1.1, fall: 0.6, pan: 0.3 },
        ]
      }
      if (step === 12) return [{ on: 'surge', loud: 0.9 }]
      if (step >= 24 && step % 2 === 0) return [{ on: 'taiko', tune: key, loud: 0.3 + (step - 24) * 0.08 }]
      return []
    },
  }
}

/** He lies still. Then something under the armour begins to beat. */
export function hushPiece(map: number): Piece {
  const { key } = scoreOf(map)
  return {
    pace: 0.13,
    steps: 64,
    once: true,
    play(step) {
      const cues: Cue[] = []
      if (step === 1) cues.push({ on: 'strings', midi: 38 + key, for: 60, loud: 0.4, bright: 420, rise: 0.8, fall: 0.8 }, { on: 'strings', midi: 62 + key, for: 60, loud: 0.16, bright: 3600, rise: 1.2, fall: 0.8, shiver: 11 })
      if (step >= 2 && step % 6 === 2) cues.push({ on: 'taiko', tune: key - 2, loud: Math.min(0.9, 0.3 + step * 0.03) })
      if (step >= 2 && step % 6 === 4) cues.push({ on: 'taiko', tune: key - 4, loud: Math.min(0.6, 0.2 + step * 0.02) })
      return cues
    },
  }
}

/** A ruler falls: three great chords that end in major, for once. */
export function felledPiece(map: number): Piece {
  const { key } = scoreOf(map)
  const chords = [[34, 53, 58, 62], [36, 55, 60, 64], [38, 57, 62, 66]].map(chord => chord.map(midi => midi + key))
  return {
    pace: 0.16,
    steps: 76,
    once: true,
    play(step) {
      if (step === 2) return [...swell(chords[0], 13, 0.6, 2200, 0.5, 0.6), { on: 'horns', midi: chords[0][0] + 12, for: 13, loud: 0.5, bright: 1500, rise: 0.2, fall: 0.5 }]
      if (step === 16) return [...swell(chords[1], 13, 0.7, 2800, 0.25, 0.6), { on: 'horns', midi: chords[1][0] + 12, for: 13, loud: 0.6, bright: 1800, rise: 0.12, fall: 0.5 }]
      if (step === 20) return [{ on: 'surge', loud: 0.8 }]
      if (step === 30) {
        return [
          ...swell(chords[2], 26, 0.85, 3600, 0.12, 3.6),
          { on: 'choir', midi: chords[2][3] + 8, for: 26, loud: 0.42, bright: 4200, rise: 0.4, fall: 3.6 },
          { on: 'horns', midi: chords[2][0] + 12, for: 24, loud: 0.8, bright: 2200, rise: 0.05, fall: 3 },
          { on: 'horns', midi: chords[2][1], for: 24, loud: 0.6, bright: 2200, rise: 0.05, fall: 3, pan: 0.3 },
          { on: 'taiko', tune: key, loud: 1 },
          { on: 'crash', loud: 0.8 },
          { on: 'toll', midi: 50 + key, loud: 1 },
        ]
      }
      // Gold that runs up the strings of the harp.
      const run = step - 34
      if (run >= 0 && run < 12) return [{ on: 'harp', midi: 50 + key + [0, 4, 7, 12, 16, 19, 24, 19, 16, 12, 16, 24][run], loud: 0.5 - run * 0.02, pan: -0.4 + run * 0.07 }]
      return []
    },
  }
}

/** The hero falls: the ground note sinks away and nothing answers. */
export function fallenPiece(map: number): Piece {
  const { key } = scoreOf(map)
  return {
    pace: 0.2,
    steps: 60,
    once: true,
    play(step) {
      if (step === 3) return [...swell([38, 45, 50, 53].map(midi => midi + key), 14, 0.55, 1300, 0.7, 1.4)]
      if (step === 18) return [...swell([34, 46, 49, 53].map(midi => midi + key), 14, 0.5, 1000, 0.7, 1.6)]
      if (step === 33) return [...swell([33, 45, 50, 52].map(midi => midi + key), 16, 0.4, 760, 0.9, 4), { on: 'toll', midi: 50 + key, loud: 0.7 }]
      return []
    },
  }
}
