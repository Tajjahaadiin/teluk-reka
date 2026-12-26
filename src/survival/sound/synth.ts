/**
 * The raw material of every sound: moving air, struck skins, ringing metal,
 * falling grit, beasts and wide ensembles. Nothing here needs a browser, so a
 * worker can render while the game loads and the tests can check the results.
 */

/** Samples per second of everything that is rendered, unless it says otherwise. */
export const RATE = 44100
export const TAU = Math.PI * 2

export type Wave = Float32Array<ArrayBuffer>
export type Random = () => number
/** A value over the length of a layer, from 0 at its start to 1 at its end. */
export type Curve = (u: number) => number

export const blank = (seconds: number): Wave => new Float32Array(Math.ceil(seconds * RATE))
const clamp01 = (value: number) => Math.max(0, Math.min(1, value))
const smooth = (value: number) => {
  const t = clamp01(value)
  return t * t * (3 - 2 * t)
}

/** The same seed always gives the same sound. */
export function seeded(seed: number): Random {
  let state = Math.imul(seed + 1, 0x9e3779b1) >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), state | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const between = (random: Random, low: number, high: number) => low + (high - low) * random()
/** A little sharper or flatter, by at most `share`. */
export const about = (random: Random, value: number, share = 0.06) => value * (1 + (random() * 2 - 1) * share)

// --- Curves ------------------------------------------------------------------

/** Swells to its peak and sinks again. */
export const bell = (peak: number, sharp = 1): Curve => u =>
  Math.pow(Math.sin(clamp01(u < peak ? u / peak : (1 - u) / (1 - peak)) * Math.PI * 0.5), 2 * sharp)
/** Sudden, then dying away. At a speed of 6.9 it is 60 dB down at the end. */
export const dying = (speed = 6.9, attack = 0.004): Curve => u =>
  Math.min(1, u / attack) * Math.exp(-speed * u) * Math.min(1, (1 - u) * 12)
export const glide = (from: number, to: number, bend = 1): Curve => u => from * Math.pow(to / from, Math.pow(u, bend))
export const arch = (from: number, top: number, to: number, peak: number): Curve => u =>
  u < peak ? from * Math.pow(top / from, smooth(u / peak)) : top * Math.pow(to / top, smooth((u - peak) / (1 - peak)))
export const steady = (value: number): Curve => () => value

// --- Filters -----------------------------------------------------------------

/** A filter whose corner may move while it runs. All three outputs are at hand. */
export class Filter {
  low = 0
  band = 0
  high = 0
  private a = 0
  private b = 0
  private k = 1
  private a1 = 0
  private a2 = 0
  private a3 = 0

  tune(hz: number, q = 0.71): this {
    const g = Math.tan((Math.PI * Math.max(5, Math.min(hz, RATE * 0.46))) / RATE)
    this.k = 1 / q
    this.a1 = 1 / (1 + g * (g + this.k))
    this.a2 = g * this.a1
    this.a3 = g * this.a2
    return this
  }

  run(x: number): this {
    const v3 = x - this.b
    const v1 = this.a1 * this.a + this.a2 * v3
    const v2 = this.b + this.a2 * this.a + this.a3 * v3
    this.a = 2 * v1 - this.a
    this.b = 2 * v2 - this.b
    this.low = v2
    this.band = v1 * this.k
    this.high = x - this.band - v2
    return this
  }
}

// --- Layers: each one adds itself to a sound ------------------------------------

interface Layer {
  /** Start in seconds. */
  readonly at?: number
  readonly gain: number
}

export interface Air extends Layer {
  readonly for: number
  readonly shape: Curve
  /** Middle (or corner) of what passes the filter, in hertz. */
  readonly pitch: Curve
  readonly q?: number
  readonly pass?: 'low' | 'band' | 'high'
  /** Share of the loudness that trembles, as air does around cloth and blades. */
  readonly flutter?: number
}

