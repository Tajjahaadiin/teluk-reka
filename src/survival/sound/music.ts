import type { Mixer, Part } from './mixer.ts'
import { arrivalPiece, calmPiece, duelPiece, fallenPiece, felledPiece, hushPiece, type Piece } from './score.ts'

/** Follows the story of a duel and has the right piece played, always on the beat. */

export type Mood = 'title' | 'arrival' | 'duel' | 'hush' | 'felled' | 'fallen'

/** Notes are handed to the audio thread this many seconds early, so a slow frame is not heard. */
const AHEAD = 0.22

interface Change {
  readonly piece: Piece
  /** Seconds in which the old piece fades. */
  readonly fade: number
  /** Seconds before the new one starts. */
  readonly wait: number
  /** What follows when the piece is only played once. */
  readonly then?: Piece
}

function changeTo(mood: Mood, map: number, phase: 1 | 2, from: Mood | null, wasPhase: number): Change {
  switch (mood) {
    case 'title':
      return { piece: calmPiece(null), fade: 1.6, wait: from ? 0.9 : 0.25 }
    case 'arrival':
      return { piece: arrivalPiece(map), fade: 0.9, wait: 0.05 }
    case 'hush':
      return { piece: hushPiece(map), fade: 0.25, wait: 0.2 }
    case 'duel':
      // The second life breaks out of the silence.
      if (from === 'hush') return { piece: duelPiece(map, phase), fade: 0.15, wait: 0.42 }
      // The second phase starts out of the silence after the roar.
      if (from === 'duel' && phase === 2 && wasPhase === 1) return { piece: duelPiece(map, 2), fade: 0.6, wait: 1.55 }
      return { piece: duelPiece(map, phase), fade: from === 'arrival' ? 0.7 : 0.4, wait: from === 'arrival' ? 0.03 : 0.5 }
    case 'felled':
      return { piece: felledPiece(map), fade: 0.5, wait: 0.35, then: calmPiece(map) }
    case 'fallen':
      return { piece: fallenPiece(map), fade: 0.4, wait: 0.1 }
  }
}

export function createMusic(mixer: Mixer) {
  let mood: Mood | null = null
  let map = -1
  let phase = 1
  let part: Part | null = null
  let piece: Piece | null = null
  let then: Piece | null = null
  let step = 0
  let lap = 0
  /** When the next step sounds. */
  let time = 0

  function begin(next: Piece, wait: number) {
    piece = next
    part = mixer.part()
    step = lap = 0
    time = mixer.now + wait
  }

  return {
    /** Tells the music where the story is; nothing happens while it stays there. */
    follow(nextMood: Mood, nextMap: number, nextPhase: 1 | 2) {
      if (nextMood === mood && nextPhase === phase && (nextMap === map || nextMood === 'title')) return
      const change = changeTo(nextMood, nextMap, nextPhase, mood, phase)
      mood = nextMood
      map = nextMap
      phase = nextPhase
      part?.end(change.fade)
      then = change.then ?? null
      begin(change.piece, change.wait)
    },
    update() {
      while (piece && part && time < mixer.now + AHEAD) {
        // After a long pause the music joins in again instead of catching up.
        if (time > mixer.now - 0.06) {
          for (const cue of piece.play(step, lap)) {
            const when = Math.max(mixer.now + 0.004, time + (cue.late ?? 0) * piece.pace)
            mixer.note(part, cue, when, (cue.for ?? 0) * piece.pace)
          }
        }
        time += piece.pace
        step += 1
        if (step < piece.steps) continue
        step = 0
        lap += 1
        if (!piece.once) continue
        const next = then
        const old = part
        then = null
        piece = part = null
        if (next) {
          old.end(6)
          begin(next, 1.2)
        }
      }
    },
  }
}
