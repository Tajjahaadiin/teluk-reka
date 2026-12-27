import * as THREE from 'three'
import { OUT_OF_REACH } from './abyssSkills.ts'
import { arenaHeight, arenaShoreDistance } from './arena.ts'
import { createAbyssEffects } from './effects/abyss.ts'
import { createBeam } from './effects/beam.ts'
import { CRACK, GASH, LIGHT, RIPPLE, SCORCH, SEAL, WAVE, createMarks } from './effects/marks.ts'
import {
  CHIP,
  DROP,
  DUST,
  GLOW,
  PETAL,
  RING,
  SPARK,
  STAR,
  WISP,
  createParticles,
  type ParticleKind,
} from './effects/particles.ts'
import { createRibbon } from './effects/ribbon.ts'
import { createShield } from './effects/shield.ts'
import { createShots } from './effects/shots.ts'
import { createStrikes } from './effects/strikes.ts'
import { createSunkenEffects } from './effects/sunken.ts'
import { createWarnings } from './effects/warnings.ts'
import { CRACK as RISE_CRACK, PLUNGE_LOCK } from './kingSkills.ts'
import type { Mood } from './stage/moods.ts'
import type { Stage } from './stage/stage.ts'
import { SPIN_SKILL, WEAPONS, type BossState, type CombatEvent, type Projectile } from './types.ts'

const GOLD = 0xffc24a
const GOLD_HOT = 0xffe9a8
const TEAL = 0x35d8c6
const TEAL_HOT = 0xb4fff0
const RED = 0xff4336
const PARRY_COLOR = 0xffe066
const SHIELD_BREAK_COLOR = 0x4de8d0
/** Everything that dies here drifts towards the great coral. */
const HOMEWARD = { x: -0.326, z: -0.945 }

/** What flies around when a boss moves, by its kind. */
interface Flavour {
  main: number
  second: number
  bits: ParticleKind
}

const FLAVOURS: Record<string, Flavour> = {
  badorg: { main: 0xff8c42, second: 0x7fe6ff, bits: DROP },
  koiorg: { main: 0xffc436, second: 0xfff099, bits: SPARK },
  keporg: { main: 0xff4a3a, second: 0xffa060, bits: CHIP },
  storg: { main: 0xb45cff, second: 0xf2bdff, bits: STAR },
  penyorg: { main: 0x2fe59a, second: 0xb6ffdc, bits: SPARK },
  mantorg: { main: 0x3fd6ff, second: 0xc8f8ff, bits: WISP },
  gurtorg: { main: 0xff2f55, second: 0x3ef2d6, bits: WISP },
  hiorg: { main: 0x4fc3e8, second: 0xd4f6ff, bits: DROP },
  uborg: { main: 0xff8fd0, second: 0xb99aff, bits: SPARK },
  lentorg: { main: 0xffb04a, second: 0xffe6a8, bits: SPARK },
  kudorg: { main: 0xff7a5c, second: 0xffd2b4, bits: CHIP },
  nagorg: { main: 0x35e0c0, second: 0xc4fff2, bits: DROP },
  samorg: { main: 0x8fb8ff, second: 0xffdca0, bits: DROP },
}

/** Attacks in which the boss itself is the projectile. */
const CHARGES = new Set<string>([
  'dash', 'blitz', 'shell_spin', 'divebomb', 'thunder_iaijutsu', 'reactor_ricochet', 'crescent_strafe', 'abyssal_blink_slam', 'jaw_snap', 'lance_waltz', 'king_combo', 'riposte', 'sky_plunge',
])
const TREMORS = new Set<string>(['quake', 'cataclysm', 'magma_fissure', 'slam', 'coral_lances', 'maw_devour', 'anchor_chains', 'depth_charges'])
const WHIRLS = new Set<string>(['vortex', 'maelstrom_orbit', 'nova', 'prism_laser_sweep', 'barrage', 'storm_rain', 'sting_ring', 'lure_swarm', 'tide_call', 'closing_sea', 'no_surface', 'lighthouse'])
/** How each weapon of the deep cuts, told by the colour of its slash. */
const CUTS: Record<number, 'blades' | 'sword' | 'hammer'> = {
  [WEAPONS.tide_blades.slashColor]: 'blades',
  [WEAPONS.abyss_sword.slashColor]: 'sword',
  [WEAPONS.anchor_hammer.slashColor]: 'hammer',
}

export interface CombatVfx {
  root: THREE.Group
  /** Dust takes the colour of the territory's sand and light. */
  setMood(mood: Mood): void
  /** Height of the boss's middle and top above its position. */
  setBody(middle: number, top: number): void
  emit(event: CombatEvent): void
  update(dt: number, boss: BossState, hero: { x: number; y: number; z: number }, camera: THREE.Vector3): void
  setShield(active: boolean, parryWindow: boolean, x: number, y: number, z: number, fromX: number, fromZ: number): void
  /** Where the weapon is this frame; heat 0 leaves no trail. */
  blade(base: THREE.Vector3, tip: THREE.Vector3, heat: number, color: THREE.Color): void
  /** The same for the blade in the other hand. */
  twin(base: THREE.Vector3, tip: THREE.Vector3, heat: number, color: THREE.Color): void
  /** Power gathering in the weapon while a heavy blow is held, 0..1. */
  charge(dt: number, tip: THREE.Vector3, share: number): void
  footstep(x: number, y: number, z: number, speed: number, dirX: number, dirZ: number): void
  landing(x: number, y: number, z: number, speed: number): void
  /** The helmet or the boots come down in a roll; `weight` 1 is the whole body. */
  tumble(x: number, y: number, z: number, dirX: number, dirZ: number, weight: number): void
  shots(projectiles: readonly Projectile[], time: number): void
  /** The beaten hero turns into golden dust; `gone` runs to 1, then only a glimmer stays. */
  rest(dt: number, x: number, y: number, z: number, gone: number): void
  /** The boss shows itself: its cry pushes sand and air away. */
  roar(x: number, z: number, color: number): void
  clear(): void
}