/** Moving air: noise through a filter that follows the movement. */
export function air(out: Wave, random: Random, layer: Air) {
  const { at = 0, gain, shape, pitch, q = 0.9, pass = 'band', flutter = 0 } = layer
  const start = Math.round(at * RATE)
  const length = Math.min(Math.round(layer.for * RATE), out.length - start)
  const filter = new Filter()
  let level = 0
  let wanted = 0
  let tremble = 1
  let trembleTo = 1
  for (let i = 0; i < length; i += 1) {
    if ((i & 31) === 0) {
      const u = i / length
      const hz = pitch(u)
      filter.tune(hz, q)
      // The same loudness, however narrow the band is.
      const width = pass === 'high' ? RATE * 0.4 : pass === 'low' ? hz * 1.4 : (hz * 1.57) / q
      if (i % 928 === 0) trembleTo = 1 - flutter * random()
      tremble += (trembleTo - tremble) * 0.09
      wanted = shape(u) * gain * tremble * Math.sqrt(Math.min(60, (RATE * 0.5) / width))
    }
    level += (wanted - level) * 0.05
    filter.run(random() * 2 - 1)
    out[start + i] += level * filter[pass]
  }
}

export interface Thump extends Layer {
  readonly from: number
  readonly to: number
  /** Seconds in which the pitch settles. */
  readonly bend?: number
  /** Seconds until it is 60 dB down. */
  readonly fall: number
  readonly drive?: number
  readonly attack?: number
  /** The body around the low tone, which small speakers can still play. */
  readonly knock?: number
}

/** A struck skin, body or floor: a low tone that drops in pitch and dies away. */
export function thump(out: Wave, layer: Thump) {
  const { at = 0, gain, from, to, bend = 0.045, fall, drive = 1, attack = 0.0015, knock = 0.9 } = layer
  const start = Math.round(at * RATE)
  const length = Math.min(Math.round((attack + fall * 1.1) * RATE), out.length - start)
  const level = (gain * 0.4) / Math.tanh(drive)
  let phase = 0
  for (let i = 0; i < length; i += 1) {
    const t = i / RATE
    phase += (TAU * (to + (from - to) * Math.exp(-t / bend))) / RATE
    const loud = Math.min(1, t / attack) * Math.exp((-6.9 * t) / fall)
    const body = knock * loud * Math.sqrt(loud) * (Math.sin(phase * 2.31) + 0.6 * Math.sin(phase * 3.74))
    out[start + i] += level * Math.tanh(drive * (loud * Math.sin(phase) + body))
  }
}

/** Pitch in hertz, seconds until it is 60 dB down, loudness. */
export type Mode = readonly [number, number, number]

export interface Ring extends Layer {
  readonly modes: readonly Mode[]
  /** Metal has pairs of almost equal tones that beat against each other. */
  readonly beat?: number
  /** Seconds the tones need to bloom; a gong is slower than a blade. */
  readonly bloom?: number
}

/** Struck metal, glass, shell or stone: a set of tones that each die at their own speed. */
export function ring(out: Wave, random: Random, layer: Ring) {
  const { at = 0, gain, modes, beat = 0.004, bloom = 0.0006 } = layer
  const start = Math.round(at * RATE)
  for (const [hz, fall, loud] of modes) {
    if (hz > RATE * 0.45) continue
    for (const side of beat > 0 ? [-1, 1] : [0]) {
      const w = (TAU * hz * (1 + side * beat * (0.4 + 0.6 * random()))) / RATE
      const keep = Math.exp(-6.9 / (fall * RATE))
      const cos = Math.cos(w) * keep
      const sin = Math.sin(w) * keep
      const turn = random() * TAU
      const share = 1.5 * loud * gain * (side === 0 ? 1 : side < 0 ? 0.74 : 0.32)
      let re = Math.cos(turn) * share
      let im = Math.sin(turn) * share
      const length = Math.min(Math.round(fall * 1.15 * RATE), out.length - start)
      const rise = 1 / Math.max(1, bloom * RATE)
      for (let i = 0; i < length; i += 1) {
        const next = re * cos - im * sin
        im = re * sin + im * cos
        re = next
        out[start + i] += im * Math.min(1, i * rise)
      }
    }
  }
}

export interface Crumbs extends Layer {
  readonly for: number
  /** Pieces per second over the length. */
  readonly rate: Curve
  readonly hz: readonly [number, number]
  /** Seconds one piece rings. */
  readonly fall: readonly [number, number]
  /** How much of a piece is noise rather than tone. */
  readonly dry?: number
}

