import type { SoundName } from './bank.ts'
import type { Instrument } from './instruments.ts'
import type { Cue } from './score.ts'
import type { Wave } from './synth.ts'

/**
 * The mixing desk: it keeps the rendered sounds, plays them where they happen,
 * sends their echo through the stone court and holds everything below the
 * ceiling. It works on any audio context, so a test can listen in.
 */

/** One take of one sound, as the workshop delivers it. */
export interface Stock {
  readonly name: string
  readonly take: number
  readonly rate: number
  readonly sides: readonly Wave[]
  readonly echo: number
  readonly midi?: number
  readonly held?: boolean
}

export interface Play {
  /** Seconds from now. */
  readonly at?: number
  /** 1 is the loudness the sound was made for. */
  readonly loud?: number
  readonly speed?: number
  /** -1 is left, 1 is right. */
  readonly pan?: number
  /** Multiplies the share that echoes. */
  readonly echo?: number
}

export interface Lasting {
  set(loud: number, speed?: number, pan?: number): void
  end(seconds?: number): void
}

/** A group of musicians that is faded out together. */
export interface Part {
  readonly input: GainNode
  readonly alive: boolean
  end(seconds: number): void
}

export type Mixer = ReturnType<typeof createMixer>

const MOST_VOICES = 44
/** The whole mix ends up as loud as other games and films on the web. */
const LOUD = 0.75
const MUSIC_LOUD = 0.3

interface Shelf {
  readonly buffers: AudioBuffer[]
  readonly echo: number
  readonly midi: number[]
  last: number
  time: number
}

/** Where the workshop puts its sounds. Nothing here needs a running context yet. */
export function createStore() {
  const shelves = new Map<string, Shelf>()
  const court: { sides: readonly Wave[]; ready: (() => void) | null } = { sides: [], ready: null }
  return {
    shelves,
    court,
    add({ name, take, rate, sides, echo, midi }: Stock) {
      if (name === 'hall') {
        court.sides = sides
        court.ready?.()
        return
      }
      const buffer = new AudioBuffer({ numberOfChannels: sides.length, length: sides[0].length, sampleRate: rate })
      sides.forEach((side, n) => buffer.copyToChannel(side, n))
      let shelf = shelves.get(name)
      if (!shelf) shelves.set(name, shelf = { buffers: [], echo, midi: [], last: -1, time: -1 })
      shelf.buffers[take] = buffer
      if (midi !== undefined) shelf.midi[take] = midi
    },
  }
}

export type Store = ReturnType<typeof createStore>

