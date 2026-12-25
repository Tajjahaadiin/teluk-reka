import type { CombatEvent } from './types.ts'

export type SfxEvent =
  | CombatEvent
  | { type: 'swing'; comboStep: number }
  | { type: 'spin' }
  | { type: 'telegraph' }

export interface SfxController {
  readonly muted: boolean
  toggleMute(): boolean
  play(event: SfxEvent): void
  updateMusic(dt: number, active: boolean, phase: 1 | 2): void
}

/**
 * Pure Web Audio API procedural SFX synthesizer.
 * Lazily creates its `AudioContext` on the first sound call and degrades cleanly
 * when Web Audio is unavailable (e.g. headless tests or restricted environments).
 */
export function createSfx(): SfxController {
  let isMuted = false
  let ctx: AudioContext | null = null
  let master: GainNode | null = null
  let noiseBuffer: AudioBuffer | null = null
  let musicAccum = 0
  let musicStep = 0

  function ensureContext(): { ctx: AudioContext; master: GainNode; noise: AudioBuffer } | null {
    if (isMuted) return null
    try {
      const AudioCtor =
        typeof globalThis !== 'undefined'
          ? (globalThis.AudioContext ??
              (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
          : undefined
      if (!AudioCtor) return null
      if (!ctx) {
        ctx = new AudioCtor()
        master = ctx.createGain()
        master.gain.value = 0.28
        master.connect(ctx.destination)

        const len = Math.floor(ctx.sampleRate * 0.5)
        noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate)
        const data = noiseBuffer.getChannelData(0)
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
      }
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {})
      }
      if (!master || !noiseBuffer) return null
      return { ctx, master, noise: noiseBuffer }
    } catch {
      return null
    }
  }

  function playTone(
    audio: { ctx: AudioContext; master: GainNode },
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    gainPeak: number,
    delay = 0,
  ) {
    const t0 = audio.ctx.currentTime + delay
    const osc = audio.ctx.createOscillator()
    const gain = audio.ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(Math.max(20, startFreq), t0)
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration)
    }
    gain.gain.setValueAtTime(0.0001, t0)
    gain.gain.linearRampToValueAtTime(gainPeak, t0 + Math.min(0.015, duration * 0.2))
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration)
    osc.connect(gain)
    gain.connect(audio.master)
    osc.start(t0)
    osc.stop(t0 + duration + 0.02)
  }

  function playNoise(
    audio: { ctx: AudioContext; master: GainNode; noise: AudioBuffer },
    filterType: BiquadFilterType,
    startFreq: number,
    endFreq: number,
    q: number,
    duration: number,
    gainPeak: number,
    delay = 0,
  ) {
    const t0 = audio.ctx.currentTime + delay
    const src = audio.ctx.createBufferSource()
    src.buffer = audio.noise
    const filter = audio.ctx.createBiquadFilter()
    filter.type = filterType
    filter.Q.value = q
    filter.frequency.setValueAtTime(Math.max(40, startFreq), t0)
    if (endFreq !== startFreq) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + duration)
    }
    const gain = audio.ctx.createGain()
    gain.gain.setValueAtTime(0.0001, t0)
    gain.gain.linearRampToValueAtTime(gainPeak, t0 + Math.min(0.018, duration * 0.25))
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration)
    src.connect(filter)
    filter.connect(gain)
    gain.connect(audio.master)
    src.start(t0)
    src.stop(t0 + duration + 0.02)
  }

  function playSwing(audio: { ctx: AudioContext; master: GainNode; noise: AudioBuffer }, comboStep: number) {
    const step = Math.max(0, Math.min(2, comboStep))
    const base = 480 + step * 170
    playNoise(audio, 'bandpass', base, base * 0.45, 2.2, 0.14, 0.42)
    playTone(audio, 'triangle', 260 + step * 75, 130 + step * 30, 0.11, 0.24)
  }

  function playSpin(audio: { ctx: AudioContext; master: GainNode; noise: AudioBuffer }) {
    playNoise(audio, 'bandpass', 340, 1050, 2.6, 0.28, 0.5)
    playTone(audio, 'triangle', 190, 410, 0.15, 0.26)
    playTone(audio, 'triangle', 410, 150, 0.16, 0.22, 0.13)
  }

  function play(event: SfxEvent) {
    if (isMuted) return
    const audio = ensureContext()
    if (!audio) return
    try {
      switch (event.type) {
        case 'swing':
          playSwing(audio, event.comboStep)
          break
        case 'spin':
          playSpin(audio)
          break
        case 'slash':
          if (event.spin) playSpin(audio)
          else playSwing(audio, event.comboStep)
          break
        case 'telegraph':
          playTone(audio, 'triangle', 240, 480, 0.18, 0.22)
          playTone(audio, 'sine', 480, 620, 0.1, 0.14, 0.1)
          break
        case 'hit':
          playTone(audio, 'sine', 155, 46, 0.13, 0.6)
          playNoise(audio, 'highpass', 1800, 900, 1.2, 0.06, 0.35)
          if (event.crit) {
            playTone(audio, 'sine', 980, 1180, 0.12, 0.28)
            playTone(audio, 'triangle', 1480, 1760, 0.15, 0.22, 0.03)
          }
          if (event.execution) {
            playTone(audio, 'triangle', 587.33, 880, 0.18, 0.32, 0)
            playTone(audio, 'sine', 1174.66, 1760, 0.28, 0.28, 0.04)
            playTone(audio, 'sine', 1760, 2349.32, 0.32, 0.2, 0.08)
          }
          break
        case 'staggerBreak':
          playTone(audio, 'sine', 130, 32, 0.45, 0.58)
          playTone(audio, 'triangle', 190, 48, 0.36, 0.35)
          playNoise(audio, 'highpass', 3200, 1400, 2.2, 0.22, 0.36)
          playTone(audio, 'triangle', 1318.5, 1975.5, 0.16, 0.26, 0)
          playTone(audio, 'sine', 1760, 2637, 0.24, 0.28, 0.04)
          playTone(audio, 'sine', 2349.3, 3136, 0.32, 0.22, 0.09)
          break
        case 'muzzle':
          if (event.charged) {
            playTone(audio, 'sawtooth', 720, 110, 0.22, 0.34)
            playTone(audio, 'triangle', 440, 85, 0.24, 0.3, 0.02)
            playTone(audio, 'sine', 1280, 260, 0.18, 0.24)
            playNoise(audio, 'bandpass', 1800, 420, 2.0, 0.16, 0.28)
          } else {
            playTone(audio, 'sawtooth', 940, 210, 0.11, 0.22)
            playTone(audio, 'sine', 620, 180, 0.09, 0.18)
          }
          break
        case 'dodgeDust':
          playNoise(audio, 'bandpass', 780, 260, 1.8, 0.15, 0.34)
          break
        case 'heal':
          playTone(audio, 'sine', 523.25, 523.25, 0.14, 0.26)
          playTone(audio, 'sine', 783.99, 783.99, 0.24, 0.3, 0.09)
          break
        case 'shockwave':
          playTone(audio, 'sine', 115, 32, 0.36, 0.68)
          playNoise(audio, 'lowpass', 320, 90, 1.0, 0.28, 0.38)
          break
        case 'enrage':
          playTone(audio, 'sawtooth', 140, 64, 0.45, 0.32)
          playTone(audio, 'sawtooth', 146, 68, 0.45, 0.28)
          playNoise(audio, 'bandpass', 420, 180, 2.0, 0.42, 0.32)
          break
        case 'playerHit':
          playTone(audio, 'sawtooth', 170, 52, 0.17, 0.42)
          playNoise(audio, 'bandpass', 900, 320, 1.4, 0.1, 0.36)
          break
        case 'perfectDodge':
          playTone(audio, 'triangle', 740, 1174, 0.11, 0.24, 0)
          playTone(audio, 'sine', 1174, 1568, 0.16, 0.22, 0.06)
          break
        case 'shieldBlock':
          playTone(audio, 'triangle', 420, 260, 0.14, 0.28, 0)
          playNoise(audio, 'bandpass', 1800, 900, 2.4, 0.1, 0.22)
          break
        case 'perfectParry':
          playTone(audio, 'triangle', 880, 1760, 0.14, 0.3, 0)
          playTone(audio, 'sine', 1320, 2200, 0.22, 0.26, 0.05)
          playNoise(audio, 'bandpass', 2400, 1200, 2.5, 0.12, 0.2)
          break
        case 'rangedDeflect':
          playTone(audio, 'sine', 1650, 2400, 0.11, 0.28)
          playTone(audio, 'triangle', 2200, 3100, 0.08, 0.16, 0.015)
          playNoise(audio, 'bandpass', 3600, 5200, 4.5, 0.07, 0.22)
          break
        case 'rangedShieldBreak':
          playTone(audio, 'sine', 140, 38, 0.34, 0.52)
          playNoise(audio, 'highpass', 3400, 1600, 2.4, 0.22, 0.34)
          playTone(audio, 'triangle', 1046.5, 1567.98, 0.18, 0.24, 0)
          playTone(audio, 'sine', 1567.98, 2093.0, 0.26, 0.26, 0.04)
          playTone(audio, 'sine', 2093.0, 2637.02, 0.3, 0.2, 0.08)
          break
        case 'ammoEmpty':
          playTone(audio, 'square', 260, 120, 0.05, 0.18)
          break
        case 'bossSkill': {
          const sid = event.skillId
          if (sid === 'vortex') {
            playNoise(audio, 'bandpass', 320, 1100, 3.0, 0.38, 0.28)
            playTone(audio, 'sine', 180, 420, 0.35, 0.2, 0)
          } else if (sid === 'blitz') {
            playTone(audio, 'sawtooth', 620, 1480, 0.14, 0.22, 0)
            playTone(audio, 'sawtooth', 880, 1760, 0.14, 0.2, 0.11)
          } else if (sid === 'quake') {
            playTone(audio, 'sine', 95, 34, 0.38, 0.42, 0)
            playNoise(audio, 'lowpass', 360, 120, 1.5, 0.32, 0.35)
          } else if (sid === 'nova') {
            playTone(audio, 'triangle', 520, 1040, 0.22, 0.22, 0)
            playTone(audio, 'sine', 780, 1560, 0.26, 0.2, 0.08)
          } else if (sid === 'shell_spin') {
            playTone(audio, 'sawtooth', 120, 380, 0.34, 0.26, 0)
            playNoise(audio, 'bandpass', 600, 1400, 2.2, 0.28, 0.22)
          } else if (sid === 'divebomb') {
            playTone(audio, 'sine', 980, 220, 0.38, 0.26, 0)
            playNoise(audio, 'bandpass', 1800, 420, 1.8, 0.32, 0.25)
          } else {
            // cataclysm
            playTone(audio, 'sawtooth', 110, 48, 0.48, 0.34, 0)
            playTone(audio, 'triangle', 330, 165, 0.42, 0.24, 0.08)
            playNoise(audio, 'lowpass', 480, 140, 1.8, 0.4, 0.32)
          }
          break
        }
        case 'victory':
          playTone(audio, 'triangle', 523.25, 523.25, 0.16, 0.28, 0)
          playTone(audio, 'triangle', 659.25, 659.25, 0.16, 0.28, 0.11)
          playTone(audio, 'triangle', 783.99, 783.99, 0.34, 0.34, 0.22)
          break
        case 'defeat':
          playTone(audio, 'triangle', 440, 415, 0.22, 0.28, 0)
          playTone(audio, 'triangle', 349.23, 330, 0.22, 0.26, 0.18)
          playTone(audio, 'triangle', 293.66, 240, 0.38, 0.3, 0.36)
          break
      }
    } catch {
      // Ignore Web Audio scheduling failures in constrained browsers
    }
  }

  function toggleMute(): boolean {
    isMuted = !isMuted
    if (master && ctx) {
      try {
        master.gain.setValueAtTime(isMuted ? 0 : 0.28, ctx.currentTime)
      } catch {
        // Ignore
      }
    }
    return isMuted
  }

  function updateMusic(dt: number, active: boolean, phase: 1 | 2): void {
    if (!active) {
      musicAccum = 0
      musicStep = 0
      return
    }
    if (isMuted || !ctx || !master || !noiseBuffer || ctx.state !== 'running') return
    const safeDt = Number.isFinite(dt) ? Math.min(0.05, Math.max(0, dt)) : 0
    const bpm = phase === 2 ? 142 : 116
    const stepDuration = 60 / bpm / 4
    musicAccum += safeDt
    if (musicAccum < stepDuration) return
    musicAccum %= stepDuration

    const audio = { ctx, master, noise: noiseBuffer }
    const step = musicStep
    musicStep = (musicStep + 1) % 16

    // D-minor / Dorian nautical motif
    const bassFreqs = [73.42, 73.42, 87.31, 65.41] // D2, D2, F2, C2
    const arpFreqs = [293.66, 349.23, 440.0, 523.25, 440.0, 392.0, 349.23, 329.63]
    const barRoot = bassFreqs[Math.floor(step / 4) % bassFreqs.length]

    try {
      if (phase === 1) {
        if (step % 4 === 0 || step === 14) {
          playTone(audio, 'sine', barRoot, barRoot * 0.98, 0.22, 0.08)
          playTone(audio, 'triangle', barRoot * 2, barRoot * 1.98, 0.16, 0.035)
        }
        if (step === 2 || step === 6 || step === 10 || step === 14) {
          const note = arpFreqs[Math.floor(step / 2) % arpFreqs.length]
          playTone(audio, 'sine', note, note, 0.2, 0.05)
        }
      } else {
        // Phase 2 (Enraged): driving bassline + sharper arpeggio + snare-like noise tick
        if (step % 2 === 0 || step === 11 || step === 15) {
          const driveFreq = step === 11 || step === 15 ? barRoot * 1.5 : barRoot
          playTone(audio, 'sawtooth', driveFreq, driveFreq * 0.96, 0.11, 0.08)
          playTone(audio, 'sine', driveFreq, driveFreq * 0.98, 0.12, 0.07)
        }
        if (step === 0 || step === 2 || step === 4 || step === 5 || step === 8 || step === 10 || step === 12 || step === 13 || step === 15) {
          const note = arpFreqs[step % arpFreqs.length] * (step >= 12 ? 1.5 : 1)
          playTone(audio, 'triangle', note, note * 0.99, 0.1, 0.055)
        }
        if (step === 4 || step === 12) {
          playNoise(audio, 'highpass', 1900, 3800, 1.4, 0.06, 0.07)
        } else if (step % 4 === 2) {
          playNoise(audio, 'highpass', 4200, 6200, 1.8, 0.03, 0.035)
        }
      }
    } catch {
      // Ignore Web Audio scheduling failures
    }
  }

  return {
    get muted() {
      return isMuted
    },
    toggleMute,
    play,
    updateMusic,
  }
}