/** Many small pieces: falling grit, splinters, sparks, embers, drops. */
export function crumbs(out: Wave, random: Random, layer: Crumbs) {
  const { at = 0, gain, rate, hz, fall, dry = 0.35 } = layer
  let t = 0
  while (t < layer.for) {
    const speed = Math.max(0.5, rate(t / layer.for))
    t += -Math.log(1 - random() * 0.999) / speed
    const start = Math.round((at + t) * RATE)
    if (t >= layer.for || start >= out.length) break
    const tone = hz[0] * Math.pow(hz[1] / hz[0], random())
    const last = between(random, fall[0], fall[1])
    // Few loud pieces among many quiet ones.
    const loud = 2.4 * gain * Math.pow(random(), 2.2)
    const w = (TAU * tone) / RATE
    const keep = Math.exp(-6.9 / (last * RATE))
    const length = Math.min(Math.round(last * RATE), out.length - start)
    let level = loud
    for (let i = 0; i < length; i += 1) {
      const grit = dry * (random() * 2 - 1)
      out[start + i] += level * ((1 - dry) * Math.sin(w * i) + grit) * Math.min(1, i / 12)
      level *= keep
    }
  }
}

export interface Beast extends Layer {
  readonly for: number
  readonly shape: Curve
  /** Pitch of the vocal folds in hertz. */
  readonly pitch: Curve
  /** 0 is a closed mouth, 1 wide open. */
  readonly mouth: Curve
  /** Smaller is a bigger throat. */
  readonly size: number
  /** How unsteady the folds beat. */
  readonly rough: number
  readonly breath: number
}

/** Throat of a closed and of an open mouth: pitch, sharpness and loudness. */
const THROAT = [
  { shut: 270, open: 690, q: 3.6, loud: 1 },
  { shut: 650, open: 1220, q: 4.5, loud: 1.1 },
  { shut: 1900, open: 2500, q: 5, loud: 0.8 },
  { shut: 2900, open: 3600, q: 5, loud: 0.5 },
] as const

/** A throat: folds that beat unevenly, breath torn by them, and a mouth that opens. */
export function beast(out: Wave, random: Random, layer: Beast) {
  const { at = 0, gain, shape, pitch, mouth, size, rough, breath } = layer
  const start = Math.round(at * RATE)
  const length = Math.min(Math.round(layer.for * RATE), out.length - start)
  const throat = THROAT.map(() => new Filter())
  const chest = new Filter().tune(105 * size + 25, 1.6)
  let phase = 1
  let step = 0
  let strength = 1
  let odd = false
  let level = 0
  for (let i = 0; i < length; i += 1) {
    const u = i / length
    if (phase >= 1) {
      phase -= 1
      odd = !odd
      // Every second beat is weaker, which is heard as a growl an octave lower.
      strength = (odd ? 1 : 1 - 0.62 * rough) * (1 - 0.35 * rough * random())
      step = (pitch(u) * (1 + (random() * 2 - 1) * 0.16 * rough)) / RATE
    }
    if ((i & 31) === 0) {
      const open = mouth(u)
      throat.forEach((filter, n) => filter.tune((THROAT[n].shut + (THROAT[n].open - THROAT[n].shut) * open) * size, THROAT[n].q))
      level = shape(u) * gain
    }
    phase += step
    const fold = strength * (Math.exp(-phase * 5.5) * 1.9 - 0.34)
    const source = fold + breath * (random() * 2 - 1) * (0.25 + 0.75 * Math.exp(-phase * 3))
    let voice = chest.run(source).low * 0.4
    for (let n = 0; n < throat.length; n += 1) voice += throat[n].run(source).band * THROAT[n].loud * 1.5
    out[start + i] += level * Math.tanh(voice * 1.7)
  }
}

export interface Zap extends Layer {
  readonly for: number
  readonly shape: Curve
  readonly pitch: Curve
  /** Pitch of the second tone as a multiple of the first, and how far it bends it. */
  readonly ratio: number
  readonly bend: number
}