export function createMixer(context: BaseAudioContext, { shelves, court: echoOf }: Store) {
  let voices = 0

  const gain = (value: number, target?: AudioNode) => {
    const node = context.createGain()
    node.gain.value = value
    if (target) node.connect(target)
    return node
  }

  // Everything ends here: a limiter for the crowd, and a soft ceiling for the rest.
  const ceiling = context.createWaveShaper()
  const curve = new Float32Array(2049)
  for (let i = 0; i < curve.length; i += 1) {
    const x = (i / 1024 - 1) * 1.5
    const size = Math.abs(x)
    curve[i] = Math.sign(x) * (size < 0.72 ? size : 0.72 + 0.26 * Math.tanh((size - 0.72) / 0.26))
  }
  ceiling.curve = curve
  ceiling.connect(context.destination)
  // The curve spans one and a half times full scale.
  const range = gain(1 / 1.5, ceiling)
  const limiter = context.createDynamicsCompressor()
  limiter.threshold.value = -9
  limiter.knee.value = 8
  limiter.ratio.value = 9
  limiter.attack.value = 0.002
  limiter.release.value = 0.16
  limiter.connect(range)
  const master = gain(LOUD, limiter)

  const court = context.createConvolver()
  court.normalize = false
  const build = () => {
    if (echoOf.sides.length === 0) return
    // A convolver only takes the speed of its context; a slightly shorter echo does not matter.
    const buffer = context.createBuffer(2, echoOf.sides[0].length, context.sampleRate)
    echoOf.sides.forEach((side, n) => buffer.copyToChannel(side, n))
    court.buffer = buffer
  }
  echoOf.ready = build
  build()
  const echo = gain(1, court)
  court.connect(gain(0.65, master))

  /** Everything in the arena; a heavy blow makes it dull for a moment. */
  const ears = context.createBiquadFilter()
  ears.type = 'lowpass'
  ears.frequency.value = 20000
  ears.Q.value = 0.5
  ears.connect(master)
  const world = gain(1, ears)
  const menu = gain(1, master)
  const place = gain(1, ears)

  const veil = context.createBiquadFilter()
  veil.type = 'lowpass'
  veil.frequency.value = 20000
  veil.Q.value = 0.4
  const duck = gain(1, veil)
  const score = gain(MUSIC_LOUD, duck)
  veil.connect(master)
  const scoreEcho = gain(0.34, echo)
  veil.connect(scoreEcho)

  /** Any take but the one that was heard last. */
  function pick(shelf: Shelf): AudioBuffer {
    const { length } = shelf.buffers
    let take = Math.floor(Math.random() * length)
    if (length > 1 && take === shelf.last) take = (take + 1) % length
    shelf.last = take
    return shelf.buffers[take] ?? shelf.buffers[0]
  }

  function play(name: SoundName, { at = 0, loud = 1, speed = 1, pan = 0, echo: more = 1 }: Play = {}, ui = false) {
    const shelf = shelves.get(name)
    if (!shelf || loud < 0.004) return
    const when = context.currentTime + at
    // The same sound twice in one instant only gets louder, not better.
    if (Math.abs(when - shelf.time) < 0.028 || voices >= MOST_VOICES) return
    shelf.time = when
    const source = context.createBufferSource()
    source.buffer = pick(shelf)
    source.playbackRate.value = speed * (ui ? 1 : 0.965 + Math.random() * 0.07)
    const level = gain(loud * (ui ? 1 : 0.9 + Math.random() * 0.2))
    const side = context.createStereoPanner()
    side.pan.value = Math.max(-1, Math.min(1, pan))
    source.connect(level).connect(side)
    side.connect(ui ? menu : world)
    const share = shelf.echo * more
    if (share > 0.01) side.connect(gain(share, echo))
    voices += 1
    source.onended = () => {
      voices -= 1
      side.disconnect()
    }
    source.start(when)
  }

  /** A sound that goes on until it is told to end. */
  function last(name: SoundName, around = false): Lasting | null {
    const shelf = shelves.get(name)
    if (!shelf) return null
    const source = context.createBufferSource()
    source.buffer = pick(shelf)
    source.loop = true
    const level = gain(0)
    const side = context.createStereoPanner()
    source.connect(level).connect(side).connect(around ? place : world)
    if (shelf.echo > 0) side.connect(gain(shelf.echo, echo))
    source.start(context.currentTime, Math.random() * source.buffer.duration)
    return {
      set(loud, speed = 1, pan = 0) {
        const now = context.currentTime
        level.gain.setTargetAtTime(loud, now, around ? 0.7 : 0.05)
        source.playbackRate.setTargetAtTime(speed, now, 0.08)
        side.pan.setTargetAtTime(pan, now, 0.08)
      },
      end(seconds = 0.2) {
        const now = context.currentTime
        level.gain.cancelScheduledValues(now)
        level.gain.setTargetAtTime(0, now, seconds / 4)
        source.stop(now + seconds * 1.6)
        source.onended = () => side.disconnect()
      },
    }
  }

  function part(): Part {
    const input = gain(1, score)
    let alive = true
    return {
      input,
      get alive() {
        return alive
      },
      end(seconds) {
        if (!alive) return
        alive = false
        const now = context.currentTime
        input.gain.cancelScheduledValues(now)
        input.gain.setValueAtTime(input.gain.value, now)
        input.gain.linearRampToValueAtTime(0, now + seconds)
        setTimeout(() => input.disconnect(), (seconds + 0.5) * 1000)
      },
    }
  }

  /** One note of the score; `length` is what its steps last in seconds. */
  function note(group: Part, cue: Cue, when: number, length: number) {
    const shelf = shelves.get(cue.on satisfies Instrument)
    if (!shelf) return
    let buffer: AudioBuffer
    let speed = 1
    if (cue.midi !== undefined && shelf.midi.length > 0) {
      let best = -1
      shelf.midi.forEach((midi, take) => {
        if (best < 0 || Math.abs(midi - cue.midi!) < Math.abs(shelf.midi[best] - cue.midi!)) best = take
      })
      buffer = shelf.buffers[best]
      speed = Math.pow(2, (cue.midi - shelf.midi[best]) / 12)
    } else {
      buffer = pick(shelf)
      speed = Math.pow(2, (cue.tune ?? 0) / 12) * (0.995 + Math.random() * 0.01)
    }

    const level = gain(0)
    const pan = cue.pan ?? 0
    if (cue.for === undefined) {
      const source = context.createBufferSource()
      source.buffer = buffer
      source.playbackRate.value = speed
      const side = context.createStereoPanner()
      side.pan.value = pan
      level.gain.value = cue.loud
      source.connect(level).connect(side).connect(group.input)
      source.onended = () => side.disconnect()
      source.start(when)
      return
    }

    const { rise = 0.02, fall = 0.2, bright = 3000, shiver = 0 } = cue
    const end = when + Math.max(rise, length)
    const tone = context.createBiquadFilter()
    tone.type = 'lowpass'
    tone.Q.value = 0.3
    tone.frequency.setValueAtTime(bright * 0.6, when)
    tone.frequency.linearRampToValueAtTime(bright, when + rise)
    level.gain.setValueAtTime(0, when)
    level.gain.linearRampToValueAtTime(cue.loud, when + rise)
    level.gain.setValueAtTime(cue.loud, end)
    level.gain.setTargetAtTime(0, end, fall / 3.4)
    tone.connect(level).connect(group.input)
    const stop = end + fall * 1.5
    // The same section heard from two seats, which makes it wide. Basses stay in the middle.
    const wide = stop - when > 0.6 && (cue.midi ?? 0) > 45
    for (const seat of wide ? [-1, 1] : [0]) {
      const source = context.createBufferSource()
      source.buffer = buffer
      source.loop = true
      source.playbackRate.value = speed * (1 + seat * 0.0012)
      const side = context.createStereoPanner()
      side.pan.value = Math.max(-1, Math.min(1, pan + seat * 0.42))
      source.connect(side).connect(tone)
      source.start(when, Math.random() * buffer.duration)
      source.stop(stop)
      source.onended = () => {
        side.disconnect()
        level.disconnect()
      }
    }
    if (shiver > 0) {
      const bow = context.createOscillator()
      bow.frequency.value = shiver
      const depth = gain(cue.loud * 0.36)
      bow.connect(depth)
      depth.connect(level.gain)
      bow.start(when)
      bow.stop(stop)
    }
  }

  return {
    play,
    last,
    part,
    note,
    get now() {
      return context.currentTime
    },
    /** Turns everything up or down. */
    volume(value: number, seconds = 0.12) {
      master.gain.setTargetAtTime(value * LOUD, context.currentTime, seconds / 3)
    },
    /** The music steps back for a moment. */
    duck(depth: number, seconds: number) {
      const now = context.currentTime
      duck.gain.cancelScheduledValues(now)
      duck.gain.setTargetAtTime(1 - depth, now, 0.02)
      duck.gain.setTargetAtTime(1, now + seconds * 0.4, seconds * 0.35)
    },
    /** A heavy blow leaves the ears ringing. */
    daze(hz: number, seconds: number) {
      const now = context.currentTime
      ears.frequency.cancelScheduledValues(now)
      ears.frequency.setTargetAtTime(hz, now, 0.015)
      ears.frequency.setTargetAtTime(20000, now + seconds * 0.35, seconds * 0.4)
    },
    /** Behind a menu the music is heard as if through a wall. */
    veil(on: boolean) {
      veil.frequency.setTargetAtTime(on ? 520 : 20000, context.currentTime, on ? 0.12 : 0.3)
    },
  }
}
