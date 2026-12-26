import type { ActionDef, KeyedAction, KeyPose, Pose } from './motions.ts'

/**
 * Key poses for the duels. The hero faces +Z with the weapon in the right hand (-X).
 * Reading guide: armRX < 0 lifts the weapon and > 0 lowers its tip, armRY > 0 swings
 * it to the hero's left, chestRotY > 0 brings the right shoulder forward.
 *
 * Attacks land at 0.4 of their timeline; the game stretches both halves to the
 * move's real wind-up and recovery.
 */
export const HIT_AT = 0.4

const TAU = Math.PI * 2

export type DuelActionName =
  | 'jab' | 'buoyBash' | 'uppercut' | 'dashPunch' | 'heavyPunch'
  | 'spearSweepL' | 'spearSweepR' | 'spearSlam' | 'spearLunge' | 'heavyThrust'
  | 'twinCutR' | 'twinCutL' | 'twinCross' | 'twinPounce' | 'twinWhirl' | 'twinRiposte' | 'chargeTwin'
  | 'greatSweepL' | 'greatSweepR' | 'greatCleave' | 'greatRush' | 'greatHeavy' | 'chargeGreat'
  | 'hammerSwingL' | 'hammerSwingR' | 'hammerSlam' | 'hammerRush' | 'hammerQuake' | 'chargeHammer'
  | 'chargeHold' | 'chargeAim' | 'riposte' | 'plungeFall' | 'plungeLand' | 'spin'
  | 'shoot' | 'shootHeavy'
  | 'drink' | 'flinch' | 'knockdown' | 'parry' | 'guardHit' | 'backstep' | 'land'
  | 'defeat' | 'victory'

/** Raised lifebuoy; blended in for as long as the guard button is held. */
export const GUARD_POSE: Partial<Pose> = {
  rootY: -0.05, rootRotX: 0.05,
  chestRotX: 0.1, chestRotY: -0.5, headRotY: 0.44, headRotX: -0.04,
  armLX: -0.98, armLY: -0.5, armLZ: -0.12, reachLZ: 0.16, reachLY: 0.06,
  armRX: 0.12, armRY: -0.3, reachRZ: -0.08,
  legOffLZ: 0.17, legOffRZ: -0.15, legLX: -0.12, legRX: 0.16,
}

/** What a heavy weapon on the right shoulder adds to standing and running. */
export const SHOULDER_POSE: Partial<Pose> = {
  chestRotY: -0.1, chestRotZ: 0.05, rootRotZ: 0.02,
  armRX: -0.55, armRY: -0.1, reachRY: 0.05, toolX: -0.05, toolRX: -1.75, toolRY: -0.25,
}

/** Feet planted wide with the left boot in front, scaled by how deep the stance is. */
const stance = (front: number, back = front): Partial<Pose> => ({
  legOffLZ: 0.3 * front, legLX: -0.3 * front,
  legOffRZ: -0.34 * back, legRX: 0.42 * back,
})

const COIL: Partial<Pose> = {
  ...stance(0.7),
  rootY: -0.1, rootRotX: 0.1, chestRotX: 0.08, chestRotY: -0.86, headRotY: 0.74,
  armRX: 0.04, armRY: 0.8, reachRZ: -0.16, toolZ: -0.62,
  armLX: -0.62, armLY: 0.34, reachLZ: 0.1,
}

/** Both blades drawn back, low like a cat. */
const TWIN_COIL: Partial<Pose> = {
  ...stance(0.9),
  rootY: -0.2, rootRotX: 0.24, chestRotX: 0.16, chestRotY: -0.3, headRotX: -0.3, headRotY: 0.24,
  armRX: 0.5, armRY: -1.0, reachRZ: -0.2, armLX: 0.4, armLY: 0.9, reachLZ: -0.16,
}

/** Greatsword over the right shoulder. */
const GREAT_COIL: Partial<Pose> = {
  ...stance(0.85),
  rootY: -0.12, rootRotX: 0.04, rootRotY: -0.24, chestRotX: -0.1, chestRotY: -0.7, headRotY: 0.86,
  armRX: -1.75, armRY: -0.5, reachRY: 0.12, reachRZ: -0.1, toolRX: -0.4, toolZ: -0.1,
  armLX: -0.7, armLY: 0.3, reachLZ: 0.12,
}

/** Hammer behind the head, weight on the heels. */
const HAMMER_COIL: Partial<Pose> = {
  ...stance(0.8, 1),
  rootY: -0.06, rootRotX: -0.14, chestRotX: -0.3, chestRotY: -0.4, headRotX: 0.24, headRotY: 0.4,
  armRX: -2.5, armRY: 0.2, reachRY: 0.2, reachRZ: -0.06, toolRX: -0.5, toolRZ: 0,
  armLX: -1.5, armLY: -0.3, reachLY: 0.1,
}

/** Knees at the chest, chin in the collar, arms round the shins. */
const TUCK: Partial<Pose> = {
  touch: 1,
  chestRotX: 0.72, headRotX: 0.36, headPosY: -0.4,
  armLX: -0.95, armLY: -0.35, armRX: -0.7, armRY: 0.5,
  legLX: -1.15, legRX: -1.05, legOffLZ: 0.3, legOffRZ: 0.24, legLiftL: 0.46, legLiftR: 0.4,
  toolRY: 1.2,
}

/**
 * A roll over the right shoulder: `rootRotX` is the turn, `rootRotY` puts that
 * shoulder first, and `touch` keeps the body on the ground all the way round.
 */
export const ROLL_KEYS: readonly KeyPose[] = [
  [0, {}],
  [0.07, { touch: 1, rootY: -0.1, rootRotX: 0.4, chestRotX: 0.36, chestRotY: 0.18, headRotX: 0.1, armLX: -0.7, armRX: -0.5, armRY: 0.2, legLX: -0.12, legRX: 0.2, toolRY: 0.35 }],
  [0.17, { ...TUCK, rootRotX: 1.26, rootRotY: 0.34, headRotX: 0.26, headPosY: -0.22, armLX: -1.5, armRX: -1.25, armRY: 0.4, legLX: 0.1, legRX: 0.34, legOffLZ: 0, legOffRZ: -0.1, legLiftL: 0.12, legLiftR: 0.1, toolRY: 0.9 }],
  [0.28, { ...TUCK, rootRotX: 2.36, rootRotY: 0.5 }],
  [0.41, { ...TUCK, rootRotX: 3.7, rootRotY: 0.52 }],
  [0.53, { ...TUCK, rootRotX: 4.84, rootRotY: 0.4 }],
  // Boots first, then the weight comes over them, still low.
  [0.65, { touch: 1, rootY: -0.2, rootRotX: 5.72, rootRotY: 0.22, chestRotX: 0.84, headRotX: -0.06, headPosY: -0.26, armLX: -0.9, armRX: -0.35, armRY: 0.4, legLX: -0.66, legRX: -0.3, legOffLZ: 0.3, legOffRZ: 0.06, legLiftL: 0.08, legLiftR: 0.06, toolRY: 0.7 }],
  [0.76, { touch: 1, rootY: -0.2, rootRotX: 6.36, rootRotY: 0.08, chestRotX: 0.62, headRotX: -0.34, headPosY: -0.12, armLX: -0.55, armLZ: 0.2, armRX: -0.1, armRY: 0.2, legLX: -0.36, legRX: 0.36, legOffLZ: 0.28, legOffRZ: -0.28, toolRY: 0.25 }],
  [0.88, { touch: 1, rootY: -0.1, rootRotX: 6.36, chestRotX: 0.26, headRotX: -0.16, armLX: -0.16, armRX: 0.04, legLX: -0.26, legRX: 0.3, legOffLZ: 0.22, legOffRZ: -0.22 }],
  [1, { rootRotX: TAU }],
]