/** Energy that is let loose: one tone bent by another. */
export function zap(out: Wave, layer: Zap) {
  const { at = 0, gain, shape, pitch, ratio, bend } = layer
  const start = Math.round(at * RATE)
  const length = Math.min(Math.round(layer.for * RATE), out.length - start)
  let one = 0
  let two = 0
  for (let i = 0; i < length; i += 1) {
    const u = i / length
    const w = (TAU * pitch(u)) / RATE
    one += w
    two += w * ratio
    const loud = shape(u)
    out[start + i] += gain * loud * Math.sin(one + bend * loud * Math.sin(two))
  }
}

// --- Whole sounds --------------------------------------------------------------

/** Turns a sound around, for swells that lead up to a blow. */
export function reversed(wave: Wave): Wave {
  return wave.slice().reverse()
}

/** Loudest tenth of a second in decibels, weighted the way ears are. */
export function loudness(wave: Wave, rate = RATE): number {
  const rumble = new Filter().tune((38 * RATE) / rate, 0.5)
  const shelf = new Filter().tune((1680 * RATE) / rate, 0.71)
  const hop = Math.round(rate * 0.02)
  const windows = 6
  const parts: number[] = []
  let sum = 0
  let loudest = 0
  let total = 0
  for (let i = 0; i < wave.length; i += 1) {
    const x = rumble.run(wave[i]).high
    const y = x + 0.585 * shelf.run(x).high
    sum += y * y
    if ((i + 1) % hop === 0 || i === wave.length - 1) {
      parts.push(sum)
      total += sum
      if (parts.length > windows) total -= parts[parts.length - 1 - windows]
      loudest = Math.max(loudest, total)
      sum = 0
    }
  }
  return 10 * Math.log10(Math.max(1e-12, loudest / (hop * windows)))
}

/** Rounds off what is louder than the ceiling, so nothing ever clips. */
export function limit(wave: Wave, ceiling = 0.94) {
  const knee = ceiling * 0.62
  const room = ceiling - knee
  for (let i = 0; i < wave.length; i += 1) {
    const size = Math.abs(wave[i])
    if (size > knee) wave[i] = Math.sign(wave[i]) * (knee + room * Math.tanh((size - knee) / room))
  }
}

/** Brings a sound to its loudness in the mix, without rumble, clicks or clipping. */
export function finish(out: Wave, level: number) {
  const rumble = new Filter().tune(24, 0.71)
  for (let i = 0; i < out.length; i += 1) out[i] = rumble.run(out[i]).high
  const gain = Math.pow(10, (level - loudness(out)) / 20)
  const tail = Math.min(out.length, Math.round(RATE * 0.03))
  for (let i = 0; i < out.length; i += 1) {
    const left = out.length - 1 - i
    out[i] *= gain * Math.min(1, i / 24) * (left < tail ? smooth(left / tail) : 1)
  }
  limit(out)
}

/** Brings a sound that goes round to its loudness; its ends have to stay as they are. */
export function settle(out: Wave, level: number, rate = RATE) {
  const gain = Math.pow(10, (level - loudness(out, rate)) / 20)
  for (let i = 0; i < out.length; i += 1) out[i] *= gain
  limit(out)
}

/** Blends the end of a sound into its start, so it can go on forever. */
export function looped(wave: Wave, blend: number): Wave {
  const lap = Math.round(blend * RATE)
  const out: Wave = wave.slice(0, wave.length - lap)
  for (let i = 0; i < lap; i += 1) {
    const u = i / lap
    out[i] = out[i] * Math.sqrt(u) + wave[out.length + i] * Math.sqrt(1 - u)
  }
  return out
}

/** Half the samples; enough for wind and water. */
export function halved(wave: Wave): Wave {
  const low = new Filter().tune(9000, 0.6)
  const out: Wave = new Float32Array(wave.length >> 1)
  for (let i = 0; i < out.length * 2; i += 1) {
    const value = low.run(wave[i]).low
    if (i & 1) out[i >> 1] = value
  }
  return out
}

/** Turns a spectrum of a power-of-two size into a wave, in place. */
function toWave(re: Float64Array, im: Float64Array) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j], re[i]]
      ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1
    const cos = Math.cos(TAU / size)
    const sin = Math.sin(TAU / size)
    for (let from = 0; from < n; from += size) {
      let wr = 1
      let wi = 0
      for (let a = from; a < from + half; a += 1) {
        const b = a + half
        const xr = re[b] * wr - im[b] * wi
        const xi = re[b] * wi + im[b] * wr
        re[b] = re[a] - xr
        im[b] = im[a] - xi
        re[a] += xr
        im[a] += xi
        const next = wr * cos - wi * sin
        wi = wr * sin + wi * cos
        wr = next
      }
    }
  }
}