export function createCombatVfx(stage: Pick<Stage, 'textures' | 'fx' | 'flash'>): CombatVfx {
  const { textures, fx, flash } = stage
  const root = new THREE.Group()
  root.name = 'CombatVfx'

  const particles = createParticles()
  const marks = createMarks(textures)
  const warnings = createWarnings(textures)
  const strikes = createStrikes(textures.noise)
  const ribbon = createRibbon()
  const twin = createRibbon()
  const abyss = createAbyssEffects()
  const sunken = createSunkenEffects()
  const shield = createShield(textures.noise)
  const ward = createShield(textures.noise, { color: 0x7fb8ff, power: 0.85 })
  const beam = createBeam(textures.noise)
  const shots = createShots(textures.noise)
  ribbon.setNoise(textures.noise)
  twin.setNoise(textures.noise)
  abyss.setNoise(textures.noise)
  sunken.setNoise(textures.noise)
  root.add(marks.mesh, warnings.mesh, strikes.root, ribbon.mesh, twin.mesh, shield.mesh, ward.mesh, beam.root, shots.root, abyss.root, sunken.root, particles.mesh)

  const { burst } = particles
  const hero = new THREE.Vector3(0, 0, 12)
  const eye = new THREE.Vector3(0, 3, 18)
  const boss = { x: 0, y: 1, z: -10, radius: 1.6, lift: 0, state: 'intro' as BossState['state'], known: false, sweeps: false, king: false, veiled: false }
  const body = { middle: 1.2, top: 2.2 }
  const weapon = { color: TEAL, tipX: 0, tipY: 1, tipZ: 11, dirX: 0, dirY: 0, dirZ: -1 }
  const light = new THREE.Color()
  const tint = new THREE.Color()
  let dustColor = 0xbca379
  let stoneColor = 0x9b9486

  // --- building blocks -------------------------------------------------------

  /** Dust thrown outwards along the ground. */
  function dust(x: number, z: number, count: number, radius: number, speed: number, size: number, life = 1.1) {
    burst({
      kind: DUST, count, x, y: arenaHeight(x, z) + 0.12, z, spread: radius, flat: true,
      speed: [speed * 0.35, speed], lift: [0.2, 0.9], drag: 3.4, gravity: -0.12,
      life: [life * 0.6, life * 1.25], size: [size * 0.6, size * 1.3], color: dustColor,
    })
  }

  function chips(x: number, z: number, count: number, radius: number, speed: number, size = 0.075) {
    burst({
      kind: CHIP, count, x, y: arenaHeight(x, z) + 0.08, z, spread: radius, flat: true, dirY: 1, cone: 1.05,
      speed: [speed * 0.4, speed], gravity: 15, life: [0.8, 1.7], size: [size * 0.5, size * 1.4], color: stoneColor, color2: dustColor,
    })
  }

  function sparks(
    x: number, y: number, z: number, count: number, color: number, speed: number,
    aim?: { x: number; y: number; z: number; cone: number }, size = 0.026, life = 0.42,
  ) {
    burst({
      kind: SPARK, count, x, y, z, spread: 0.12,
      dirX: aim?.x, dirY: aim?.y, dirZ: aim?.z, cone: aim?.cone,
      speed: [speed * 0.25, speed], life: [life * 0.4, life * 1.2], size: [size * 0.7, size * 1.5],
      color, color2: GOLD_HOT, power: 3.4, gravity: 9, drag: 2.6,
    })
  }

  function star(x: number, y: number, z: number, size: number, color: number, life = 0.2, power = 2.6) {
    burst({ kind: STAR, count: 1, x, y, z, speed: 0, life, size, color, power })
  }

  function halo(x: number, y: number, z: number, size: number, color: number, life = 0.3, power = 1.5) {
    burst({ kind: RING, count: 1, x, y, z, speed: 0, life, size, color, power })
  }

  /** The ground gives way: cracks, dust, rubble and light. */
  function rupture(x: number, z: number, radius: number, color: number, force: number) {
    const y = arenaHeight(x, z)
    marks.add(CRACK, x, y, z, radius, color, 4.2 + force, 0.9 + force * 0.4)
    marks.add(WAVE, x, y, z, radius * 1.75, color, 0.55, 0.9)
    dust(x, z, Math.round(10 + radius * 6), radius * 0.45, 4.4 + radius * 1.5, 0.55 + radius * 0.17, 1.35)
    chips(x, z, Math.round(8 + radius * 6), radius * 0.45, 5.2 + radius * 0.9, 0.07 + radius * 0.012)
    sparks(x, y + 0.2, z, Math.round(8 + radius * 5), color, 7 + radius, { x: 0, y: 1, z: 0, cone: 1.05 })
  }

  /** Point on the boss's skin that faces a direction. */
  function skin(dirX: number, dirZ: number, depth = 0.82) {
    return { x: boss.x - dirX * boss.radius * depth, z: boss.z - dirZ * boss.radius * depth }
  }

  // --- events ----------------------------------------------------------------

  function slash(event: Extract<CombatEvent, { type: 'slash' }>) {
    const { x, y, z, yaw, range, comboStep, kind = 'light', charge = 0 } = event
    const floor = y - 0.9
    const dirX = Math.sin(yaw)
    const dirZ = Math.cos(yaw)
    const at = (d: number) => ({ x: x + dirX * d, z: z + dirZ * d })
    const color = weapon.color
    const spear = event.color !== WEAPONS.fists.slashColor
    const cut = CUTS[event.color]

    if (event.spin) {
      strikes.add('ring', { x, y: floor + 0.95, z, color, life: 0.52, from: range * 0.5, to: range * 1.02, stretch: 1.7, power: 1.5 })
      strikes.add('ring', { x, y: floor + 0.62, z, color: GOLD, life: 0.42, from: range * 0.35, to: range * 0.84, stretch: 1, power: 0.7, roll: 0.14 })
      marks.add(WAVE, x, floor, z, range * 1.22, color, 0.62, 1.2)
      marks.add(LIGHT, x, floor, z, range * 1.3, color, 0.5, 0.7)
      dust(x, z, 30, range * 0.4, 8, 0.8, 1.2)
      burst({ kind: WISP, count: 16, x, y: floor + 0.8, z, spread: range * 0.6, flat: true, speed: [1.5, 4], lift: [0.5, 1.8], life: [0.4, 0.9], size: [0.3, 0.7], color, power: 0.8, drag: 2 })
      sparks(x, floor + 0.9, z, 40, color, 15, undefined, 0.028, 0.5)
      flash(color, x, floor + 1.5, z, 20, 0.42, 12)
      return
    }

    if (kind === 'plunge') {
      rupture(x + dirX * 0.7, z + dirZ * 0.7, 2.2, color, 1)
      strikes.add('dome', { x, y: floor + 0.2, z, color, life: 0.4, from: 0.9, to: 3, power: 0.5 })
      flash(color, x, floor + 1.6, z, 13, 0.36, 12)
      return
    }

    if (kind === 'critical') {
      const p = at(0.7)
      strikes.add('pierce', { x: p.x, y: y + 0.05, z: p.z, color: GOLD, life: 0.42, from: 1.3, to: 2.3, stretch: range * 1.5, yaw, power: 1.8 })
      marks.add(SEAL, x, floor, z, 1.7, GOLD, 1.2, 1.1)
      return
    }

    if (cut) {
      if (cut === 'blades') twinCut(event, floor, color)
      else if (cut === 'sword') greatCut(event, floor, color)
      else hammerBlow(event, floor, color)
      return
    }

    if (kind === 'heavy') {
      const reach = range * (1.05 + charge * 0.5)
      const p = at(0.6)
      const full = charge >= 0.98
      const hot = full ? GOLD : color
      if (spear) {
        strikes.add('pierce', { x: p.x, y: y + 0.02, z: p.z, color: hot, life: 0.34 + charge * 0.12, from: 0.9 + charge * 0.5, to: 1.5 + charge, stretch: reach + 0.7, yaw, power: 1.2 + charge * 0.7 })
        const mid = at(reach * 0.55)
        marks.add(GASH, mid.x, floor, mid.z, reach * 0.6, hot, 3.2, 0.9 + charge * 0.6, yaw)
        const tip = at(reach * 0.86)
        halo(tip.x, y, tip.z, 0.7 + charge * 0.5, hot, 0.28, 1.4)
        burst({ kind: DUST, count: 9 + Math.round(charge * 10), x: mid.x, y: floor + 0.15, z: mid.z, spread: reach * 0.4, flat: true, dirX, dirZ, dirY: 0.1, cone: 0.7, speed: [2, 7], drag: 3, life: [0.6, 1.3], size: [0.35, 0.8], color: dustColor })
        sparks(p.x, y, p.z, 16 + Math.round(charge * 22), hot, 18, { x: dirX, y: 0.05, z: dirZ, cone: 0.35 })
      } else {
        const fist = at(1.25)
        strikes.add('pierce', { x: p.x, y: y + 0.05, z: p.z, color: hot, life: 0.3, from: 1.2, to: 2.1 + charge, stretch: reach, yaw, power: 1.2 + charge * 0.6 })
        strikes.add('dome', { x: fist.x, y, z: fist.z, color: hot, life: 0.32, from: 0.3, to: 1.5 + charge * 1.3, power: 1 })
        halo(fist.x, y, fist.z, 0.9 + charge * 0.5, hot, 0.3, 1.5)
        sparks(fist.x, y, fist.z, 18 + Math.round(charge * 20), hot, 15, { x: dirX, y: 0.1, z: dirZ, cone: 0.8 })
      }
      if (charge > 0.45) {
        const crack = at(spear ? reach * 0.8 : 1.5)
        rupture(crack.x, crack.z, 1.2 + charge * 1.1, hot, charge)
        fx.aberration = Math.max(fx.aberration, charge * 0.6)
      } else {
        const p2 = at(1.2)
        dust(p2.x, p2.z, 9, 0.5, 5, 0.55)
      }
      if (full) burst({ kind: PETAL, count: 18, x: p.x, y, z: p.z, spread: 0.5, dirX, dirY: 0.3, dirZ, cone: 0.9, speed: [2, 7], drag: 2.2, gravity: 0.8, life: [0.9, 2], size: [0.05, 0.1], color: GOLD, color2: GOLD_HOT, power: 1.7 })
      flash(hot, p.x + dirX, y + 0.5, p.z + dirZ, 15 + charge * 16, 0.3, 11)
      return
    }

    if (kind === 'dash') {
      const p = at(0.4)
      strikes.add('pierce', { x: p.x, y: y - 0.05, z: p.z, color, life: 0.32, from: spear ? 0.8 : 1.1, to: spear ? 1.4 : 1.8, stretch: range + (spear ? 0.7 : 0.2), yaw, power: 1.2 })
      const tip = at(range * 0.8)
      halo(tip.x, y, tip.z, 1, color, 0.26, 1.4)
      burst({ kind: DUST, count: 12, x, y: floor + 0.12, z, spread: 0.5, flat: true, dirX: -dirX, dirY: 0.12, dirZ: -dirZ, cone: 0.8, speed: [1, 5], drag: 3, life: [0.6, 1.3], size: [0.35, 0.75], color: dustColor })
      sparks(p.x, y, p.z, 14, color, 16, { x: dirX, y: 0.04, z: dirZ, cone: 0.4 })
      return
    }

    // The light combo: the blade's own trail does most of the work.
    if (spear) {
      if (comboStep < 2) {
        strikes.add('crescent', { floor,
          x: x - dirX * 0.2, y: y - 0.02, z: z - dirZ * 0.2, color, life: 0.3, from: range * 0.62, to: range * 0.94,
          yaw, roll: comboStep === 0 ? 0.24 : -0.26, vx: dirX * 2.2, vz: dirZ * 2.2, power: 0.75,
        })
        sparks(x + dirX * range * 0.6, y, z + dirZ * range * 0.6, 8, color, 7, { x: comboStep === 0 ? -dirZ : dirZ, y: 0.2, z: comboStep === 0 ? dirX : -dirX, cone: 0.7 })
      } else {
        const p = at(range * 0.72)
        strikes.add('crescent', { floor, x: x + dirX * 0.3, y: y + 0.1, z: z + dirZ * 0.3, color, life: 0.32, from: range * 0.6, to: range * 0.95, yaw, roll: Math.PI / 2, power: 1.1 })
        marks.add(GASH, p.x, floor, p.z, 1.9, color, 3, 1, yaw)
        rupture(p.x, p.z, 1.15, color, 0.3)
        flash(color, p.x, floor + 1, p.z, 15, 0.3, 10)
      }
      return
    }
    const fist = at(1.05)
    if (comboStep < 2) {
      strikes.add('pierce', { x: x + dirX * 0.45, y: y + 0.08, z: z + dirZ * 0.45, color, life: 0.2, from: 0.7, to: 1.25, stretch: range * 0.62, yaw, power: 1 })
      halo(fist.x, y + 0.05, fist.z, 0.62, color, 0.2, 1.3)
      sparks(fist.x, y + 0.05, fist.z, 7, color, 8, { x: dirX, y: 0.1, z: dirZ, cone: 0.7 })
    } else {
      strikes.add('crescent', { floor, x: x + dirX * 0.35, y: y + 0.15, z: z + dirZ * 0.35, color, life: 0.3, from: 1, to: 1.75, yaw, roll: Math.PI / 2, vy: 2.4, power: 1.2 })
      halo(fist.x, y + 0.5, fist.z, 1.2, color, 0.26, 1.5)
      sparks(fist.x, y + 0.3, fist.z, 18, color, 12, { x: dirX * 0.4, y: 1, z: dirZ * 0.4, cone: 0.55 })
      dust(x + dirX * 0.6, z + dirZ * 0.6, 9, 0.4, 4, 0.5)
    }
  }

  type Slash = Extract<CombatEvent, { type: 'slash' }>

  /** Two sickles: thin, quick crescents that cross each other. */
  function twinCut({ x, y, z, yaw, range, comboStep, kind = 'light', charge = 0 }: Slash, floor: number, color: number) {
    const dirX = Math.sin(yaw)
    const dirZ = Math.cos(yaw)
    const cross = (from: number, to: number, power: number, speed: number, life: number, roll: number, ahead = 0) => {
      for (const side of [1, -1]) {
        strikes.add('crescent', { floor, x: x + dirX * ahead, y: y + 0.02, z: z + dirZ * ahead, color, life, from, to, yaw: yaw + side * 0.12, roll: side * roll, vx: dirX * speed, vz: dirZ * speed, power })
      }
    }
    if (kind === 'heavy') {
      const hot = charge >= 0.98 ? GOLD : color
      strikes.add('ring', { x, y: floor + 0.95, z, color: hot, life: 0.4, from: range * 0.45, to: range * (0.95 + charge * 0.35), stretch: 1.2, power: 1.2 + charge * 0.5 })
      cross(range * 0.6, range * (1 + charge * 0.4), 0.9 + charge * 0.5, 3 + charge * 7, 0.36, 0.5, 0.3)
      marks.add(WAVE, x, floor, z, range * (1.1 + charge * 0.4), hot, 0.5, 1)
      dust(x, z, 16 + Math.round(charge * 10), 0.6, 6, 0.6)
      burst({ kind: DROP, count: 26, x, y, z, spread: range * 0.5, flat: true, speed: [3, 9], lift: [1, 4], gravity: 11, life: [0.4, 0.9], size: [0.02, 0.05], color: 0xd6fff8, color2: color, power: 1.6 })
      sparks(x, y, z, 26, hot, 15)
      flash(hot, x, y + 0.8, z, 13 + charge * 12, 0.3, 10)
      return
    }
    if (kind === 'dash' || comboStep === 2) {
      const far = kind === 'dash' ? range * 0.35 : 0.2
      cross(range * 0.5, range * 0.98, 1.15, 4.5, 0.3, 0.82, far)
      const p = { x: x + dirX * (range * 0.72 + far * 0.4), z: z + dirZ * (range * 0.72 + far * 0.4) }
      for (const side of [1, -1]) marks.add(GASH, p.x, floor, p.z, 1.35, color, 2.4, 0.8, yaw + side * 0.75)
      halo(p.x, y, p.z, 1.1, color, 0.26, 1.4)
      sparks(p.x, y, p.z, 22, color, 14, { x: dirX, y: 0.35, z: dirZ, cone: 0.9 })
      burst({ kind: DROP, count: 12, x: p.x, y, z: p.z, spread: 0.3, dirX, dirY: 0.5, dirZ, cone: 0.9, speed: [2, 8], gravity: 11, life: [0.35, 0.8], size: [0.02, 0.045], color: 0xd6fff8, color2: color, power: 1.6 })
      dust(p.x, p.z, 8, 0.4, 4, 0.45)
      return
    }
    const side = comboStep === 0 ? 1 : -1
    strikes.add('crescent', { floor, x, y: y + 0.02, z, color, life: 0.22, from: range * 0.62, to: range * 0.95, yaw, roll: side * 0.34, vx: dirX * 3, vz: dirZ * 3, power: 0.8 })
    strikes.add('crescent', { floor, x, y: y - 0.16, z, color, life: 0.27, from: range * 0.5, to: range * 0.82, yaw: yaw + side * 0.16, roll: side * 0.16, vx: dirX * 2, vz: dirZ * 2, power: 0.45 })
    sparks(x + dirX * range * 0.6, y, z + dirZ * range * 0.6, 7, color, 9, { x: -dirZ * side, y: 0.2, z: dirX * side, cone: 0.6 })
  }

  /** The greatsword drags a wall of dark water behind it. */
  function greatCut({ x, y, z, yaw, range, comboStep, kind = 'light', charge = 0 }: Slash, floor: number, color: number) {
    const dirX = Math.sin(yaw)
    const dirZ = Math.cos(yaw)
    const at = (d: number) => ({ x: x + dirX * d, z: z + dirZ * d })
    const full = charge >= 0.98
    const hot = full ? GOLD : color
    const spray = (count: number, speed: number, up: number) => {
      const p = at(range * 0.5)
      burst({ kind: DROP, count, x: p.x, y, z: p.z, spread: range * 0.4, dirX, dirY: up, dirZ, cone: 1, speed: [speed * 0.3, speed], gravity: 12, life: [0.5, 1.1], size: [0.025, 0.06], color: 0xd2e2ff, color2: color, power: 1.5 })
    }
    if (kind === 'heavy') {
      const reach = range * (1.02 + charge * 0.45)
      const mid = at(reach * 0.55)
      const tip = at(reach * 0.85)
      strikes.add('crescent', { floor, x, y: y + 0.05, z, color: hot, life: 0.42, from: range * 0.7, to: reach * 1.08, yaw, roll: 0.42, vx: dirX * (4 + charge * 8), vz: dirZ * (4 + charge * 8), power: 1.4 + charge * 0.6 })
      strikes.add('crescent', { floor, x, y: y - 0.2, z, color, life: 0.5, from: range * 0.5, to: reach * 0.9, yaw: yaw - 0.1, roll: 0.24, vx: dirX * 3, vz: dirZ * 3, power: 0.7 })
      marks.add(GASH, mid.x, floor, mid.z, reach * 0.62, hot, 3.6, 1.1 + charge * 0.6, yaw + 0.35)
      dust(mid.x, mid.z, 16, 1, 6.5, 0.75, 1.3)
      chips(mid.x, mid.z, 10 + Math.round(charge * 12), 1, 6)
      spray(22 + Math.round(charge * 20), 11, 0.6)
      sparks(tip.x, y, tip.z, 22 + Math.round(charge * 24), hot, 17, { x: dirX, y: 0.2, z: dirZ, cone: 0.7 })
      if (charge > 0.45) {
        rupture(tip.x, tip.z, 1.3 + charge * 1.2, hot, charge)
        strikes.add('dome', { x: tip.x, y: floor + 0.3, z: tip.z, color: hot, life: 0.36, from: 0.6, to: 2.2 + charge, power: 0.7 })
        fx.aberration = Math.max(fx.aberration, charge * 0.65)
      }
      flash(hot, mid.x, y + 0.7, mid.z, 18 + charge * 18, 0.34, 12)
      return
    }
    if (kind === 'dash') {
      strikes.add('crescent', { floor, x: x + dirX * 0.5, y: y + 0.3, z: z + dirZ * 0.5, color, life: 0.36, from: range * 0.5, to: range * 0.98, yaw, roll: 0.95, vx: dirX * 4, vy: 2.2, vz: dirZ * 4, power: 1.25 })
      const p = at(range * 0.55)
      marks.add(GASH, p.x, floor, p.z, range * 0.5, color, 3, 1, yaw)
      dust(p.x, p.z, 14, 0.7, 5.5, 0.65)
      spray(18, 10, 1.1)
      sparks(p.x, floor + 0.3, p.z, 20, color, 14, { x: dirX * 0.6, y: 1, z: dirZ * 0.6, cone: 0.5 })
      return
    }
    if (comboStep === 2) {
      const p = at(range * 0.7)
      strikes.add('crescent', { floor, x: x + dirX * 0.3, y: y + 0.15, z: z + dirZ * 0.3, color, life: 0.38, from: range * 0.62, to: range, yaw, roll: Math.PI / 2, power: 1.35 })
      marks.add(GASH, p.x, floor, p.z, 2.7, color, 3.6, 1.2, yaw)
      rupture(p.x, p.z, 1.7, color, 0.55)
      spray(20, 10, 1)
      flash(color, p.x, floor + 1.1, p.z, 22, 0.34, 11)
      fx.aberration = Math.max(fx.aberration, 0.3)
      return
    }
    const side = comboStep === 0 ? 1 : -1
    strikes.add('crescent', { floor, x: x - dirX * 0.2, y: y - 0.02, z: z - dirZ * 0.2, color, life: 0.36, from: range * 0.62, to: range * 0.99, yaw, roll: side * 0.2, vx: dirX * 2.6, vz: dirZ * 2.6, power: 1.1 })
    strikes.add('crescent', { floor, x: x - dirX * 0.3, y: y - 0.22, z: z - dirZ * 0.3, color, life: 0.46, from: range * 0.46, to: range * 0.84, yaw: yaw + side * 0.14, roll: side * 0.1, vx: dirX * 1.6, vz: dirZ * 1.6, power: 0.55 })
    const p = at(range * 0.55)
    dust(p.x, p.z, 9, 0.9, 4.2, 0.55)
    spray(10, 8, 0.4)
    sparks(p.x, y, p.z, 10, color, 10, { x: -dirZ * side, y: 0.2, z: dirX * side, cone: 0.7 })
  }

  /** The anchor: every blow ends in the ground, or at least shakes it. */
  function hammerBlow({ x, y, z, yaw, range, comboStep, kind = 'light', charge = 0 }: Slash, floor: number, color: number) {
    const dirX = Math.sin(yaw)
    const dirZ = Math.cos(yaw)
    const at = (d: number) => ({ x: x + dirX * d, z: z + dirZ * d })
    const embers = (spot: { x: number; z: number }, high: number, count: number, speed: number) =>
      burst({ kind: GLOW, count, x: spot.x, y: high, z: spot.z, spread: 0.5, dirX: dirX * 0.4, dirY: 1, dirZ: dirZ * 0.4, cone: 1.1, speed: [speed * 0.25, speed], gravity: 5, drag: 0.8, life: [0.6, 1.5], size: [0.03, 0.075], color, color2: 0xff5a24, power: 3 })
    if (kind === 'heavy' || (kind === 'light' && comboStep === 2)) {
      const force = kind === 'heavy' ? 0.7 + charge * 0.6 : 0.6
      const hot = charge >= 0.98 ? GOLD : color
      const p = at(range * 0.66)
      const wide = 2 + force * 1.6
      rupture(p.x, p.z, wide, hot, force)
      marks.add(SCORCH, p.x, floor, p.z, wide * 0.8, hot, 5, 1.1)
      marks.add(WAVE, p.x, floor, p.z, wide * 2.2, hot, 0.7, 1.4)
      strikes.add('dome', { x: p.x, y: floor + 0.1, z: p.z, color: hot, life: 0.42, from: 0.7, to: wide * 1.5, power: 0.9 })
      if (kind === 'heavy') strikes.add('pillar', { x: p.x, y: floor, z: p.z, color: hot, life: 0.5, from: 1, to: 1.8 + charge, stretch: 4 + charge * 5, power: 0.8 + charge * 0.5 })
      chips(p.x, p.z, 16 + Math.round(force * 16), 0.7, 8, 0.1)
      embers(p, floor + 0.3, 26 + Math.round(force * 26), 9)
      flash(hot, p.x, floor + 1.4, p.z, 24 + force * 26, 0.42, 13)
      fx.aberration = Math.max(fx.aberration, 0.35 + force * 0.4)
      return
    }
    if (kind === 'dash') {
      const p = at(range * 0.6)
      strikes.add('crescent', { floor, x: x + dirX * 0.4, y: y + 0.25, z: z + dirZ * 0.4, color, life: 0.36, from: range * 0.5, to: range * 0.98, yaw, roll: 1.25, vx: dirX * 3, vy: 2.8, vz: dirZ * 3, power: 1.25 })
      halo(p.x, y + 0.3, p.z, 1.3, color, 0.3, 1.5)
      dust(p.x, p.z, 16, 0.6, 5.5, 0.7)
      chips(p.x, p.z, 12, 0.5, 7)
      embers(p, floor + 0.3, 22, 9)
      flash(color, p.x, y + 0.6, p.z, 17, 0.3, 10)
      return
    }
    const side = comboStep === 0 ? 1 : -1
    const p = at(range * 0.72)
    strikes.add('crescent', { floor, x: x - dirX * 0.1, y, z: z - dirZ * 0.1, color, life: 0.34, from: range * 0.66, to: range * 0.98, yaw, roll: side * 0.14, vx: dirX * 2, vz: dirZ * 2, power: 0.95 })
    strikes.add('dome', { x: p.x, y: y - 0.1, z: p.z, color, life: 0.3, from: 0.3, to: 1.7, power: 0.7 })
    marks.add(WAVE, p.x, floor, p.z, 2.6, color, 0.45, 0.9)
    dust(p.x, p.z, 12, 0.8, 5, 0.65)
    embers(p, y - 0.1, 12, 7)
    sparks(p.x, y, p.z, 14, color, 12, { x: -dirZ * side, y: 0.3, z: dirX * side, cone: 0.8 })
  }

  function hit(event: Extract<CombatEvent, { type: 'hit' }>) {
    const dirX = event.dirX ?? 0
    const dirZ = event.dirZ ?? -1
    const spot = skin(dirX, dirZ)
    // Blows land about where the weapon is, not always in the middle of the body.
    const y = THREE.MathUtils.clamp(weapon.tipY, arenaHeight(spot.x, spot.z) + 0.6, boss.y + body.middle + 0.4)
    const color = event.color === PARRY_COLOR ? GOLD : weapon.color
    const { crit, execution } = event
    const heavy = event.heavy || crit
    const back = { x: -dirX, y: 0.55, z: -dirZ, cone: 1.1 }

    star(spot.x, y, spot.z, execution ? 2.8 : heavy ? 1.7 : 1.1, execution ? GOLD_HOT : color, execution ? 0.34 : 0.17, 3)
    sparks(spot.x, y, spot.z, heavy ? 34 : 20, color, heavy ? 15 : 11, back)
    sparks(spot.x, y, spot.z, heavy ? 16 : 7, GOLD, heavy ? 12 : 8, { x: -dirZ, y: 0.4, z: dirX, cone: 1.3 }, 0.022)
    // Glowing coolant and splinters: these are machines after all.
    burst({ kind: DROP, count: heavy ? 14 : 6, x: spot.x, y, z: spot.z, spread: 0.15, dirX: -dirX, dirY: 0.7, dirZ: -dirZ, cone: 1.1, speed: [2, heavy ? 8 : 5.5], gravity: 13, life: [0.6, 1.2], size: [0.03, 0.065], color: flavour.second, color2: flavour.main, power: 1.5 })
    burst({ kind: CHIP, count: heavy ? 9 : 3, x: spot.x, y, z: spot.z, spread: 0.2, dirX: -dirX, dirY: 0.8, dirZ: -dirZ, cone: 1.1, speed: [2, 6.5], gravity: 14, life: [0.8, 1.6], size: [0.03, 0.07], color: 0x59636e, color2: 0x2b323a })
    // Mostly white, or the weapon's colour would repaint the boss.
    flash(tint.setHex(color).lerp(light.setHex(0xfff0d6), 0.68), spot.x - dirX * 0.6, y + 0.4, spot.z - dirZ * 0.6, heavy ? 13 : 7, heavy ? 0.22 : 0.14, 9)
    if (heavy) {
      halo(spot.x, y, spot.z, execution ? 2.4 : 1.15, execution ? GOLD : color, 0.3, 1.5)
      dust(spot.x, spot.z, 8, 0.6, 3.6, 0.6)
      fx.aberration = Math.max(fx.aberration, execution ? 1 : 0.42)
    }
    if (!execution) return
    const floor = arenaHeight(boss.x, boss.z)
    strikes.add('pillar', { x: boss.x, y: floor, z: boss.z, color: GOLD, life: 0.8, from: 1, to: 1.9, stretch: 9, power: 0.85 })
    strikes.add('dome', { x: spot.x, y, z: spot.z, color: GOLD, life: 0.42, from: 0.4, to: 3.4, power: 0.6 })
    marks.add(WAVE, boss.x, floor, boss.z, 6.2, GOLD, 0.7, 0.9)
    marks.add(CRACK, boss.x, floor, boss.z, 2.8, GOLD, 5, 1.3)
    sparks(spot.x, y, spot.z, 46, GOLD, 19, { x: dirX, y: 0.5, z: dirZ, cone: 1.2 }, 0.032, 0.6)
    burst({ kind: PETAL, count: 54, x: spot.x, y, z: spot.z, spread: 0.6, dirX, dirY: 0.8, dirZ, cone: 1.3, speed: [2, 9], drag: 2, gravity: 0.7, life: [1.2, 2.8], size: [0.05, 0.11], color: GOLD, color2: GOLD_HOT, power: 1.8 })
    dust(boss.x, boss.z, 22, 1, 7, 0.9, 1.5)
    flash(GOLD, spot.x, y + 1.2, spot.z, 42, 0.5, 18)
    fx.gold = Math.max(fx.gold, 1)
  }

  /** A blow of the boss reaches the ground. */
  function impact(x: number, y: number, z: number, radius: number, color: number, force: number) {
    const floor = arenaHeight(x, z)
    const low = y - floor < 2.4
    halo(x, Math.max(y, floor + 0.7), z, Math.min(radius * 0.4, 1.9), color, 0.32, 1.3)
    if (low) {
      rupture(x, z, Math.min(3.4, radius * 0.52), color, force)
      marks.add(WAVE, x, floor, z, radius * 1.05, color, 0.62, 1.35)
      marks.add(LIGHT, x, floor, z, radius * 1.4, color, 0.45, 0.8)
    } else {
      sparks(x, y, z, 26, color, 12)
    }
    flash(color, x, Math.max(y, floor) + 1.3, z, 16 + force * 20, 0.42, 9 + radius)
    const near = 1 - Math.min(1, Math.hypot(x - hero.x, z - hero.z) / 14)
    fx.aberration = Math.max(fx.aberration, near * force * 0.6)
  }

  let flavour = FLAVOURS.badorg

  function emit(event: CombatEvent) {
    switch (event.type) {
      case 'slash':
        slash(event)
        break
      case 'hit':
        hit(event)
        break
      case 'shockwave':
        // The hero's own waves are drawn with the move they belong to.
        if (event.color === SPIN_SKILL.color || event.color === PARRY_COLOR) break
        if (event.color === SHIELD_BREAK_COLOR) {
          marks.add(WAVE, event.x, arenaHeight(event.x, event.z), event.z, event.radius * 1.1, SHIELD_BREAK_COLOR, 0.55, 1)
          break
        }
        impact(event.x, event.y, event.z, event.radius, event.color, 1)
        if (boss.king && event.radius > 4) {
          // The trident drawn once around him.
          for (const [height, power, roll] of [[1.3, 1.5, 0.06], [0.7, 0.7, -0.08]] as const) {
            strikes.add('ring', { x: boss.x, y: boss.y + height, z: boss.z, color: event.color, life: 0.46, from: event.radius * 0.55, to: event.radius * 1.02, stretch: 1.6, power, roll })
          }
        } else if (boss.sweeps) {
          // The lance cuts the air in front of the knight.
          const yaw = Math.atan2(event.x - boss.x, event.z - boss.z)
          strikes.add('crescent', { x: boss.x, y: boss.y + 0.2, z: boss.z, color: event.color, life: 0.34, from: 3.4, to: 5.3, yaw, roll: 0.12, power: 1.3 })
        }
        break
      case 'impactBurst': {
        const radius = event.radius ?? 4
        if (radius < 2) {
          // A lantern that bursts in the air.
          strikes.add('dome', { x: event.x, y: event.y, z: event.z, color: event.color, life: 0.3, from: 0.3, to: radius * 1.2, power: 0.9 })
          halo(event.x, event.y, event.z, radius * 0.7, event.color, 0.28, 1.4)
          sparks(event.x, event.y, event.z, 24, event.color, 10)
          burst({ kind: GLOW, count: 16, x: event.x, y: event.y, z: event.z, spread: 0.2, speed: [0.6, 3], gravity: 3, life: [0.5, 1.2], size: [0.03, 0.07], color: event.color, power: 2.4, drag: 1.4 })
          flash(event.color, event.x, event.y + 0.3, event.z, 15, 0.26, 8)
          break
        }
        impact(event.x, event.y, event.z, radius, event.color, Math.min(1, radius / 4.8))
        marks.add(SCORCH, event.x, arenaHeight(event.x, event.z), event.z, radius * 0.7, event.color, 5, 1)
        burst({ kind: GLOW, count: 14, x: event.x, y: arenaHeight(event.x, event.z) + 0.3, z: event.z, spread: radius * 0.5, flat: true, speed: [0.3, 1.6], lift: [0.8, 3], life: [0.7, 1.7], size: [0.04, 0.1], color: event.color, power: 2, drag: 1.2 })
        break
      }
      case 'skyBolt': {
        const { x, z, radius, color } = event
        const floor = arenaHeight(x, z)
        abyss.strike(x, floor, z, color)
        marks.add(SCORCH, x, floor, z, radius * 0.62, color, 4, 1.3)
        marks.add(CRACK, x, floor, z, radius * 0.7, color, 2.4, 1.2)
        marks.add(WAVE, x, floor, z, radius * 1.25, color, 0.4, 1.1)
        star(x, floor + 0.35, z, 1.9, 0xffffff, 0.16, 2.6)
        sparks(x, floor + 0.15, z, 26, color, 12, { x: 0, y: 1, z: 0, cone: 1.2 })
        dust(x, z, 7, 0.4, 4.5, 0.55)
        chips(x, z, 6, 0.3, 5.5)
        flash(color, x, floor + 2.2, z, 46, 0.24, 15)
        break
      }
      case 'blast': {
        const { x, z, radius, color } = event
        const floor = arenaHeight(x, z)
        if (event.kind === 'anchor') {
          rupture(x, z, radius * 0.95, color, 0.8)
          strikes.add('dome', { x, y: floor + 0.2, z, color, life: 0.36, from: 0.6, to: radius * 1.3, power: 0.7 })
          chips(x, z, 14, 0.4, 9, 0.12)
          sparks(x, floor + 0.4, z, 26, 0xffc48a, 13, { x: 0, y: 1, z: 0, cone: 1.2 })
          flash(color, x, floor + 1.6, z, 26, 0.26, 12)
          break
        }
        // A mine throws up a column of water and fire.
        strikes.add('dome', { x, y: floor + 0.4, z, color: 0xffb070, life: 0.34, from: 0.4, to: radius * 1.05, power: 1.1 })
        strikes.add('pillar', { x, y: floor, z, color, life: 0.42, from: 0.7, to: 1.5, stretch: 4.5, power: 0.7 })
        marks.add(SCORCH, x, floor, z, radius * 0.7, 0xff9a5a, 4, 1.1)
        marks.add(WAVE, x, floor, z, radius * 1.2, color, 0.4, 1.1)
        star(x, floor + 0.7, z, 2.2, 0xffe2b8, 0.17, 2.6)
        sparks(x, floor + 0.5, z, 30, 0xffb070, 14)
        burst({ kind: DROP, count: 24, x, y: floor + 0.4, z, spread: 0.4, flat: true, dirY: 1, cone: 0.6, speed: [4, 12], gravity: 13, life: [0.6, 1.3], size: [0.03, 0.08], color: 0xdcecff, color2: color, power: 1.2 })
        dust(x, z, 10, 0.5, 5.5, 0.8)
        chips(x, z, 8, 0.3, 7)
        flash(0xffb070, x, floor + 1.4, z, 34, 0.24, 11)
        break
      }
      case 'chainSnap': {
        const { x, z, toX, toZ, color } = event
        const length = Math.hypot(toX - x, toZ - z)
        const turn = Math.atan2(toX - x, toZ - z)
        sunken.chain(x, z, toX, toZ)
        for (let d = 0.5; d < length; d += 1.1) {
          const px = x + Math.sin(turn) * d
          const pz = z + Math.cos(turn) * d
          const floor = arenaHeight(px, pz)
          dust(px, pz, 2, 0.3, 3, 0.55)
          chips(px, pz, 3, 0.2, 5.5)
          sparks(px, floor + 0.5, pz, 4, color, 9, { x: 0, y: 1, z: 0, cone: 1.1 })
        }
        const mid = { x: (x + toX) / 2, z: (z + toZ) / 2 }
        marks.add(GASH, mid.x, arenaHeight(mid.x, mid.z), mid.z, length * 0.5, color, 2.2, 1.1, turn)
        flash(color, mid.x, 1.4, mid.z, 20, 0.24, 11)
        break
      }
      case 'bubble': {
        const { x, z, radius, duration } = event
        const floor = arenaHeight(x, z)
        sunken.bubble(x, z, radius, duration)
        marks.add(SEAL, x, floor, z, radius * 0.92, GOLD, duration, 1)
        marks.add(LIGHT, x, floor, z, radius * 1.5, GOLD, duration, 0.8)
        strikes.add('pillar', { x, y: floor, z, color: GOLD, life: Math.min(1.6, duration), from: 0.5, to: 0.9, stretch: 11, power: 0.6 })
        burst({ kind: GLOW, count: 26, x, y: floor + 0.1, z, spread: radius * 0.8, flat: true, speed: [0, 0.3], lift: [0.6, 2.2], life: [0.8, duration], size: [0.03, 0.07], color: GOLD_HOT, color2: 0xd6fff4, power: 2, stagger: 0.8 })
        break
      }
      case 'flood': {
        sunken.flood()
        for (let i = 0; i < 26; i++) {
          const a = Math.random() * Math.PI * 2
          const far = 3 + Math.random() * 15
          const x = Math.sin(a) * far
          const z = Math.cos(a) * far
          burst({ kind: DROP, count: 6, x, y: arenaHeight(x, z) + 1.2, z, spread: 0.8, flat: true, dirY: 1, cone: 0.7, speed: [3, 9], gravity: 12, life: [0.5, 1.2], size: [0.03, 0.08], color: 0xdcecff, color2: event.color, power: 1.2 })
          burst({ kind: DUST, count: 2, x, y: arenaHeight(x, z) + 1.2, z, spread: 1, flat: true, speed: [1, 4], lift: [1, 3], drag: 2, life: [0.6, 1.3], size: [0.8, 1.8], color: 0xc8dcf0 })
        }
        strikes.add('dome', { x: event.x, y: 1, z: event.z, color: event.color, life: 0.7, from: 2, to: 21, power: 0.8 })
        flash(event.color, hero.x, 5, hero.z, 90, 0.5, 30)
        fx.aberration = 1
        break
      }
      case 'riposte': {
        const { x, y, z } = event
        star(x, y, z, 2.4, GOLD_HOT, 0.26, 2.8)
        halo(x, y, z, 1.8, GOLD, 0.34, 1.5)
        sparks(x, y, z, 46, GOLD, 18, { x: hero.x - boss.x, y: 1, z: hero.z - boss.z, cone: 1.2 }, 0.028, 0.6)
        marks.add(WAVE, boss.x, arenaHeight(boss.x, boss.z), boss.z, 4, GOLD, 0.4, 1.2)
        ward.strike()
        flash(GOLD, x, y + 0.4, z, 40, 0.3, 13)
        fx.aberration = Math.max(fx.aberration, 0.7)
        break
      }
      case 'bossRise': {
        const { x, z } = event
        riseTime = 0
        riseSpan = event.duration
        marks.add(CRACK, x, arenaHeight(x, z), z, 4, event.color, 6, 1.2)
        dust(x, z, 22, 1, 5, 0.9, 1.6)
        chips(x, z, 16, 0.8, 5)
        break
      }
      case 'spikes': {
        const { x, z, angle, length, color } = event
        const dirX = Math.sin(angle)
        const dirZ = Math.cos(angle)
        for (let d = 2.2, i = 0; d < length; d += 0.95 + d * 0.035, i++) {
          const beside = (Math.random() - 0.5) * 0.9
          const px = x + dirX * d + dirZ * beside
          const pz = z + dirZ * d - dirX * beside
          const floor = arenaHeight(px, pz)
          if (floor < -0.9) break
          abyss.spike(px, floor, pz, angle + (Math.random() - 0.5) * 0.9, 0.62 + 0.5 * Math.random(), d * 0.011)
          if (i % 2 === 0) {
            chips(px, pz, 4, 0.3, 6.5)
            dust(px, pz, 2, 0.4, 3, 0.6)
          }
          if (i % 3 === 0) marks.add(CRACK, px, floor, pz, 1.3, color, 2.6, 0.9)
        }
        const mid = length * 0.45
        sparks(x + dirX * mid, arenaHeight(x, z) + 0.4, z + dirZ * mid, 14, color, 9, { x: 0, y: 1, z: 0, cone: 1 })
        flash(color, x + dirX * mid, 1.6, z + dirZ * mid, 22, 0.3, 14)
        break
      }
      case 'revive': {
        const { x, y, z } = event
        const floor = arenaHeight(x, z)
        const jade = 0x46ffd8
        strikes.add('pillar', { x, y: floor, z, color: jade, life: 1.2, from: 1.2, to: 3, stretch: 12, power: 1.3 })
        strikes.add('dome', { x, y: y + 0.9, z, color: jade, life: 0.7, from: 0.6, to: 6, power: 1.1 })
        marks.add(SEAL, x, floor, z, 2.6, GOLD, 2.4, 1.2)
        marks.add(WAVE, x, floor, z, 8, jade, 0.9, 1.4)
        burst({ kind: WISP, count: 34, x, y: y + 0.4, z, spread: 0.8, flat: true, speed: [0.4, 2], lift: [1.5, 4.5], life: [0.7, 1.6], size: [0.25, 0.7], color: jade, color2: GOLD_HOT, power: 1, stagger: 0.4 })
        burst({ kind: GLOW, count: 70, x, y: y + 0.2, z, spread: 0.9, flat: true, speed: [0.2, 1.2], lift: [1, 5], life: [0.8, 2], size: [0.03, 0.07], color: GOLD_HOT, color2: jade, power: 2.6, stagger: 0.7 })
        flash(jade, x, y + 1.4, z, 60, 1.1, 18)
        fx.gold = 1
        fx.aberration = 1
        fx.damage = 0
        break
      }
      case 'staggerBreak': {
        const y = event.y + 0.9
        const floor = arenaHeight(event.x, event.z)
        strikes.add('dome', { x: event.x, y, z: event.z, color: GOLD, life: 0.55, from: 1, to: 5, power: 1.1 })
        marks.add(WAVE, event.x, floor, event.z, 6.4, GOLD, 0.75, 1.3)
        marks.add(SEAL, event.x, floor, event.z, boss.radius * 1.9, GOLD, 2.7, 0.9)
        star(event.x + (eye.x - event.x) * 0.12, y + 0.5, event.z + (eye.z - event.z) * 0.12, 3.4, GOLD_HOT, 0.4, 2.6)
        sparks(event.x, y, event.z, 60, GOLD, 17, undefined, 0.03, 0.7)
        burst({ kind: PETAL, count: 34, x: event.x, y, z: event.z, spread: boss.radius, speed: [2, 7], lift: [1, 4], drag: 2, gravity: 0.8, life: [1.2, 2.6], size: [0.05, 0.1], color: GOLD, color2: GOLD_HOT, power: 1.6 })
        dust(event.x, event.z, 24, 1.2, 7, 0.9, 1.5)
        flash(GOLD, event.x, y + 1.4, event.z, 38, 0.6, 18)
        fx.gold = Math.max(fx.gold, 0.6)
        fx.aberration = Math.max(fx.aberration, 0.8)
        break
      }
      case 'dodgeDust': {
        const { x, y, z } = event
        dust(x, z, event.escape ? 14 : 8, 0.35, event.escape ? 4.6 : 3, event.escape ? 0.6 : 0.46, 0.95)
        if (event.escape) {
          burst({ kind: WISP, count: 7, x, y: y + 0.5, z, spread: 0.4, speed: [0.4, 1.6], lift: [0.4, 1.6], life: [0.3, 0.7], size: [0.25, 0.5], color: TEAL, power: 0.7, drag: 2 })
          marks.add(WAVE, x, arenaHeight(x, z), z, 2.2, TEAL, 0.4, 0.7)
        }
        wet(x, y, z, 6)
        break
      }
      case 'perfectDodge': {
        const y = event.y + 0.9
        halo(event.x, y, event.z, 1.4, GOLD, 0.36, 1.2)
        strikes.add('dome', { x: event.x, y, z: event.z, color: GOLD, life: 0.4, from: 0.8, to: 2.6, power: 0.7 })
        burst({ kind: WISP, count: 14, x: event.x, y, z: event.z, spread: 0.7, speed: [0.5, 2.6], lift: [0.2, 1.8], life: [0.4, 0.95], size: [0.2, 0.5], color: GOLD, color2: TEAL_HOT, power: 1, drag: 2 })
        sparks(event.x, y, event.z, 18, GOLD, 9)
        fx.gold = Math.max(fx.gold, 0.4)
        break
      }
      case 'shieldBlock': {
        shield.strike()
        const spot = guardPoint(event.x, event.z)
        const y = event.y + 1
        halo(spot.x, y, spot.z, 1.25, TEAL_HOT, 0.26, 1.5)
        star(spot.x, y, spot.z, 1.1, TEAL_HOT, 0.16, 2.4)
        sparks(spot.x, y, spot.z, 26, TEAL, 11, { x: spot.dirX, y: 0.5, z: spot.dirZ, cone: 1.2 })
        dust(event.x, event.z, 9, 0.5, 3.4, 0.5)
        flash(TEAL, spot.x, y, spot.z, 24, 0.22, 9)
        break
      }
      case 'perfectParry': {
        shield.strike()
        const spot = guardPoint(event.x, event.z)
        const y = event.y + 1.05
        const floor = arenaHeight(event.x, event.z)
        star(spot.x, y, spot.z, 1.9, GOLD_HOT, 0.24, 2.2)
        halo(spot.x, y, spot.z, 1.7, GOLD, 0.36, 1.4)
        strikes.add('dome', { x: spot.x, y, z: spot.z, color: GOLD, life: 0.42, from: 1.3, to: 3.4, power: 0.34 })
        marks.add(WAVE, event.x, floor, event.z, 5, GOLD, 0.65, 1.3)
        marks.add(LIGHT, event.x, floor, event.z, 3.4, GOLD, 0.34, 0.22)
        sparks(spot.x, y, spot.z, 54, GOLD, 21, { x: spot.dirX, y: 0.45, z: spot.dirZ, cone: 1.2 }, 0.026, 0.75)
        sparks(spot.x, y, spot.z, 18, GOLD_HOT, 13, undefined, 0.02, 0.6)
        burst({ kind: PETAL, count: 22, x: spot.x, y, z: spot.z, spread: 0.3, speed: [2, 7], lift: [0.5, 3], drag: 2, gravity: 0.8, life: [0.9, 2.2], size: [0.045, 0.09], color: GOLD, color2: GOLD_HOT, power: 1.7 })
        dust(event.x, event.z, 14, 0.7, 5, 0.6)
        flash(GOLD, spot.x + spot.dirX, y + 1.1, spot.z + spot.dirZ, 13, 0.36, 14)
        fx.gold = Math.max(fx.gold, 0.55)
        fx.aberration = Math.max(fx.aberration, 0.9)
        break
      }
      case 'telegraph':
        warnings.add({
          shape: event.shape,
          x: event.x,
          y: arenaHeight(event.x, event.z) + 0.05,
          z: event.z,
          turn: event.rotY ?? 0,
          size: event.shape === 'line_lane' ? event.length ?? 11 : event.radius ?? 4,
          width: event.width ?? 2.2,
          color: event.color,
          duration: event.duration,
        })
        break
      case 'beamSweep': {
        beam.set(event.active, event.x, event.y, event.z, event.angle, event.length, event.color)
        if (boss.king) sunken.fan(event.x, boss.y + 2.95, event.z, event.angle, event.length, event.color)
        if (!event.active) break
        for (const side of [1, -1]) {
          const reach = event.length * (0.35 + Math.random() * 0.6) * side
          const x = event.x + Math.sin(event.angle) * reach
          const z = event.z + Math.cos(event.angle) * reach
          sparks(x, arenaHeight(x, z) + 0.06, z, 2, event.color, 7, { x: 0, y: 1, z: 0, cone: 1 })
        }
        break
      }
      case 'enrage': {
        const floor = arenaHeight(event.x, event.z)
        const y = floor + 1.2
        strikes.add('pillar', { x: event.x, y: floor, z: event.z, color: event.color, life: 1.1, from: 2.2, to: 4, stretch: 13, power: 1.2 })
        strikes.add('dome', { x: event.x, y, z: event.z, color: event.color, life: 0.8, from: 1, to: 9, power: 1.2 })
        rupture(event.x, event.z, 3.4, event.color, 1)
        marks.add(WAVE, event.x, floor, event.z, 13, event.color, 1, 1.5)
        sparks(event.x, y, event.z, 90, event.color, 22, { x: 0, y: 1, z: 0, cone: 1.4 }, 0.034, 0.9)
        burst({ kind: WISP, count: 34, x: event.x, y, z: event.z, spread: boss.radius * 1.2, speed: [1, 5], lift: [1.5, 5], life: [0.6, 1.5], size: [0.5, 1.3], color: event.color, power: 0.9, drag: 1.4 })
        flash(event.color, event.x, y + 1.4, event.z, 120, 0.95, 26)
        fx.aberration = 1
        break
      }
      case 'heal': {
        const { x, y, z } = event
        marks.add(SEAL, x, arenaHeight(x, z), z, 1.35, GOLD, 1.5, 0.9)
        burst({ kind: WISP, count: 26, x, y: y + 0.2, z, spread: 0.6, flat: true, speed: [0.1, 0.5], lift: [1.2, 2.8], life: [0.6, 1.3], size: [0.14, 0.34], color: 0xffc860, color2: 0xffe6a6, power: 0.9, stagger: 0.55 })
        burst({ kind: GLOW, count: 46, x, y: y + 0.15, z, spread: 0.75, flat: true, speed: [0.05, 0.4], lift: [1, 3.4], life: [0.7, 1.6], size: [0.025, 0.06], color: GOLD_HOT, color2: 0xc8f58a, power: 2.4, stagger: 0.7 })
        flash(0xffd07a, x, y + 1.2, z, 16, 1.1, 8)
        fx.gold = Math.max(fx.gold, 0.45)
        break
      }
      case 'muzzle': {
        const { x, y, z, charged } = event
        const aim = { x: weapon.dirX, y: weapon.dirY, z: weapon.dirZ, cone: charged ? 0.6 : 0.4 }
        const yaw = Math.atan2(aim.x, aim.z)
        const color = charged ? GOLD : weapon.color
        star(x, y, z, charged ? 1.3 : 0.8, charged ? GOLD_HOT : color, charged ? 0.18 : 0.12, 2.2)
        halo(x, y, z, charged ? 1.05 : 0.5, color, 0.2, 1.1)
        strikes.add('pierce', { x, y, z, color, life: charged ? 0.3 : 0.18, from: charged ? 0.8 : 0.4, to: charged ? 1.4 : 0.7, stretch: charged ? 4.6 : 2.4, yaw, power: 0.75 })
        sparks(x, y, z, charged ? 26 : 10, color, charged ? 15 : 11, aim)
        flash(color, x + aim.x * 0.9, y + 0.3, z + aim.z * 0.9, charged ? 10 : 5, charged ? 0.24 : 0.13, 10)
        if (charged) {
          burst({ kind: DUST, count: 8, x: hero.x, y: hero.y + 0.1, z: hero.z, spread: 0.4, flat: true, dirX: -aim.x, dirY: 0.1, dirZ: -aim.z, cone: 0.9, speed: [1.5, 4], drag: 3, life: [0.5, 1], size: [0.3, 0.6], color: dustColor })
        }
        break
      }
      case 'rangedDeflect': {
        const dirX = boss.x - hero.x
        const dirZ = boss.z - hero.z
        const length = Math.hypot(dirX, dirZ) || 1
        ward.strike()
        const spot = skin(dirX / length, dirZ / length, 1.12)
        star(spot.x, event.y, spot.z, 1, 0xbfe4ff, 0.16, 2.4)
        halo(spot.x, event.y, spot.z, 0.9, 0x9fd0ff, 0.24, 1.3)
        sparks(spot.x, event.y, spot.z, 18, 0x9fd0ff, 11, { x: -dirX / length, y: 0.5, z: -dirZ / length, cone: 1.2 })
        break
      }
      case 'rangedShieldBreak': {
        const y = event.y
        strikes.add('dome', { x: event.x, y, z: event.z, color: 0x9fd0ff, life: 0.5, from: boss.radius, to: boss.radius * 3, power: 1.1 })
        burst({ kind: CHIP, count: 36, x: event.x, y, z: event.z, spread: boss.radius, speed: [3, 9], lift: [1, 4], gravity: 13, life: [0.7, 1.5], size: [0.05, 0.13], color: 0xd6f0ff, color2: 0x8fc4ff, power: 2.2 })
        sparks(event.x, y, event.z, 40, 0x9fd0ff, 15)
        halo(event.x, y, event.z, 1.9, 0xbfe4ff, 0.36, 1.4)
        flash(0x9fd0ff, event.x, y + 0.8, event.z, 60, 0.45, 15)
        fx.aberration = Math.max(fx.aberration, 0.6)
        break
      }
      case 'ammoEmpty':
        sparks(weapon.tipX, weapon.tipY, weapon.tipZ, 4, 0xffa24a, 3.5)
        burst({ kind: DUST, count: 2, x: weapon.tipX, y: weapon.tipY, z: weapon.tipZ, speed: [0.1, 0.4], lift: [0.4, 0.8], drag: 1, life: [0.5, 0.9], size: [0.1, 0.18], color: 0x8a8f96 })
        break
      case 'playerHit': {
        const { x, y, z } = event
        const awayX = x - boss.x
        const awayZ = z - boss.z
        const length = Math.hypot(awayX, awayZ) || 1
        const heavy = event.damage >= 26
        const aim = { x: awayX / length, y: 0.45, z: awayZ / length, cone: 1 }
        star(x - aim.x * 0.3, y + 1, z - aim.z * 0.3, heavy ? 2 : 1.3, 0xffb49a, 0.2, 2.6)
        sparks(x, y + 0.95, z, heavy ? 30 : 16, 0xff7a4a, heavy ? 13 : 9, aim)
        burst({ kind: DROP, count: heavy ? 20 : 10, x, y: y + 0.95, z, spread: 0.14, dirX: aim.x, dirY: 0.5, dirZ: aim.z, cone: 0.95, speed: [2, heavy ? 8 : 5.5], gravity: 13, life: [0.6, 1.3], size: [0.028, 0.06], color: 0xb0121a, color2: 0xe0352a, power: 1 })
        if (heavy) {
          halo(x, y + 0.9, z, 1, 0xff8a5a, 0.26, 1.2)
          dust(x, z, 10, 0.5, 4.6, 0.6)
        }
        flash(0xff6a3a, x, y + 1.2, z, heavy ? 34 : 16, 0.25, 9)
        fx.damage = Math.min(1, Math.max(fx.damage, 0.34 + event.damage / 62))
        fx.aberration = Math.max(fx.aberration, heavy ? 1 : 0.6)
        break
      }
      case 'victory': {
        const { x, z } = boss
        const floor = arenaHeight(x, z)
        strikes.add('pillar', { x, y: floor, z, color: GOLD, life: 2.4, from: 1.6, to: 4.2, stretch: 17, power: 1.2 })
        strikes.add('dome', { x, y: floor + 1, z, color: GOLD, life: 0.9, from: 1, to: 10, power: 1 })
        marks.add(WAVE, x, floor, z, 15, GOLD, 1.3, 1.3)
        marks.add(SEAL, x, floor, z, 3.4, GOLD, 5, 1.1)
        sparks(x, floor + 1, z, 90, GOLD, 19, { x: 0, y: 1, z: 0, cone: 1.4 }, 0.034, 1)
        flash(GOLD, x, floor + 2.4, z, 130, 2, 30)
        fx.gold = 1
        fx.aberration = 1
        break
      }
      case 'defeat':
        burst({ kind: GLOW, count: 60, x: hero.x, y: hero.y + 0.7, z: hero.z, spread: 0.6, speed: [0.1, 0.5], lift: [0.3, 1.5], life: [1.6, 3.6], size: [0.025, 0.06], color: GOLD, color2: GOLD_HOT, power: 2, drag: 0.6, stagger: 1.6 })
        fx.damage = 1
        break
      case 'bossSkill':
      case 'cameraFx':
        break
    }
  }

  /** Point on the shield that faces the boss. */
  function guardPoint(x: number, z: number) {
    const dx = boss.x - x
    const dz = boss.z - z
    const length = Math.hypot(dx, dz) || 1
    return { x: x + (dx / length) * 0.95, z: z + (dz / length) * 0.95, dirX: dx / length, dirZ: dz / length }
  }

  /** Splashes where the sea runs over the sand. */
  function wet(x: number, y: number, z: number, count: number): boolean {
    if (arenaShoreDistance(x, z) > 1.9) return false
    marks.add(RIPPLE, x, y + 0.03, z, 0.5 + count * 0.07, 0xbfe6ea, 0.8, 0.5)
    burst({ kind: DROP, count, x, y: y + 0.06, z, spread: 0.15, flat: true, dirY: 1, cone: 0.9, speed: [0.8, 2.6], gravity: 9, life: [0.3, 0.7], size: [0.014, 0.03], color: 0xcfeef2, power: 0.9 })
    return true
  }

  function roar(x: number, z: number, color: number) {
    const floor = arenaHeight(x, z)
    strikes.add('dome', { x, y: floor + body.middle, z, color, life: 0.85, from: 1, to: 9, power: 0.55 })
    marks.add(WAVE, x, floor, z, 12, color, 1, 1)
    dust(x, z, 24, 1.4, 11, 0.9, 1.2)
    chips(x, z, 22, 1.2, 6.5)
    burst({ kind: WISP, count: 22, x, y: floor + 0.4, z, spread: 1.4, flat: true, speed: [2, 6], lift: [0.4, 2.2], life: [0.6, 1.3], size: [0.4, 1.1], color, power: 0.5, drag: 1.6 })
    flash(color, x, floor + 1.6, z, 36, 0.8, 18)
    fx.aberration = Math.max(fx.aberration, 0.7)
  }

  /** A body that comes apart into golden dust, on its way to the great coral. */
  function goldenDust(count: number, x: number, y: number, z: number, spread: number, size = 1) {
    if (count <= 0) return
    burst({ kind: GLOW, count, x, y, z, spread, dirX: HOMEWARD.x, dirY: 0.5, dirZ: HOMEWARD.z, cone: 0.9, speed: [0.5 * size, 3.4 * size], life: [1.2, 3], size: [0.03 * size, 0.075 * size], color: GOLD, color2: GOLD_HOT, power: 2.6, drag: 0.25, gravity: -0.35 })
    burst({ kind: PETAL, count: Math.ceil(count * 0.6), x, y, z, spread, dirX: HOMEWARD.x, dirY: 0.55, dirZ: HOMEWARD.z, cone: 0.9, speed: [0.6 * size, 3 * size], life: [1.6, 3.6], size: [0.045 * size, 0.09 * size], color: GOLD, color2: GOLD_HOT, power: 1.7, drag: 0.3, gravity: -0.12 })
  }

  // --- the boss, frame by frame -----------------------------------------------

  let elapsed = 0
  let glinted = false
  let deathTime = 0
  /** Seconds since a boss with a second life has fallen; below zero when none has. */
  let riseTime = -1
  let riseSpan = 0
  let chargeFull = false
  let chargeOwed = 0
  let restLight = 0
  const owed = { gather: 0, trail: 0, breath: 0, ember: 0, orbit: 0, rest: 0, wake: 0, spray: 0, fire: 0, lure: 0 }

  /** Turns a rate per second into whole particles for this frame. */
  function due(name: keyof typeof owed, amount: number): number {
    owed[name] += amount
    const count = Math.floor(owed[name])
    owed[name] -= count
    return Math.min(count, 12)
  }

  function follow(dt: number, next: BossState) {
    const { config } = next
    flavour = FLAVOURS[config.id.replace(/^rage_/, '')] ?? FLAVOURS.badorg
    const floor = arenaHeight(next.x, next.z)
    const r = config.radius
    const mid = next.y + body.middle
    const moved = boss.known ? Math.hypot(next.x - boss.x, next.z - boss.z) : 0
    const { attackKind } = next
    const basic = attackKind === 'dash' || attackKind === 'slam' || attackKind === 'barrage'
    const color = basic ? flavour.main : config.uniqueSkill.color

    if (boss.known && moved > 3.2 && next.airLift < 3 && !next.veiled && next.state !== 'intro' && next.state !== 'dead') {
      // It vanished here and stands there now.
      for (const p of [boss, next]) {
        burst({ kind: WISP, count: 20, x: p.x, y: mid, z: p.z, spread: r, speed: [0.5, 3], lift: [0.3, 2.4], life: [0.35, 0.9], size: [0.5, 1.2], color, power: 0.9, drag: 2 })
        halo(p.x, mid, p.z, r * 1.6, color, 0.35, 1.4)
        dust(p.x, p.z, 10, r * 0.6, 4, 0.7)
      }
      flash(color, next.x, mid + 0.6, next.z, 40, 0.35, 12)
    }

    if (next.state === 'telegraph') {
      const progress = next.telegraphProgress
      const count = due('gather', dt * (22 + 70 * progress))
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2
        const reach = r + 1.2 + Math.random() * 1.6
        const life = 0.3 + Math.random() * 0.25
        const height = 0.2 + Math.random() * 1.9
        burst({
          kind: i % 3 === 0 ? GLOW : SPARK, count: 1, x: next.x + Math.cos(a) * reach, y: floor + height, z: next.z + Math.sin(a) * reach,
          dirX: -Math.cos(a), dirY: (mid - floor - height) / reach, dirZ: -Math.sin(a), cone: 0, speed: reach / life * 0.85,
          life, size: i % 3 === 0 ? 0.07 : 0.02, color, color2: flavour.second, power: 2.2,
        })
      }
      if (progress > 0.45 && due('breath', dt * 14) > 0) dust(next.x, next.z, 1, r, 1.6, 0.6, 0.9)
      if (progress >= 0.8 && !glinted && next.airLift > OUT_OF_REACH) {
        // The glint that says: now.
        glinted = true
        const dx = eye.x - next.x
        const dy = eye.y - mid
        const dz = eye.z - next.z
        const away = (r * 1.15) / (Math.hypot(dx, dy, dz) || 1)
        star(next.x + dx * away, mid + 0.3 + dy * away, next.z + dz * away, 2.1, GOLD_HOT, 0.3, 2.8)
      }
    } else {
      glinted = false
    }

    if (boss.known && next.veiled !== boss.veiled) {
      // He turns to water and is gone, or comes out of it high above.
      burst({ kind: DROP, count: 60, x: next.x, y: mid, z: next.z, spread: r, speed: [2, 7], lift: [1, 5], gravity: 11, life: [0.5, 1.2], size: [0.03, 0.09], color: 0xdcecff, color2: color, power: 1.4 })
      burst({ kind: WISP, count: 26, x: next.x, y: mid, z: next.z, spread: r, speed: [0.5, 3], lift: [0.5, 3], life: [0.4, 1.1], size: [0.6, 1.5], color, power: 0.8, drag: 2 })
      if (next.airLift < 2) marks.add(WAVE, next.x, floor, next.z, 4, color, 0.6, 1.1)
    }
    if (next.state === 'rise') rise(dt, next, floor, mid)
    else riseTime = -1

    if (attackKind === 'sky_plunge' && next.state === 'execute' && next.airLift > 5) {
      // His shadow hunts the hero until he lets himself fall.
      warnings.hold({ shape: 'circle', x: next.x, y: floor + 0.05, z: next.z, turn: 0, size: 2.6, color: config.uniqueSkill.color }, 0.35 * PLUNGE_LOCK)
    }

    if (next.state === 'execute' && !next.veiled) {
      if (CHARGES.has(attackKind) && moved < 3.2) {
        // Counted per metre, so the trail is as dense at any speed.
        const count = due('trail', moved * 5)
        const length = Math.hypot(next.x - boss.x, next.z - boss.z) || 1
        const backX = -(next.x - boss.x) / length
        const backZ = -(next.z - boss.z) / length
        const high = next.y - floor > config.heightOffset + 0.8
        for (let i = 0; i < count; i++) {
          const x = next.x + backX * r * 0.7
          const z = next.z + backZ * r * 0.7
          if (!high) {
            burst({ kind: DUST, count: 1, x, y: floor + 0.2, z, spread: r * 0.6, flat: true, dirX: backX, dirY: 0.2, dirZ: backZ, cone: 0.8, speed: [1, 4], drag: 2.6, life: [0.7, 1.5], size: [0.5, 1.1], color: dustColor })
          }
          burst({ kind: WISP, count: 1, x, y: mid, z, spread: r * 0.6, dirX: backX, dirZ: backZ, cone: 0.7, speed: [1, 4], life: [0.25, 0.6], size: [0.4, 1], color, power: 0.85, drag: 2 })
          sparks(x, mid - 0.2, z, 2, color, 8, { x: backX, y: 0.3, z: backZ, cone: 0.8 })
        }
      } else if (WHIRLS.has(attackKind)) {
        const count = due('trail', dt * 46)
        for (let i = 0; i < count; i++) {
          const a = Math.random() * Math.PI * 2
          const reach = r * (0.9 + Math.random() * 1.8)
          const inward = attackKind === 'vortex' || attackKind === 'maelstrom_orbit' ? 0.7 : -0.2
          burst({
            kind: i % 2 === 0 ? WISP : SPARK, count: 1, x: next.x + Math.cos(a) * reach, y: floor + 0.3 + Math.random() * 1.7, z: next.z + Math.sin(a) * reach,
            dirX: -Math.sin(a) - Math.cos(a) * inward, dirY: 0.12, dirZ: Math.cos(a) - Math.sin(a) * inward, cone: 0.25, speed: [3, 7],
            life: [0.25, 0.55], size: i % 2 === 0 ? [0.3, 0.7] : 0.024, color, color2: flavour.second, power: i % 2 === 0 ? 0.8 : 2.6, drag: 1,
          })
        }
      } else if (TREMORS.has(attackKind) && due('trail', dt * 20) > 0) {
        const a = Math.random() * Math.PI * 2
        const x = next.x + Math.cos(a) * r * 1.3
        const z = next.z + Math.sin(a) * r * 1.3
        chips(x, z, 2, 0.3, 5)
        sparks(x, floor + 0.1, z, 2, color, 7, { x: 0, y: 1, z: 0, cone: 0.8 })
      }
      const bits = due('breath', dt * 24)
      if (bits > 0) {
        burst({ kind: flavour.bits, count: bits, x: next.x, y: mid, z: next.z, spread: r * 0.9, speed: [1, 4], lift: [0.5, 3], gravity: flavour.bits === WISP ? 0 : 9, life: [0.3, 0.8], size: flavour.bits === WISP ? [0.25, 0.6] : flavour.bits === STAR ? [0.1, 0.24] : [0.02, 0.05], color: flavour.main, color2: flavour.second, power: 1.5, drag: 1 })
      }
    }

    if (next.state === 'recover' && due('breath', dt * 7) > 0) {
      // Vents steam after a big effort.
      burst({ kind: DUST, count: 1, x: next.x, y: mid + 0.4, z: next.z, spread: r * 0.6, speed: [0.1, 0.5], lift: [0.6, 1.3], drag: 0.8, life: [0.8, 1.5], size: [0.3, 0.6], color: 0xc9d2d6 })
    }

    if (next.state === 'staggered') {
      const count = due('orbit', dt * 26)
      for (let i = 0; i < count; i++) {
        const a = elapsed * 5.5 + (i % 2) * Math.PI + Math.random() * 0.3
        burst({ kind: i % 3 === 0 ? STAR : GLOW, count: 1, x: next.x + Math.cos(a) * r * 0.8, y: next.y + body.top * 0.92, z: next.z + Math.sin(a) * r * 0.8, speed: [0, 0.3], lift: [0, 0.5], life: [0.35, 0.7], size: i % 3 === 0 ? [0.14, 0.26] : [0.04, 0.08], color: GOLD, color2: GOLD_HOT, power: 2 })
      }
    }

    // Once it rages, embers keep breaking out of its armour.
    if (next.phase === 2 && next.state !== 'dead') {
      const count = due('ember', dt * 26)
      if (count > 0) {
        burst({ kind: GLOW, count, x: next.x, y: mid, z: next.z, spread: r * 1.05, speed: [0.1, 0.8], lift: [0.8, 2.4], life: [0.5, 1.3], size: [0.025, 0.06], color: flavour.main, color2: config.accentColor, power: 2.6, drag: 0.8 })
      }
    }

    if (next.state === 'dead') {
      deathTime += dt
      if (deathTime < 3) {
        // The body comes apart into golden dust and goes home.
        const rate = deathTime < 0.35 ? 60 : 150 * (1 - Math.max(0, deathTime - 1.6) / 1.4)
        goldenDust(due('ember', dt * rate), next.x, mid - 0.1 + deathTime * 0.1, next.z, r * 1.05)
      }
    } else {
      deathTime = 0
    }

    // Heavy landings are felt even without a wave of their own.
    if (boss.known && boss.lift > 0.9 && next.airLift < 0.2) {
      dust(next.x, next.z, 18, r * 0.8, 6, 0.9, 1.3)
      chips(next.x, next.z, 10, r * 0.7, 5)
    }

    ward.set((next.rangedShield || next.stance) && next.state !== 'dead', false, next.x, mid - 0.92, next.z, hero.x - next.x, hero.z - next.z, Math.max(r, body.middle) * 1.15)

    boss.x = next.x
    boss.y = next.y
    boss.z = next.z
    boss.radius = r
    boss.lift = next.airLift
    boss.state = next.state
    boss.known = true
    boss.sweeps = attackKind === 'lance_waltz' || attackKind === 'king_combo'
    boss.king = config.mind === 'king'
    boss.veiled = next.veiled

    if (next.airLift < OUT_OF_REACH && next.state !== 'dead') {
      // Something swims under the sand: a furrow, flying grains and a fin.
      const count = due('wake', moved * 3.2 + dt * 5)
      for (let i = 0; i < count; i++) {
        const side = (Math.random() - 0.5) * 1.3
        const x = next.x + Math.cos(next.yaw) * side
        const z = next.z - Math.sin(next.yaw) * side
        burst({ kind: DUST, count: 2, x, y: floor + 0.1, z, spread: 0.3, flat: true, dirX: Math.sin(next.yaw + side) * -0.6, dirY: 0.7, dirZ: Math.cos(next.yaw + side) * -0.6, cone: 0.8, speed: [1.5, 5], drag: 2.6, life: [0.5, 1.2], size: [0.4, 0.95], color: dustColor })
        chips(x, z, 3, 0.25, 4.5)
      }
      if (due('ember', moved * 0.9) > 0) marks.add(CRACK, next.x, floor, next.z, 1.5, flavour.main, 2.6, 0.55)
    }
    if (next.state === 'telegraph' && attackKind === 'maw_devour') {
      // Water, sand and air are drawn into the open mouth.
      const count = due('wake', dt * 90)
      for (let i = 0; i < count; i++) {
        const a = Math.atan2(next.attackDirX, next.attackDirZ) + (Math.random() - 0.5) * 1.5
        const far = 2.5 + Math.random() * 5.5
        const life = 0.32 + far * 0.05
        burst({ kind: i % 3 === 0 ? DUST : i % 3 === 1 ? WISP : DROP, count: 1, x: next.x + Math.sin(a) * far, y: floor + 0.2 + Math.random() * 1.2, z: next.z + Math.cos(a) * far, dirX: -Math.sin(a), dirY: 0.12, dirZ: -Math.cos(a), cone: 0.05, speed: (far - 1) / life, life, size: i % 3 === 2 ? 0.05 : [0.3, 0.8], color: i % 3 === 0 ? dustColor : 0xbfe9e4, power: 0.8 })
      }
    }

    if (next.state !== 'telegraph') return
    // Dash, slam and barrage have no warning of their own in the event stream.
    const share = next.telegraphProgress
    const y = floor + 0.05
    if (attackKind === 'dash') {
      const length = Math.hypot(next.attackDirX, next.attackDirZ)
      const turn = length > 1e-4 ? Math.atan2(next.attackDirX, next.attackDirZ) : next.yaw
      warnings.hold({ shape: 'line_lane', x: next.x, y, z: next.z, turn, size: 12, width: r * 1.8, color: RED }, share)
    } else if (attackKind === 'slam') {
      warnings.hold({ shape: 'circle', x: next.x, y, z: next.z, turn: 0, size: config.slamRadius, color: RED }, share)
    } else if (attackKind === 'barrage') {
      warnings.hold({ shape: 'donut_ring', x: next.x, y, z: next.z, turn: 0, size: r * 1.8, color: 0xb566ff }, share)
    }
  }

  /** Light gathers in a beaten king until his helmet breaks. */
  function rise(dt: number, next: BossState, floor: number, mid: number) {
    const color = next.config.accentColor
    const before = riseTime
    riseTime = riseSpan - next.stateTimer
    const { x, z } = next
    if (riseTime < RISE_CRACK) {
      const share = Math.max(0, riseTime / RISE_CRACK)
      const count = due('gather', dt * (24 + 110 * share))
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2
        const far = 3 + Math.random() * 6
        const life = 0.4 + Math.random() * 0.4
        const high = Math.random() * 2.4
        burst({ kind: i % 3 === 0 ? WISP : GLOW, count: 1, x: x + Math.cos(a) * far, y: floor + high, z: z + Math.sin(a) * far, dirX: -Math.cos(a), dirY: (mid - floor - high) / far, dirZ: -Math.sin(a), cone: 0, speed: far / life * 0.9, life, size: i % 3 === 0 ? [0.2, 0.45] : [0.03, 0.08], color, color2: GOLD_HOT, power: i % 3 === 0 ? 0.25 : 2.4 })
      }
      return
    }
    if (before < RISE_CRACK) {
      strikes.add('pillar', { x, y: floor, z, color, life: 2.3, from: 1.4, to: 4.6, stretch: 22, power: 1.4 })
      strikes.add('pillar', { x, y: floor, z, color: GOLD, life: 1.7, from: 0.6, to: 2, stretch: 22, power: 0.9 })
      strikes.add('dome', { x, y: mid, z, color, life: 1, from: 1, to: 15, power: 1.3 })
      rupture(x, z, 3.4, color, 1)
      for (const radius of [9, 15, 21]) marks.add(WAVE, x, floor, z, radius, color, 0.7 + radius * 0.035, 1.4)
      marks.add(SEAL, x, floor, z, 4.4, GOLD, 4, 1.3)
      sparks(x, mid + 0.6, z, 110, color, 24, { x: 0, y: 1, z: 0, cone: 1.5 }, 0.036, 1)
      burst({ kind: CHIP, count: 40, x, y: mid + 1, z, spread: 0.4, speed: [4, 12], lift: [1, 6], gravity: 13, life: [0.9, 1.8], size: [0.05, 0.13], color: 0x8a5034, color2: 0x3c6a64 })
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.4
        abyss.strike(x + Math.sin(a) * 7, arenaHeight(x + Math.sin(a) * 7, z + Math.cos(a) * 7), z + Math.cos(a) * 7, color)
      }
      flash(color, x, mid + 1.6, z, 190, 1.6, 34)
      fx.aberration = 1
    }
    // The sea climbs up him in threads.
    const count = due('trail', dt * 70)
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2
      const far = 0.8 + Math.random() * 2.4
      burst({ kind: i % 2 ? DROP : WISP, count: 1, x: x + Math.cos(a) * far, y: floor + 0.2, z: z + Math.sin(a) * far, dirX: -Math.sin(a) * 0.5, dirY: 1.4, dirZ: Math.cos(a) * 0.5, cone: 0.15, speed: [3, 8], life: [0.5, 1.1], size: i % 2 ? [0.03, 0.08] : [0.3, 0.8], color, color2: GOLD_HOT, power: i % 2 ? 1.8 : 0.6 })
    }
  }

  function advance(step: number, camera: THREE.Vector3) {
    particles.update(step)
    marks.update(step)
    warnings.update(step)
    strikes.update(step, camera)
    ribbon.update(step)
    twin.update(step)
    abyss.update(step)
    sunken.update(step)
    shield.update(step)
    ward.update(step)
    beam.update(step)
  }

  function clear() {
    particles.clear()
    marks.clear()
    warnings.clear()
    strikes.clear()
    ribbon.clear()
    twin.clear()
    abyss.clear()
    sunken.clear()
    sunken.sync([], elapsed)
    riseTime = -1
    shield.clear()
    ward.clear()
    beam.clear()
    shots.sync([], elapsed)
    fx.aberration = fx.damage = fx.gold = 0
    boss.known = false
    glinted = chargeFull = false
    deathTime = chargeOwed = restLight = 0
    for (const name of Object.keys(owed) as (keyof typeof owed)[]) owed[name] = 0
  }

  return {
    root,
    emit,
    roar,
    clear,
    setBody(middle, top) {
      body.middle = middle
      body.top = top
    },
    setMood(mood) {
      // Raised dust is paler than the sand it came from.
      dustColor = tint.setHex(mood.sand).lerp(light.setHex(mood.cloud), 0.42).getHex()
      stoneColor = mood.stone
      light.setHex(mood.sun).multiplyScalar(mood.sunPower * 0.15)
      light.add(tint.setHex(mood.sky).multiplyScalar(mood.ambient * 0.75))
      particles.setLight(textures.noise, light)
      abyss.setSky(tint.setHex(mood.sky).multiplyScalar(0.6 * mood.ambient))
    },
    update(dt, next, at, camera) {
      const step = Math.min(0.05, Math.max(0, dt))
      elapsed += step
      hero.set(at.x, at.y, at.z)
      eye.copy(camera)
      if (step > 0) follow(step, next)
      advance(step, camera)
      fx.aberration *= Math.exp(-6.5 * step)
      fx.damage *= Math.exp(-2.1 * step)
      fx.gold *= Math.exp(-2.4 * step)
    },
    setShield(active, parryWindow, x, y, z, fromX, fromZ) {
      shield.set(active, parryWindow, x, y, z, fromX, fromZ)
    },
    blade(base, tip, heat, color) {
      const length = base.distanceTo(tip) || 1
      weapon.color = color.getHex()
      weapon.tipX = tip.x
      weapon.tipY = tip.y
      weapon.tipZ = tip.z
      weapon.dirX = (tip.x - base.x) / length
      weapon.dirY = (tip.y - base.y) / length
      weapon.dirZ = (tip.z - base.z) / length
      ribbon.record(base, tip, heat, color)
    },
    twin(base, tip, heat, color) {
      twin.record(base, tip, heat, color)
    },
    charge(dt, tip, share) {
      if (share <= 0 || dt <= 0) {
        chargeFull = false
        return
      }
      const full = share >= 0.98
      const color = full ? GOLD : weapon.color
      chargeOwed += dt * (26 + share * 60)
      while (chargeOwed >= 1) {
        chargeOwed -= 1
        const a = Math.random() * Math.PI * 2
        const h = Math.random() * 1.6 - 0.8
        const reach = 0.7 + Math.random() * 0.9
        const life = 0.2 + Math.random() * 0.2
        const x = Math.cos(a) * reach
        const z = Math.sin(a) * reach
        burst({ kind: GLOW, count: 1, x: tip.x + x, y: tip.y + h, z: tip.z + z, dirX: -x, dirY: -h, dirZ: -z, cone: 0, speed: Math.hypot(x, h, z) / life * 0.8, life, size: [0.03, 0.06], color, color2: GOLD_HOT, power: 2.4 })
      }
      if (!full || chargeFull) return
      chargeFull = true
      star(tip.x, tip.y, tip.z, 1.15, GOLD_HOT, 0.26, 2.2)
      halo(tip.x, tip.y, tip.z, 0.6, GOLD, 0.28, 1.2)
      sparks(tip.x, tip.y, tip.z, 22, GOLD, 9)
      dust(hero.x, hero.z, 10, 0.5, 3.6, 0.5)
      flash(GOLD, tip.x, tip.y + 0.7, tip.z, 9, 0.3, 8)
    },
    footstep(x, y, z, speed, dirX, dirZ) {
      if (wet(x, y, z, speed > 5 ? 9 : 5)) return
      if (speed < 2) return
      const fast = speed > 5.4
      burst({
        kind: DUST, count: fast ? 3 : 1, x, y: y + 0.05, z, spread: 0.1, flat: true, dirX: -dirX, dirY: 0.25, dirZ: -dirZ, cone: 0.9,
        speed: fast ? [0.6, 1.9] : [0.2, 0.7], drag: 3, life: fast ? [0.45, 0.9] : [0.4, 0.7], size: fast ? [0.16, 0.34] : [0.1, 0.2], color: dustColor,
      })
      if (fast) burst({ kind: CHIP, count: 2, x, y: y + 0.03, z, spread: 0.08, flat: true, dirX: -dirX, dirY: 0.7, dirZ: -dirZ, cone: 0.7, speed: [1, 2.6], gravity: 11, life: [0.3, 0.6], size: [0.012, 0.026], color: stoneColor })
    },
    landing(x, y, z, speed) {
      if (wet(x, y, z, 14)) return
      dust(x, z, Math.round(5 + speed), 0.3, 1.6 + speed * 0.32, 0.4 + speed * 0.02, 0.85)
    },
    tumble(x, y, z, dirX, dirZ, weight) {
      if (wet(x, y, z, Math.round(16 * weight))) return
      const back = { x, y: y + 0.07, z, flat: true, dirX: -dirX, dirZ: -dirZ }
      burst({ ...back, kind: DUST, count: Math.round(9 * weight), spread: 0.34, dirY: 0.35, cone: 1.5, speed: [0.5, 2.2], lift: [0.1, 0.5], drag: 3.2, gravity: -0.1, life: [0.5, 1.15], size: [0.24, 0.56], color: dustColor })
      burst({ ...back, kind: CHIP, count: Math.round(8 * weight), spread: 0.24, dirY: 0.9, cone: 1, speed: [1, 3.2], gravity: 11, life: [0.3, 0.75], size: [0.012, 0.032], color: stoneColor, color2: dustColor })
    },
    shots(projectiles, time) {
      shots.sync(projectiles, time)
      abyss.tides(projectiles, time)
      sunken.sync(projectiles, time)
      for (const p of projectiles) {
        if (p.behavior === 'tide_ring') {
          // Spray blows off the crest wherever the hero can see it.
          const count = due('spray', 0.9)
          for (let i = 0; i < count; i++) {
            const a = Math.atan2(hero.x - p.x, hero.z - p.z) + (Math.random() - 0.5) * 1.6
            const x = p.x + Math.sin(a) * (p.radius + 0.2)
            const z = p.z + Math.cos(a) * (p.radius + 0.2)
            burst({ kind: DROP, count: 3, x, y: p.y + 0.75, z, spread: 0.3, dirX: Math.sin(a), dirY: 0.9, dirZ: Math.cos(a), cone: 0.6, speed: [2, 6], gravity: 12, life: [0.3, 0.7], size: [0.025, 0.06], color: 0xd8fff6, color2: p.color, power: 1.2 })
            burst({ kind: DUST, count: 1, x, y: p.y + 0.5, z, spread: 0.3, dirX: Math.sin(a), dirY: 0.3, dirZ: Math.cos(a), cone: 0.4, speed: [2, 5], drag: 2, life: [0.4, 0.9], size: [0.4, 0.9], color: 0xcfe9e6 })
          }
        } else if (p.behavior === 'breath' && due('fire', 0.8) > 0) {
          const spread = 0.35 + (0.8 - p.life) * 0.9
          burst({ kind: WISP, count: 1, x: p.x, y: p.y, z: p.z, spread, dirX: p.vx, dirY: 0.8, dirZ: p.vz, cone: 0.3, speed: [2, 6], life: [0.25, 0.6], size: [0.5, 1.2], color: p.color, color2: 0xeafff8, power: 0.75, drag: 1.5 })
          burst({ kind: GLOW, count: 1, x: p.x, y: p.y, z: p.z, spread, speed: [0.5, 2], lift: [0.5, 2.5], life: [0.4, 1], size: [0.03, 0.08], color: p.color, color2: 0xeafff8, power: 2.4 })
        } else if (p.behavior === 'homing' && due('lure', 0.12) > 0) {
          burst({ kind: GLOW, count: 1, x: p.x, y: p.y, z: p.z, spread: 0.2, speed: [0.1, 0.5], lift: [-0.4, 0.4], life: [0.5, 1.1], size: [0.03, 0.06], color: p.color, color2: 0xffe6a8, power: 2.2 })
        }
      }
    },
    rest(dt, x, y, z, gone) {
      if (dt <= 0) return
      if (gone < 1) {
        goldenDust(due('rest', dt * 95 * Math.sin(Math.PI * Math.min(1, gone + 0.12))), x, y + 0.35, z, 0.5, 0.62)
        return
      }
      // What is left of the hero keeps glimmering where they fell.
      const floor = arenaHeight(x, z)
      const count = due('rest', dt * 15)
      if (count > 0) {
        burst({ kind: GLOW, count, x, y: floor + 0.05, z, spread: 0.36, flat: true, speed: [0, 0.12], lift: [0.25, 0.85], life: [1.2, 2.8], size: [0.022, 0.055], color: 0xffae2e, color2: GOLD, power: 2.2, drag: 0.3 })
      }
      restLight -= dt
      if (restLight > 0) return
      restLight = 0.7
      marks.add(LIGHT, x, floor, z, 1.5, 0xffa526, 2.4, 0.85)
      burst({ kind: WISP, count: 2, x, y: floor + 0.2, z, spread: 0.2, flat: true, speed: [0, 0.06], lift: [0.2, 0.45], life: [1.8, 2.8], size: [0.22, 0.42], color: 0xffa526, power: 0.42, drag: 0.4 })
    },
  }
}