export function duelActions(keyed: KeyedAction): Record<DuelActionName, ActionDef> {
  const attack = (keys: readonly KeyPose[], options: Omit<ActionDef, 'duration' | 'pose'> = {}) =>
    keyed(0.6, keys, { fadeIn: 0.075, fadeOut: 0.2, ...options })

  return {
    // ── Gauntlets ──────────────────────────────────────────────────────────
    jab: attack([
      [0, {}],
      [0.24, { rootY: -0.03, rootRotX: 0.02, chestRotY: -0.5, headRotY: 0.4, armRX: 0.18, armRY: -0.1, reachRZ: -0.2, armLX: -0.35, reachLZ: 0.1 }, 'out'],
      [0.4, { ...stance(0.7), rootY: -0.05, rootZ: 0.12, rootRotX: 0.16, chestRotX: 0.06, chestRotY: 0.62, headRotY: -0.5, armRX: -0.3, armRY: 0.12, reachRZ: 0.36, armLX: 0.34, reachLZ: -0.12, scaleZ: 1.04, scaleY: 0.985 }, 'in'],
      [0.52, { ...stance(0.75), rootY: -0.055, rootZ: 0.14, rootRotX: 0.17, chestRotX: 0.07, chestRotY: 0.7, headRotY: -0.56, armRX: -0.3, armRY: 0.14, reachRZ: 0.38, armLX: 0.36, reachLZ: -0.12 }, 'out'],
      [1, {}],
    ], { runs: true }),
    buoyBash: attack([
      [0, {}],
      [0.24, { rootY: -0.05, chestRotY: 0.56, headRotY: -0.42, armLX: 0.1, armLY: 0.3, reachLZ: -0.18, armRX: -0.15, reachRZ: 0.08 }, 'out'],
      [0.4, { ...stance(0.6), rootY: -0.04, rootZ: 0.12, rootRotX: 0.14, chestRotX: 0.05, chestRotY: -0.68, headRotY: 0.55, armLX: -0.9, armLY: -0.28, reachLZ: 0.38, reachLY: 0.08, armRX: 0.36, armRY: -0.3, reachRZ: -0.14, scaleZ: 1.03 }, 'in'],
      [0.54, { ...stance(0.6), rootY: -0.045, rootZ: 0.13, rootRotX: 0.15, chestRotX: 0.05, chestRotY: -0.78, headRotY: 0.62, armLX: -0.94, armLY: -0.1, reachLZ: 0.36, reachLY: 0.08, armRX: 0.38, armRY: -0.32, reachRZ: -0.14 }, 'out'],
      [1, {}],
    ], { runs: true }),
    uppercut: attack([
      [0, {}],
      [0.26, { ...stance(0.5), rootY: -0.19, rootRotX: 0.2, chestRotX: 0.24, chestRotY: -0.68, headRotY: 0.5, headRotX: -0.24, armRX: 0.72, armRY: -0.25, reachRZ: -0.1, reachRY: -0.06, scaleY: 0.96 }, 'out'],
      [0.4, { rootY: 0.1, rootZ: 0.12, rootRotX: -0.06, chestRotX: -0.12, chestRotY: 0.45, headRotX: -0.12, headRotY: -0.3, armRX: -1.25, armRY: 0.3, reachRY: 0.16, reachRZ: 0.2, armLX: 0.4, legRX: 0.45, legOffRZ: -0.2, legLX: -0.15, scaleY: 1.05 }, 'in'],
      [0.52, { rootY: 0.3, rootZ: 0.12, rootRotX: -0.16, chestRotX: -0.24, chestRotY: 0.86, headRotX: -0.22, headRotY: -0.5, armRX: -2.15, armRY: 0.3, reachRY: 0.24, reachRZ: 0.1, armLX: 0.52, legRX: 0.6, legOffRZ: -0.24, legLX: -0.5, legLiftL: 0.14, scaleY: 1.05 }, 'out'],
      [0.7, { rootY: -0.1, rootRotX: 0.1, chestRotX: 0.14, chestRotY: 0.4, armRX: -1.0, armRY: 0.2, armLX: 0.2, scaleY: 0.97 }],
      [1, {}],
    ]),
    dashPunch: attack([
      [0, {}],
      [0.24, { rootY: -0.12, rootRotX: 0.24, chestRotY: -0.78, headRotY: 0.62, headRotX: -0.16, armRX: 0.24, armRY: -0.3, reachRZ: -0.22, armLX: -0.7, reachLZ: 0.16, legLX: -0.5, legOffLZ: 0.24, legLiftL: 0.12 }, 'out'],
      [0.4, { rootY: 0.06, rootZ: 0.18, rootRotX: 0.34, chestRotX: 0.08, chestRotY: 0.72, headRotY: -0.56, headRotX: -0.24, armRX: -0.46, armRY: 0.14, reachRZ: 0.42, armLX: 0.7, reachLZ: -0.16, legLX: -0.4, legOffLZ: 0.26, legRX: 0.95, legOffRZ: -0.4, scaleZ: 1.08, scaleY: 0.97 }, 'in'],
      [0.6, { ...stance(1.1), rootY: -0.12, rootZ: 0.2, rootRotX: 0.24, chestRotX: 0.1, chestRotY: 0.78, headRotY: -0.6, headRotX: -0.16, armRX: -0.36, armRY: 0.18, reachRZ: 0.36, armLX: 0.6 }, 'out'],
      [1, {}],
    ]),
    heavyPunch: attack([
      [0, COIL],
      [0.22, { ...COIL, rootY: -0.15, chestRotY: -1.02, headRotY: 0.86, reachRZ: -0.24, scaleY: 0.95 }, 'out'],
      [0.4, { ...stance(1.15), rootY: -0.1, rootZ: 0.24, rootRotX: 0.24, chestRotX: 0.1, chestRotY: 0.84, headRotY: -0.66, armRX: -0.34, armRY: 0.1, reachRZ: 0.46, armLX: 0.62, reachLZ: -0.2, scaleZ: 1.1, scaleY: 0.96 }, 'in'],
      [0.62, { ...stance(1.2), rootY: -0.12, rootZ: 0.25, rootRotX: 0.26, chestRotX: 0.12, chestRotY: 0.9, headRotY: -0.7, armRX: -0.32, armRY: 0.12, reachRZ: 0.42, armLX: 0.62, reachLZ: -0.2 }, 'out'],
      [1, {}],
    ], { fadeIn: 0.05 }),

    // ── Spear ──────────────────────────────────────────────────────────────
    spearSweepL: attack([
      [0, {}],
      [0.27, { ...stance(0.3), rootY: -0.06, rootRotY: -0.2, chestRotY: -0.84, chestRotZ: 0.08, headRotY: 0.86, armRX: -0.36, armRY: -1.15, reachRZ: -0.12, armLX: -0.45, armLY: 0.2 }, 'out'],
      [0.4, { ...stance(0.7), rootY: -0.05, rootZ: 0.08, rootRotX: 0.12, chestRotY: 0.16, headRotY: -0.1, armRX: -0.08, armRY: 0.05, reachRZ: 0.24, armLX: 0.2, scaleZ: 1.03 }, 'in'],
      [0.52, { ...stance(0.8), rootY: -0.06, rootZ: 0.1, rootRotX: 0.12, rootRotY: 0.18, chestRotY: 0.86, headRotY: -0.66, armRX: 0.04, armRY: 1.12, reachRZ: 0.2, reachRX: 0.1, armLX: 0.52, armLZ: 0.24 }, 'out'],
      [0.66, { ...stance(0.7), rootY: -0.05, rootZ: 0.08, rootRotX: 0.1, rootRotY: 0.2, chestRotY: 0.92, headRotY: -0.7, armRX: 0.06, armRY: 1.26, reachRZ: 0.16, reachRX: 0.1, armLX: 0.5, armLZ: 0.24 }, 'out'],
      [1, {}],
    ], { runs: true }),
    spearSweepR: attack([
      [0, { chestRotY: 0.6, armRY: 0.8 }],
      [0.24, { ...stance(0.5), rootY: -0.1, rootRotY: 0.2, chestRotY: 0.86, headRotY: -0.7, armRX: 0.3, armRY: 1.2, reachRZ: 0.1, armLX: 0.4, armLZ: 0.2 }, 'out'],
      [0.4, { ...stance(0.6), rootY: -0.02, rootZ: 0.08, rootRotX: 0.08, chestRotY: -0.02, headRotY: 0.04, armRX: -0.2, armRY: 0.05, reachRZ: 0.24, armLX: -0.2, scaleZ: 1.03 }, 'in'],
      [0.52, { ...stance(0.6), rootY: 0.02, rootZ: 0.06, rootRotX: 0.02, rootRotY: -0.16, chestRotX: -0.06, chestRotY: -0.76, headRotY: 0.7, armRX: -0.68, armRY: -1.2, reachRZ: 0.06, armLX: -0.5, armLY: 0.24 }, 'out'],
      [0.66, { ...stance(0.5), rootY: 0, rootRotY: -0.18, chestRotX: -0.06, chestRotY: -0.82, headRotY: 0.76, armRX: -0.76, armRY: -1.36, armLX: -0.52, armLY: 0.24 }, 'out'],
      [1, {}],
    ], { runs: true }),
    spearSlam: attack([
      [0, {}],
      [0.29, { rootY: 0.26, rootRotX: -0.16, chestRotX: -0.3, chestRotY: -0.24, headRotX: 0.12, headRotY: 0.2, armRX: -2.2, armRY: 0.24, reachRY: 0.2, armLX: -1.6, armLY: -0.2, reachLY: 0.1, legLX: -0.62, legRX: -0.5, legLiftL: 0.16, legLiftR: 0.12, scaleY: 1.05 }, 'out'],
      [0.4, { ...stance(0.95), rootY: -0.16, rootZ: 0.12, rootRotX: 0.26, chestRotX: 0.36, chestRotY: 0.16, headRotX: -0.3, armRX: -0.24, armRY: 0.2, reachRZ: 0.24, armLX: 0.1, scaleY: 0.92, scaleX: 1.05, scaleZ: 1.05 }, 'in'],
      [0.46, { ...stance(1), rootY: -0.13, rootZ: 0.12, rootRotX: 0.23, chestRotX: 0.32, chestRotY: 0.16, headRotX: -0.26, armRX: -0.32, armRY: 0.2, reachRZ: 0.22, armLX: 0.14, scaleY: 0.98 }, 'out'],
      [0.68, { ...stance(0.95), rootY: -0.12, rootZ: 0.1, rootRotX: 0.2, chestRotX: 0.3, chestRotY: 0.14, headRotX: -0.24, armRX: -0.26, armRY: 0.18, reachRZ: 0.18, armLX: 0.14 }],
      [1, {}],
    ]),
    spearLunge: attack([
      [0, {}],
      [0.24, { rootY: -0.12, rootRotX: 0.2, chestRotY: -0.8, headRotY: 0.7, headRotX: -0.12, armRX: 0.02, armRY: 0.74, reachRZ: -0.2, toolZ: -0.6, armLX: -0.6, armLY: 0.3, legLX: -0.55, legOffLZ: 0.26, legLiftL: 0.12 }, 'out'],
      [0.4, { rootY: -0.02, rootZ: 0.16, rootRotX: 0.3, chestRotX: 0.06, chestRotY: 0.6, headRotY: -0.5, headRotX: -0.22, armRX: -0.56, armRY: -0.42, reachRZ: 0.42, toolZ: 0.5, armLX: 0.75, armLZ: 0.2, legLX: -0.42, legOffLZ: 0.32, legRX: 0.95, legOffRZ: -0.42, scaleZ: 1.08, scaleY: 0.97 }, 'in'],
      [0.62, { ...stance(1.2), rootY: -0.13, rootZ: 0.18, rootRotX: 0.24, chestRotX: 0.08, chestRotY: 0.62, headRotY: -0.52, headRotX: -0.18, armRX: -0.5, armRY: -0.42, reachRZ: 0.38, toolZ: 0.46, armLX: 0.7, armLZ: 0.2 }, 'out'],
      [1, {}],
    ]),
    heavyThrust: attack([
      [0, COIL],
      [0.22, { ...COIL, rootY: -0.17, chestRotY: -1.02, headRotY: 0.88, armRY: 0.94, reachRZ: -0.24, toolZ: -0.86, scaleY: 0.95 }, 'out'],
      [0.4, { ...stance(1.25), rootY: -0.12, rootZ: 0.26, rootRotX: 0.28, chestRotX: 0.08, chestRotY: 0.72, headRotY: -0.58, headRotX: -0.2, armRX: -0.54, armRY: -0.52, reachRZ: 0.46, toolZ: 0.72, armLX: 0.85, armLZ: 0.3, scaleZ: 1.12, scaleY: 0.95 }, 'in'],
      [0.64, { ...stance(1.3), rootY: -0.14, rootZ: 0.27, rootRotX: 0.28, chestRotX: 0.1, chestRotY: 0.76, headRotY: -0.62, headRotX: -0.2, armRX: -0.54, armRY: -0.54, reachRZ: 0.42, toolZ: 0.66, armLX: 0.85, armLZ: 0.3 }, 'out'],
      [1, {}],
    ], { fadeIn: 0.05 }),

    // ── Twin sickles ───────────────────────────────────────────────────────
    twinCutR: attack([
      [0, {}],
      [0.22, { ...stance(0.3), rootY: -0.08, rootRotY: -0.16, chestRotY: -0.8, chestRotZ: 0.1, headRotY: 0.72, armRX: -0.5, armRY: -1.1, reachRZ: -0.12, armLX: -0.5, armLY: -0.4, reachLZ: 0.1 }, 'out'],
      [0.4, { ...stance(0.7), rootY: -0.1, rootZ: 0.12, rootRotX: 0.18, chestRotY: 0.3, headRotY: -0.24, armRX: -0.12, armRY: 0.3, reachRZ: 0.28, armLX: 0.1, armLY: 0.5, scaleZ: 1.04 }, 'in'],
      [0.54, { ...stance(0.8), rootY: -0.12, rootZ: 0.14, rootRotX: 0.18, rootRotY: 0.14, chestRotY: 0.86, chestRotZ: -0.08, headRotY: -0.7, armRX: 0.1, armRY: 1.2, reachRZ: 0.16, armLX: 0.2, armLY: 0.9, reachLZ: -0.1 }, 'out'],
      [1, {}],
    ], { runs: true, fadeIn: 0.05 }),
    twinCutL: attack([
      [0, { chestRotY: 0.6, armRY: 0.8, armLY: 0.7 }],
      [0.2, { ...stance(0.5), rootY: -0.1, rootRotY: 0.14, chestRotY: 0.84, chestRotZ: -0.1, headRotY: -0.72, armLX: -0.6, armLY: 1.1, reachLZ: -0.1, armRX: 0.2, armRY: 0.9 }, 'out'],
      [0.4, { ...stance(0.7), rootY: -0.1, rootZ: 0.12, rootRotX: 0.18, chestRotY: -0.3, headRotY: 0.24, armLX: -0.12, armLY: -0.3, reachLZ: 0.28, armRX: 0.1, armRY: -0.4, scaleZ: 1.04 }, 'in'],
      [0.54, { ...stance(0.8), rootY: -0.12, rootZ: 0.14, rootRotX: 0.18, rootRotY: -0.14, chestRotY: -0.86, chestRotZ: 0.08, headRotY: 0.7, armLX: 0.1, armLY: -1.2, reachLZ: 0.16, armRX: 0.2, armRY: -0.9, reachRZ: -0.1 }, 'out'],
      [1, {}],
    ], { runs: true, fadeIn: 0.05 }),
    // Both blades come down across each other out of a small leap.
    twinCross: attack([
      [0, {}],
      [0.26, { rootY: 0.24, rootRotX: -0.12, chestRotX: -0.26, headRotX: 0.1, armRX: -2.0, armRY: -0.7, reachRY: 0.12, armLX: -2.0, armLY: 0.7, reachLY: 0.12, legLX: -0.7, legRX: 0.5, legLiftL: 0.16, legLiftR: 0.12, scaleY: 1.05 }, 'out'],
      [0.4, { ...stance(1), rootY: -0.18, rootZ: 0.16, rootRotX: 0.3, chestRotX: 0.3, headRotX: -0.34, armRX: -0.1, armRY: 0.7, reachRZ: 0.3, armLX: -0.1, armLY: -0.7, reachLZ: 0.3, scaleY: 0.93, scaleZ: 1.05 }, 'in'],
      [0.56, { ...stance(1.1), rootY: -0.2, rootZ: 0.18, rootRotX: 0.28, chestRotX: 0.28, headRotX: -0.34, armRX: 0.4, armRY: 1.2, reachRZ: 0.14, armLX: 0.4, armLY: -1.2, reachLZ: 0.14, scaleY: 0.96 }, 'out'],
      [1, {}],
    ], { fadeIn: 0.05 }),
    twinPounce: attack([
      [0, {}],
      [0.24, { ...TWIN_COIL, legOffLZ: 0.2, legLX: -0.5 }, 'out'],
      [0.4, { rootY: 0.1, rootZ: 0.2, rootRotX: 0.42, chestRotX: 0.1, headRotX: -0.36, armRX: -0.36, armRY: 0.3, reachRZ: 0.36, armLX: -0.36, armLY: -0.3, reachLZ: 0.36, legLX: 0.5, legOffLZ: -0.2, legRX: 0.9, legOffRZ: -0.36, scaleZ: 1.1, scaleY: 0.96 }, 'in'],
      [0.6, { ...stance(1.2), rootY: -0.18, rootZ: 0.2, rootRotX: 0.26, chestRotX: 0.14, headRotX: -0.26, armRX: 0.24, armRY: -1.0, armLX: 0.24, armLY: 1.0 }, 'out'],
      [1, {}],
    ], { fadeIn: 0.05 }),
    // A full turn with both arms spread.
    twinWhirl: attack([
      [0, TWIN_COIL],
      [0.18, { ...TWIN_COIL, rootY: -0.24, rootRotY: -0.7, scaleY: 0.95 }, 'out'],
      [0.4, { rootY: 0.1, rootRotX: 0.1, rootRotY: TAU * 0.52, chestRotY: 0.2, armRX: -0.06, armRY: -0.8, reachRZ: 0.14, armLX: -0.06, armLY: -0.2, reachLZ: 0.2, legLiftR: 0.12, legRX: 0.4, scaleX: 1.05, scaleZ: 1.05 }, 'in'],
      [0.64, { ...stance(1), rootY: -0.16, rootZ: 0.1, rootRotX: 0.2, rootRotY: TAU, chestRotY: 0.6, headRotY: -0.5, armRX: 0.1, armRY: 0.6, armLX: 0.1, armLY: 0.9 }, 'out'],
      [0.6401, { ...stance(1), rootY: -0.16, rootZ: 0.1, rootRotX: 0.2, chestRotY: 0.6, headRotY: -0.5, armRX: 0.1, armRY: 0.6, armLX: 0.1, armLY: 0.9 }, 'linear'],
      [1, {}],
    ], { fadeIn: 0.05 }),
    // Both points in, then torn apart.
    twinRiposte: attack([
      [0, {}],
      [0.3, { ...TWIN_COIL, rootY: -0.24, scaleY: 0.93 }, 'out'],
      [0.4, { ...stance(1.3), rootY: -0.06, rootZ: 0.3, rootRotX: 0.34, headRotX: -0.3, armRX: -0.4, armRY: 0.24, reachRZ: 0.46, armLX: -0.4, armLY: -0.24, reachLZ: 0.46, scaleZ: 1.12, scaleY: 0.95 }, 'in'],
      [0.58, { ...stance(1.3), rootY: -0.06, rootZ: 0.32, rootRotX: 0.34, headRotX: -0.3, armRX: -0.42, armRY: 0.3, reachRZ: 0.44, armLX: -0.42, armLY: -0.3, reachLZ: 0.44 }, 'out'],
      [0.72, { ...stance(0.8), rootY: 0.04, rootZ: 0.02, rootRotX: -0.12, chestRotX: -0.2, armRX: -0.4, armRY: -1.3, armLX: -0.4, armLY: 1.3 }, 'out'],
      [1, {}],
    ]),
    chargeTwin: keyed(0.3, [[0, {}], [1, TWIN_COIL, 'out']], { fadeIn: 0.09 }),

    // ── Greatsword ─────────────────────────────────────────────────────────
    greatSweepL: attack([
      [0, {}],
      [0.29, { ...stance(0.5), rootY: -0.1, rootRotY: -0.34, chestRotY: -0.95, chestRotZ: 0.12, headRotY: 1.0, armRX: -0.5, armRY: -1.3, reachRZ: -0.14, toolZ: 0.06, armLX: -0.8, armLY: 0.4, reachLZ: 0.14 }, 'out'],
      [0.4, { ...stance(1), rootY: -0.1, rootZ: 0.12, rootRotX: 0.18, chestRotX: 0.08, chestRotY: 0.14, headRotY: -0.1, armRX: -0.12, armRY: 0, reachRZ: 0.32, toolZ: 0.16, armLX: 0.1, scaleZ: 1.05 }, 'in'],
      [0.52, { ...stance(1.1), rootY: -0.12, rootZ: 0.14, rootRotX: 0.18, rootRotY: 0.34, chestRotX: 0.1, chestRotY: 0.94, headRotY: -0.76, armRX: 0.06, armRY: 1.2, reachRZ: 0.24, toolZ: 0.12, armLX: 0.7, armLZ: 0.36 }, 'out'],
      [0.72, { ...stance(1), rootY: -0.12, rootZ: 0.12, rootRotX: 0.16, rootRotY: 0.4, chestRotX: 0.12, chestRotY: 1.02, headRotY: -0.84, armRX: 0.14, armRY: 1.4, reachRZ: 0.16, armLX: 0.64, armLZ: 0.36 }, 'out'],
      [1, {}],
    ], { runs: true }),
    greatSweepR: attack([
      [0, { chestRotY: 0.7, armRY: 1 }],
      [0.27, { ...stance(0.7), rootY: -0.16, rootRotY: 0.36, chestRotX: 0.12, chestRotY: 0.98, headRotY: -0.86, armRX: 0.24, armRY: 1.34, reachRZ: 0.08, armLX: 0.5, armLZ: 0.3 }, 'out'],
      [0.4, { ...stance(0.9), rootY: -0.04, rootZ: 0.12, rootRotX: 0.12, chestRotY: -0.04, headRotY: 0.06, armRX: -0.26, armRY: 0, reachRZ: 0.32, toolZ: 0.16, armLX: -0.3, scaleZ: 1.05 }, 'in'],
      [0.52, { ...stance(0.8), rootY: 0.02, rootZ: 0.08, rootRotY: -0.3, chestRotX: -0.1, chestRotY: -0.86, headRotY: 0.8, armRX: -0.9, armRY: -1.24, reachRZ: 0.08, toolZ: 0.12, armLX: -0.6, armLY: 0.24 }, 'out'],
      [0.72, { ...stance(0.7), rootRotY: -0.34, chestRotX: -0.12, chestRotY: -0.94, headRotY: 0.88, armRX: -1.1, armRY: -1.4, armLX: -0.6, armLY: 0.24 }, 'out'],
      [1, {}],
    ], { runs: true }),
    greatCleave: attack([
      [0, {}],
      [0.3, { ...HAMMER_COIL, rootY: 0.18, legLiftL: 0.14, legLX: -0.6, scaleY: 1.05, toolRZ: 1.5 }, 'out'],
      [0.4, { ...stance(1.15), rootY: -0.2, rootZ: 0.16, rootRotX: 0.3, chestRotX: 0.4, chestRotY: 0.18, headRotX: -0.36, armRX: -0.5, armRY: 0.22, reachRZ: 0.3, toolZ: 0.14, toolRZ: 1.5, armLX: 0.1, scaleY: 0.9, scaleX: 1.05, scaleZ: 1.06 }, 'in'],
      [0.47, { ...stance(1.2), rootY: -0.15, rootZ: 0.16, rootRotX: 0.26, chestRotX: 0.35, chestRotY: 0.18, headRotX: -0.3, armRX: -0.46, armRY: 0.22, reachRZ: 0.28, toolZ: 0.12, toolRZ: 1.5, armLX: 0.16, scaleY: 0.98 }, 'out'],
      [0.74, { ...stance(1.1), rootY: -0.15, rootZ: 0.14, rootRotX: 0.24, chestRotX: 0.34, chestRotY: 0.16, headRotX: -0.28, armRX: -0.4, armRY: 0.2, reachRZ: 0.24, toolRZ: 1.4, armLX: 0.16 }],
      [1, {}],
    ]),
    // Runs with the point trailing in the sand, then rips it upwards.
    greatRush: attack([
      [0, {}],
      [0.26, { ...stance(0.9), rootY: -0.2, rootRotX: 0.26, chestRotX: 0.1, chestRotY: -0.9, headRotX: -0.2, headRotY: 0.8, armRX: 0.7, armRY: -1.3, reachRZ: -0.2, toolRZ: 0.8, armLX: -0.7, armLY: 0.3 }, 'out'],
      [0.4, { ...stance(1.1), rootY: 0, rootZ: 0.18, rootRotX: 0.16, chestRotY: 0.3, headRotY: -0.24, armRX: -0.4, armRY: -0.1, reachRZ: 0.4, reachRY: 0.1, toolZ: 0.2, toolRZ: 0.8, armLX: 0.5, scaleZ: 1.08 }, 'in'],
      [0.56, { ...stance(0.7), rootY: 0.1, rootZ: 0.14, rootRotX: -0.1, rootRotY: 0.24, chestRotX: -0.2, chestRotY: 0.9, headRotY: -0.8, armRX: -1.6, armRY: 0.7, reachRY: 0.2, toolZ: 0.1, toolRZ: 0.8, armLX: 0.8, armLZ: 0.4, scaleY: 1.04 }, 'out'],
      [1, {}],
    ]),
    greatHeavy: attack([
      [0, GREAT_COIL],
      [0.22, { ...GREAT_COIL, rootY: -0.18, rootRotY: -0.44, chestRotY: -0.95, headRotY: 1.1, scaleY: 0.95 }, 'out'],
      [0.4, { ...stance(1.3), rootY: -0.14, rootZ: 0.24, rootRotX: 0.26, chestRotX: 0.2, chestRotY: 0.3, headRotX: -0.2, headRotY: -0.2, armRX: -0.24, armRY: 0.04, reachRZ: 0.42, toolZ: 0.3, toolRZ: 0.7, armLX: 0.5, armLZ: 0.3, scaleZ: 1.1, scaleY: 0.94 }, 'in'],
      [0.54, { ...stance(1.35), rootY: -0.18, rootZ: 0.26, rootRotX: 0.28, rootRotY: 0.3, chestRotX: 0.26, chestRotY: 0.95, headRotX: -0.2, headRotY: -0.8, armRX: 0.24, armRY: 1.1, reachRZ: 0.3, toolZ: 0.2, toolRZ: 0.5, armLX: 0.85, armLZ: 0.4 }, 'out'],
      [0.74, { ...stance(1.2), rootY: -0.16, rootZ: 0.22, rootRotX: 0.24, rootRotY: 0.3, chestRotX: 0.24, chestRotY: 0.98, headRotY: -0.82, armRX: 0.26, armRY: 1.2, reachRZ: 0.24, armLX: 0.75, armLZ: 0.36 }],
      [1, {}],
    ], { fadeIn: 0.05 }),
    chargeGreat: keyed(0.4, [[0, {}], [1, GREAT_COIL, 'out']], { fadeIn: 0.12 }),

    // ── Anchor hammer ──────────────────────────────────────────────────────
    hammerSwingL: attack([
      [0, {}],
      [0.31, { ...stance(0.5, 0.9), rootY: -0.12, rootRotY: -0.5, chestRotX: 0.04, chestRotY: -1.0, headRotY: 1.1, armRX: 0.06, armRY: -1.3, reachRZ: -0.18, toolRZ: 1.5, armLX: -0.7, armLY: 0.4, reachLZ: 0.14, scaleY: 0.97 }, 'out'],
      [0.4, { ...stance(1.1), rootY: -0.08, rootZ: 0.12, rootRotX: 0.14, rootRotZ: 0.06, chestRotY: 0.1, headRotY: -0.06, armRX: -0.2, armRY: 0, reachRZ: 0.34, toolZ: 0.16, toolRZ: 1.5, armLX: 0.1, scaleZ: 1.06 }, 'in'],
      // The weight pulls the body after it.
      [0.55, { ...stance(1), rootY: -0.06, rootZ: 0.12, rootRotX: 0.08, rootRotY: 0.6, rootRotZ: -0.08, chestRotY: 1.0, headRotY: -0.9, armRX: -0.5, armRY: 1.3, reachRZ: 0.24, toolZ: 0.12, toolRZ: 1.5, armLX: 0.8, armLZ: 0.44 }, 'out'],
      [0.74, { ...stance(0.9), rootY: -0.1, rootZ: 0.08, rootRotX: 0.1, rootRotY: 0.6, chestRotX: 0.14, chestRotY: 1.04, headRotY: -0.9, armRX: 0.1, armRY: 1.4, reachRZ: 0.16, toolRZ: 1.5, armLX: 0.6, armLZ: 0.36 }],
      [1, {}],
    ]),
    hammerSwingR: attack([
      [0, { chestRotY: 0.7, armRY: 1 }],
      [0.29, { ...stance(0.7), rootY: -0.18, rootRotY: 0.5, chestRotX: 0.14, chestRotY: 1.0, headRotY: -0.94, armRX: 0.3, armRY: 1.36, toolRZ: 1.2, armLX: 0.5, armLZ: 0.3 }, 'out'],
      [0.4, { ...stance(1), rootY: -0.02, rootZ: 0.12, rootRotX: 0.1, chestRotY: 0, headRotY: 0.06, armRX: -0.36, armRY: 0, reachRZ: 0.34, toolZ: 0.16, toolRZ: 1.2, armLX: -0.3, scaleZ: 1.06 }, 'in'],
      [0.55, { ...stance(0.8), rootY: 0.04, rootZ: 0.06, rootRotX: -0.06, rootRotY: -0.5, rootRotZ: 0.08, chestRotX: -0.16, chestRotY: -0.95, headRotY: 0.96, armRX: -1.3, armRY: -1.2, reachRZ: 0.06, toolZ: 0.1, toolRZ: 1.2, armLX: -0.6, armLY: 0.24 }, 'out'],
      [0.74, { ...stance(0.7), rootY: -0.04, rootRotY: -0.44, chestRotX: -0.12, chestRotY: -0.95, headRotY: 0.96, armRX: -1.1, armRY: -1.4, toolRZ: 1.2, armLX: -0.5, armLY: 0.24 }],
      [1, {}],
    ]),
    hammerSlam: attack([
      [0, {}],
      [0.32, { ...HAMMER_COIL, rootY: 0.3, rootRotX: -0.24, legLX: -0.7, legRX: -0.4, legOffLZ: 0.1, legOffRZ: -0.1, legLiftL: 0.2, legLiftR: 0.14, scaleY: 1.07 }, 'out'],
      [0.4, { ...stance(1.2), rootY: -0.26, rootZ: 0.14, rootRotX: 0.34, chestRotX: 0.46, chestRotY: 0.18, headRotX: -0.44, armRX: -0.48, armRY: 0.2, reachRZ: 0.28, toolZ: 0.1, armLX: 0.4, armLZ: 0.4, scaleY: 0.86, scaleX: 1.08, scaleZ: 1.07 }, 'in'],
      [0.47, { ...stance(1.25), rootY: -0.18, rootZ: 0.14, rootRotX: 0.3, chestRotX: 0.4, chestRotY: 0.18, headRotX: -0.38, armRX: -0.52, armRY: 0.2, reachRZ: 0.26, toolZ: 0.08, armLX: 0.4, armLZ: 0.4, scaleY: 0.98 }, 'out'],
      [0.76, { ...stance(1.15), rootY: -0.19, rootZ: 0.12, rootRotX: 0.28, chestRotX: 0.4, chestRotY: 0.16, headRotX: -0.36, armRX: -0.5, armRY: 0.18, reachRZ: 0.22, armLX: 0.34, armLZ: 0.34 }],
      [1, {}],
    ]),
    hammerRush: attack([
      [0, {}],
      [0.28, { ...stance(0.8), rootY: -0.18, rootRotX: 0.22, rootRotY: -0.3, chestRotY: -0.95, headRotX: -0.16, headRotY: 1.0, armRX: 0.5, armRY: -1.3, reachRZ: -0.2, toolRZ: 0.7, armLX: -0.8, armLY: 0.3 }, 'out'],
      [0.4, { ...stance(1.1), rootY: 0.04, rootZ: 0.18, rootRotX: 0.08, chestRotX: -0.06, chestRotY: 0.24, headRotY: -0.2, armRX: -0.5, armRY: -0.06, reachRZ: 0.4, reachRY: 0.1, toolZ: 0.16, toolRZ: 0.7, armLX: 0.4, scaleZ: 1.08 }, 'in'],
      [0.56, { rootY: 0.24, rootZ: 0.14, rootRotX: -0.16, rootRotY: 0.3, chestRotX: -0.26, chestRotY: 0.8, headRotY: -0.8, armRX: -2.0, armRY: 0.6, reachRY: 0.22, toolRZ: 0.7, armLX: 0.8, armLZ: 0.4, legLX: -0.6, legLiftL: 0.16, legRX: 0.4, scaleY: 1.05 }, 'out'],
      [0.76, { ...stance(0.9), rootY: -0.12, rootRotX: 0.12, chestRotX: 0.2, chestRotY: 0.4, armRX: -0.6, armRY: 0.4, armLX: 0.2 }],
      [1, {}],
    ]),
    hammerQuake: attack([
      [0, HAMMER_COIL],
      [0.24, { ...HAMMER_COIL, rootY: 0.36, rootRotX: -0.28, legLX: -0.8, legRX: -0.6, legOffLZ: 0.1, legOffRZ: -0.06, legLiftL: 0.24, legLiftR: 0.2, scaleY: 1.08 }, 'out'],
      [0.4, { ...stance(1.35), rootY: -0.3, rootZ: 0.18, rootRotX: 0.38, chestRotX: 0.5, chestRotY: 0.18, headRotX: -0.5, armRX: -0.52, armRY: 0.2, reachRZ: 0.32, toolZ: 0.14, armLX: 0.6, armLZ: 0.6, scaleY: 0.82, scaleX: 1.1, scaleZ: 1.08 }, 'in'],
      [0.48, { ...stance(1.35), rootY: -0.2, rootZ: 0.18, rootRotX: 0.34, chestRotX: 0.44, chestRotY: 0.18, headRotX: -0.42, armRX: -0.56, armRY: 0.2, reachRZ: 0.3, toolZ: 0.12, armLX: 0.6, armLZ: 0.6, scaleY: 0.98 }, 'out'],
      [0.8, { ...stance(1.2), rootY: -0.2, rootZ: 0.14, rootRotX: 0.3, chestRotX: 0.42, chestRotY: 0.16, headRotX: -0.38, armRX: -0.5, armRY: 0.18, reachRZ: 0.24, armLX: 0.44, armLZ: 0.44 }],
      [1, {}],
    ], { fadeIn: 0.05 }),
    chargeHammer: keyed(0.46, [[0, {}], [1, HAMMER_COIL, 'out']], { fadeIn: 0.14 }),

    // ── Shared heavy moves ─────────────────────────────────────────────────
    chargeHold: keyed(0.34, [[0, {}], [1, COIL, 'out']], { fadeIn: 0.1 }),
    riposte: attack([
      [0, {}],
      [0.2, { ...COIL, rootY: -0.18, chestRotY: -1.0, headRotY: 0.86, armRY: 0.9, reachRZ: -0.24, toolZ: -0.86, scaleY: 0.94 }, 'out'],
      [0.32, { ...COIL, rootY: -0.2, chestRotY: -1.05, headRotY: 0.9, armRY: 0.94, reachRZ: -0.26, toolZ: -0.92, scaleY: 0.93 }],
      [0.4, { ...stance(1.35), rootY: -0.06, rootZ: 0.32, rootRotX: 0.3, chestRotY: 0.8, headRotY: -0.6, headRotX: -0.24, armRX: -0.42, armRY: -0.5, reachRZ: 0.5, toolZ: 0.8, armLX: 0.9, armLZ: 0.36, scaleZ: 1.14, scaleY: 0.95 }, 'in'],
      [0.62, { ...stance(1.35), rootY: -0.05, rootZ: 0.34, rootRotX: 0.3, chestRotY: 0.86, headRotY: -0.64, headRotX: -0.24, armRX: -0.48, armRY: -0.52, reachRZ: 0.48, toolZ: 0.82, armLX: 0.9, armLZ: 0.36 }, 'out'],
      [0.78, { ...stance(0.8), rootY: -0.06, rootZ: 0.02, chestRotY: -0.64, headRotY: 0.5, armRX: -0.2, armRY: -0.5, toolZ: -0.2, armLX: -0.3 }, 'out'],
      [1, {}],
    ]),
    plungeFall: keyed(0.3, [
      [0, {}],
      [1, { rootRotX: 0.22, chestRotX: -0.16, headRotX: 0.24, armRX: -2.3, armRY: 0.4, reachRY: 0.18, toolRX: 0.5, armLX: -1.7, armLY: -0.3, reachLY: 0.12, legLX: -0.7, legRX: 0.4, legLiftL: 0.18, legLiftR: 0.1, scaleY: 1.05 }, 'out'],
    ], { fadeIn: 0.1 }),
    plungeLand: attack([
      [0, {}],
      [0.4, { ...stance(1.1), rootY: -0.2, rootZ: 0.12, rootRotX: 0.3, chestRotX: 0.38, chestRotY: 0.2, headRotX: -0.4, armRX: -0.2, armRY: 0.2, reachRZ: 0.24, armLX: 0.4, armLZ: 0.4, scaleY: 0.88, scaleX: 1.08, scaleZ: 1.06 }],
      [0.5, { ...stance(1.1), rootY: -0.16, rootZ: 0.12, rootRotX: 0.26, chestRotX: 0.34, chestRotY: 0.2, headRotX: -0.36, armRX: -0.26, armRY: 0.2, reachRZ: 0.24, armLX: 0.4, armLZ: 0.4 }, 'out'],
      [0.7, { ...stance(1), rootY: -0.14, rootZ: 0.1, rootRotX: 0.22, chestRotX: 0.3, chestRotY: 0.18, headRotX: -0.3, armRX: -0.22, armRY: 0.2, reachRZ: 0.2, armLX: 0.36, armLZ: 0.34 }],
      [1, {}],
    ], { fadeIn: 0.03 }),
    spin: attack([
      [0, {}],
      [0.28, { ...stance(0.4), rootY: -0.12, rootRotX: 0.08, rootRotY: -0.8, chestRotY: -0.6, headRotY: 0.7, armRX: -0.1, armRY: -0.7, armLX: -0.3 }, 'out'],
      [0.4, { rootY: 0.02, rootRotY: 1.7, chestRotY: 0.1, armRX: -0.02, armRY: -0.5, armRZ: -0.1, reachRZ: 0.1, armLX: -0.3, armLZ: 0.8, legLiftR: 0.1, legRX: 0.3, scaleX: 1.04, scaleZ: 1.04 }, 'in'],
      [0.6, { rootY: 0.06, rootRotY: 5.5, chestRotY: 0.24, armRX: 0, armRY: -0.4, armRZ: -0.1, reachRZ: 0.12, armLX: -0.3, armLZ: 1.0, legLiftR: 0.14, legRX: 0.4, scaleX: 1.04, scaleZ: 1.04 }, 'linear'],
      [0.74, { ...stance(0.9), rootY: -0.12, rootRotX: 0.1, rootRotY: TAU, chestRotY: 0.6, headRotY: -0.5, armRX: 0.05, armRY: 0.5, armLX: 0.3, armLZ: 0.5 }, 'out'],
      [0.7401, { ...stance(0.9), rootY: -0.12, rootRotX: 0.1, chestRotY: 0.6, headRotY: -0.5, armRX: 0.05, armRY: 0.5, armLX: 0.3, armLZ: 0.5 }, 'linear'],
      [1, {}],
    ]),

    // ── Blaster ────────────────────────────────────────────────────────────
    shoot: attack([
      [0, { chestRotY: -0.1, armRX: -0.2, armRY: 0.24, headRotY: 0.1 }],
      [0.36, { chestRotY: -0.16, headRotY: 0.14, armRX: -0.22, armRY: 0.3, reachRZ: 0.12, reachRY: 0.05, armLX: -0.5, armLY: -0.2 }, 'out'],
      [0.44, { rootZ: -0.05, rootRotX: -0.05, chestRotX: -0.08, chestRotY: -0.24, headRotY: 0.2, armRX: -0.62, armRY: 0.26, reachRZ: -0.06, reachRY: 0.08, armLX: -0.56, armLY: -0.2 }, 'out'],
      [0.66, { chestRotY: -0.16, headRotY: 0.14, armRX: -0.24, armRY: 0.3, reachRZ: 0.1, reachRY: 0.05, armLX: -0.5, armLY: -0.2 }],
      [1, {}],
    ], { runs: true, fadeIn: 0.05 }),
    chargeAim: keyed(0.34, [
      [0, {}],
      [1, { ...stance(0.5), rootY: -0.07, chestRotY: -0.3, headRotY: 0.26, armRX: -0.2, armRY: 0.42, reachRZ: 0.14, reachRY: 0.05, armLX: -0.72, armLY: -0.4, reachLZ: 0.14 }, 'out'],
    ], { fadeIn: 0.1 }),
    shootHeavy: attack([
      [0, { ...stance(0.5), rootY: -0.07, chestRotY: -0.3, headRotY: 0.26, armRX: -0.2, armRY: 0.42, reachRZ: 0.14, armLX: -0.72, armLY: -0.4 }],
      [0.38, { ...stance(0.6), rootY: -0.09, chestRotY: -0.3, headRotY: 0.26, armRX: -0.2, armRY: 0.42, reachRZ: 0.18, armLX: -0.72, armLY: -0.4 }],
      [0.48, { ...stance(1.1), rootY: -0.08, rootZ: -0.18, rootRotX: -0.2, chestRotX: -0.24, chestRotY: -0.5, headRotY: 0.44, armRX: -1.15, armRY: 0.3, reachRZ: -0.14, reachRY: 0.14, armLX: -0.9, armLZ: 0.4 }, 'out'],
      [0.7, { ...stance(1), rootY: -0.1, rootZ: -0.12, rootRotX: -0.06, chestRotX: -0.06, chestRotY: -0.4, headRotY: 0.34, armRX: -0.6, armRY: 0.34, armLX: -0.6 }],
      [1, {}],
    ], { fadeIn: 0.04 }),

    // ── Survival ───────────────────────────────────────────────────────────
    drink: keyed(1.05, [
      [0, {}],
      [0.2, { chestRotX: 0.04, headRotX: 0.06, armRX: -0.5, armRY: 0.55, reachRZ: 0.02, armLX: -0.1 }, 'out'],
      [0.36, { rootRotX: -0.03, chestRotX: -0.16, headRotX: -0.34, armRX: -0.98, armRY: 0.86, reachRY: 0.1, reachRZ: 0.06, armLX: 0.12, armLZ: 0.16 }, 'both'],
      [0.62, { rootRotX: -0.05, chestRotX: -0.22, headRotX: -0.46, armRX: -1.1, armRY: 0.9, reachRY: 0.13, reachRZ: 0.06, armLX: 0.14, armLZ: 0.18 }],
      [0.8, { chestRotX: 0.02, headRotX: 0.04, armRX: -0.42, armRY: 0.4 }],
      [1, {}],
    ], { runs: true, fadeIn: 0.12, fadeOut: 0.18 }),
    flinch: keyed(0.44, [
      [0, {}],
      [0.2, { ...stance(-0.5), rootZ: -0.08, rootRotX: -0.22, chestRotX: -0.3, chestRotY: 0.24, headRotX: 0.34, headRotZ: 0.12, armLX: -0.5, armLZ: 0.6, armRX: -0.5, armRZ: -0.5, scaleY: 0.97 }, 'out'],
      [0.5, { ...stance(-0.5), rootY: -0.07, rootZ: -0.04, rootRotX: 0.06, chestRotX: 0.16, headRotX: 0.1, armLX: -0.2, armLZ: 0.3, armRX: -0.2, armRZ: -0.2 }],
      [1, {}],
    ], { fadeIn: 0.03, fadeOut: 0.16 }),
    knockdown: keyed(1.3, [
      [0, {}],
      [0.1, { rootY: 0.26, rootRotX: -0.7, chestRotX: -0.24, headRotX: 0.42, armLX: -1.5, armLZ: 0.9, armRX: -1.5, armRZ: -0.9, legLX: -0.7, legRX: -0.45 }, 'out'],
      [0.26, { rootY: 0.02, rootRotX: -1.42, chestRotX: -0.06, headRotX: 0.24, armLX: -1.0, armLZ: 1.2, armRX: -1.0, armRZ: -1.2, legLX: -0.5, legRX: -0.2 }, 'in'],
      [0.32, { rootY: 0.05, rootRotX: -1.36, headRotX: 0.3, armLX: -1.0, armLZ: 1.1, armRX: -1.0, armRZ: -1.1, legLX: -0.7, legRX: -0.4 }, 'out'],
      [0.5, { rootY: 0, rootRotX: -1.45, headRotX: 0.2, armLX: -0.8, armLZ: 1.0, armRX: -0.8, armRZ: -1.0, legLX: -0.3, legRX: -0.2 }],
      [0.7, { rootY: -0.02, rootRotX: -0.62, chestRotX: 0.42, headRotX: 0.1, armLX: 0.5, armLZ: 0.4, armRX: 0.5, armRZ: -0.4, legLX: -1.1, legRX: -0.7 }],
      [0.84, { ...stance(0.5), rootY: -0.2, rootRotX: 0.24, chestRotX: 0.4, headRotX: -0.24, armLX: 0.1, armLZ: 0.3, armRX: 0.1, armRZ: -0.3 }],
      [1, {}],
    ], { fadeIn: 0.03, fadeOut: 0.16 }),
    parry: keyed(0.62, [
      [0, GUARD_POSE],
      [0.16, { ...stance(0.6), rootZ: 0.06, rootRotX: 0.02, chestRotY: 0.5, headRotY: -0.36, armLX: -1.35, armLY: 0.72, armLZ: 0.3, reachLZ: 0.24, reachLY: 0.1, armRX: 0.2, armRY: -0.5, reachRZ: -0.14, scaleY: 1.03 }, 'out'],
      [0.5, { ...stance(0.6), rootZ: 0.05, chestRotY: 0.58, headRotY: -0.42, armLX: -1.3, armLY: 0.86, armLZ: 0.36, reachLZ: 0.2, reachLY: 0.1, armRX: 0.1, armRY: -0.4, reachRZ: -0.1 }, 'out'],
      [1, {}],
    ], { fadeIn: 0.03, fadeOut: 0.18 }),
    guardHit: keyed(0.3, [
      [0, GUARD_POSE],
      [0.22, { ...GUARD_POSE, rootZ: -0.12, rootRotX: -0.12, chestRotX: -0.08, reachLZ: 0.02, headRotX: 0.16, scaleY: 0.97 }, 'out'],
      [1, GUARD_POSE],
    ], { fadeIn: 0.03, fadeOut: 0.1 }),
    backstep: keyed(0.52, [
      [0, {}],
      [0.14, { rootY: -0.1, rootRotX: 0.1, chestRotX: 0.12, armLX: 0.3, armRX: 0.2, scaleY: 0.95 }, 'out'],
      [0.4, { rootY: 0.17, rootRotX: -0.2, chestRotX: 0.1, headRotX: 0.1, armLX: -0.7, armLZ: 0.4, armRX: -0.3, armRZ: -0.2, legLX: -0.62, legRX: -0.34, legLiftL: 0.12, legLiftR: 0.08, scaleY: 1.03 }, 'out'],
      [0.72, { ...stance(0.7), rootY: -0.12, rootRotX: 0.1, chestRotX: 0.12, armLX: -0.2, armLZ: 0.3, armRX: 0.1, scaleY: 0.95 }, 'in'],
      [1, {}],
    ], { fadeIn: 0.05 }),
    land: keyed(0.3, [
      [0, {}],
      [0.25, { rootY: -0.13, rootRotX: 0.08, chestRotX: 0.16, headRotX: -0.08, armLX: 0.2, armLZ: 0.4, armRX: 0.16, armRZ: -0.36, scaleY: 0.93, scaleX: 1.04, scaleZ: 1.04 }, 'out'],
      [1, {}],
    ], { runs: true, fadeIn: 0.04, fadeOut: 0.14 }),
    defeat: keyed(2.3, [
      [0, {}],
      [0.1, { ...stance(-0.4), rootRotX: -0.24, chestRotX: -0.3, headRotX: 0.4, armLX: -0.6, armLZ: 0.7, armRX: -0.6, armRZ: -0.7 }, 'out'],
      [0.32, { rootY: -0.36, rootRotX: 0.14, chestRotX: 0.36, headRotX: 0.3, armLX: 0.2, armLZ: 0.1, armRX: -0.52, armRZ: -0.1, legLX: 1.3, legRX: 1.3, legOffLZ: -0.2, legOffRZ: -0.2 }, 'in'],
      [0.5, { rootY: -0.36, rootRotX: 0.16, chestRotX: 0.42, headRotX: 0.42, armLX: 0.2, armLZ: 0.1, armRX: -0.56, armRZ: -0.1, legLX: 1.3, legRX: 1.3, legOffLZ: -0.2, legOffRZ: -0.2 }],
      [0.74, { rootY: 0, rootZ: 0.3, rootRotX: 1.45, chestRotX: 0.05, headRotX: -0.1, headRotY: 0.5, armLX: -0.9, armLZ: 0.8, armRX: -1.52, armRY: -0.3, armRZ: -0.2, legLX: 0.2, legRX: 0.1 }, 'in'],
      [1, { rootY: 0, rootZ: 0.3, rootRotX: 1.5, chestRotX: 0.02, headRotX: 0, headRotY: 0.55, armLX: -0.9, armLZ: 0.9, armRX: -1.54, armRY: -0.34, armRZ: -0.2, legLX: 0.12, legRX: 0.06 }],
    ], { fadeIn: 0.1 }),
    victory: keyed(1.3, [
      [0, {}],
      [0.24, { rootY: -0.12, rootRotX: 0.1, chestRotX: 0.3, headRotX: 0.24, armRX: 0.4, armLX: 0.2, scaleY: 0.96 }, 'out'],
      [0.56, { ...stance(0.45), rootY: 0.02, chestRotX: -0.1, chestRotY: -0.2, headRotX: -0.16, armRX: -1.42, armRY: 0.05, armRZ: -0.2, reachRY: 0.2, armLX: 0.24, armLZ: 0.4, scaleY: 1.03 }, 'out'],
      [1, { ...stance(0.45), chestRotX: -0.08, chestRotY: -0.18, headRotX: -0.12, armRX: -1.42, armRY: 0.05, armRZ: -0.2, reachRY: 0.18, armLX: 0.22, armLZ: 0.34 }],
    ], { fadeIn: 0.12 }),
  }
}