export interface Ensemble {
  /** Pitch of the note in hertz. */
  readonly hz: number
  /** Loudness of the overtone `n` at `hz`. */
  readonly tone: (hz: number, n: number) => number
  /** How far the players are apart, in cents. */
  readonly spread: number
  /** Breath or bow noise between the tones. */
  readonly noise?: (hz: number) => number
}

/** Samples per second and length of the notes of an ensemble. */
export const NOTE_RATE = 24000
export const NOTE_SIZE = 1 << 17

/**
 * One held note of many players or singers. Every overtone is a narrow hump of
 * tones with random phases, which is what a section sounds like, and the result
 * goes round without a seam.
 */
export function ensemble(random: Random, { hz, tone, spread, noise }: Ensemble): Wave {
  const size = NOTE_SIZE
  const re = new Float64Array(size)
  const im = new Float64Array(size)
  const bin = NOTE_RATE / size
  const place = (k: number, loud: number) => {
    const turn = random() * TAU
    re[k] += loud * Math.cos(turn)
    im[k] += loud * Math.sin(turn)
  }
  for (let n = 1; n * hz < NOTE_RATE * 0.46; n += 1) {
    const middle = n * hz
    const loud = tone(middle, n)
    if (loud < 1e-5) continue
    // Higher overtones wander further apart.
    const width = Math.max(1.4, (middle * (Math.pow(2, spread / 1200) - 1)) / bin)
    const centre = middle / bin
    const reach = Math.ceil(width * 2.6)
    for (let k = Math.max(1, Math.round(centre) - reach); k <= Math.round(centre) + reach; k += 1) {
      const x = (k - centre) / width
      place(k, (loud * Math.exp(-x * x)) / Math.sqrt(width))
    }
  }
  if (noise) for (let k = 8; k < size * 0.46; k += 1) place(k, noise(k * bin) * 0.01 * random())
  toWave(re, im)
  const out: Wave = new Float32Array(size)
  let peak = 0
  for (let i = 0; i < size; i += 1) peak = Math.max(peak, Math.abs(re[i]))
  for (let i = 0; i < size; i += 1) out[i] = re[i] / peak
  return out
}

/** Echo of a wide court of stone under open sky, left and right. */
export function hall(random: Random, seconds = 2.8): [Wave, Wave] {
  const side = (): Wave => {
    const out = blank(seconds)
    const body = new Filter().tune(420, 0.6)
    const edge = new Filter().tune(2300, 0.6)
    for (let i = 0; i < out.length; i += 1) {
      const t = i / RATE
      const noise = random() * 2 - 1
      body.run(noise)
      edge.run(noise)
      const grow = smooth((t - 0.012) / 0.05)
      const low = body.low * Math.exp((-6.9 * t) / (seconds * 0.98))
      const middle = (noise - body.low - edge.high) * Math.exp((-6.9 * t) / (seconds * 0.74))
      const high = edge.high * Math.exp((-6.9 * t) / (seconds * 0.3))
      out[i] = grow * (low * 1.9 + middle * 0.75 + high * 0.13)
    }
    // The first walls answer one by one.
    for (let n = 0; n < 9; n += 1) {
      const at = Math.round(between(random, 0.011, 0.085) * RATE)
      const loud = 5.5 * Math.exp(-n * 0.16) * (random() < 0.5 ? -1 : 1)
      for (let k = 0; k < 40; k += 1) out[at + k] += loud * Math.exp(-k / 7) * 0.22
    }
    const tail = Math.round(RATE * 0.2)
    for (let i = 0; i < tail; i += 1) out[out.length - 1 - i] *= smooth(i / tail)
    let power = 0
    for (const value of out) power += value * value
    const scale = 1 / Math.sqrt(power)
    for (let i = 0; i < out.length; i += 1) out[i] *= scale
    return out
  }
  return [side(), side()]
}
