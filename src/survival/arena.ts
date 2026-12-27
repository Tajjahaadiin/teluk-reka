import type { MapArenaTheme } from './types.ts'

export const MAP_ARENA_THEMES: readonly MapArenaTheme[] = [
  { mapLevel: 1, skyTop: 0x6fd4f2, skyHorizon: 0xcff2f8, fogColor: 0xcff2f8, seaColor: 0x1ca3b8, ringEmissive: 0xff7b42, torchColor: 0xff9248, ambientParticleMode: 'spray' },
  { mapLevel: 2, skyTop: 0xe69868, skyHorizon: 0xf5c89e, fogColor: 0xf5c89e, seaColor: 0x2a8aa0, ringEmissive: 0xffc845, torchColor: 0xffc845, ambientParticleMode: 'gold_petals' },
  { mapLevel: 3, skyTop: 0x6a869e, skyHorizon: 0xb4cadb, fogColor: 0xb4cadb, seaColor: 0x246778, ringEmissive: 0xff5263, torchColor: 0xff5a45, ambientParticleMode: 'steam' },
  { mapLevel: 4, skyTop: 0x4f4482, skyHorizon: 0x8d7db8, fogColor: 0x8d7db8, seaColor: 0x2a3d72, ringEmissive: 0xc06bff, torchColor: 0xd07bff, ambientParticleMode: 'prism_up' },
  { mapLevel: 5, skyTop: 0x2d627a, skyHorizon: 0x6ca2b8, fogColor: 0x6ca2b8, seaColor: 0x177c72, ringEmissive: 0x3ef2a8, torchColor: 0x3ef2a8, ambientParticleMode: 'steam' },
  { mapLevel: 6, skyTop: 0x111c36, skyHorizon: 0x263b5e, fogColor: 0x263b5e, seaColor: 0x102845, ringEmissive: 0x4de8ff, torchColor: 0x4de8ff, ambientParticleMode: 'mist' },
  { mapLevel: 7, skyTop: 0x1e0e26, skyHorizon: 0x3b223e, fogColor: 0x3b223e, seaColor: 0x28122b, ringEmissive: 0xff3b5c, torchColor: 0xff3b5c, ambientParticleMode: 'embers' },
  { mapLevel: 8, skyTop: 0x3a120e, skyHorizon: 0x6b2c20, fogColor: 0x6b2c20, seaColor: 0x4d1d18, ringEmissive: 0xff5a26, torchColor: 0xff5a26, ambientParticleMode: 'ash' },
  { mapLevel: 9, skyTop: 0x2c200b, skyHorizon: 0x5c441c, fogColor: 0x5c441c, seaColor: 0x382c16, ringEmissive: 0xffc436, torchColor: 0xffd24c, ambientParticleMode: 'gold_petals' },
  { mapLevel: 10, skyTop: 0x290c12, skyHorizon: 0x54202b, fogColor: 0x54202b, seaColor: 0x421518, ringEmissive: 0xff364d, torchColor: 0xff4526, ambientParticleMode: 'embers' },
  { mapLevel: 11, skyTop: 0x150a26, skyHorizon: 0x38205c, fogColor: 0x38205c, seaColor: 0x1d123b, ringEmissive: 0xb84dff, torchColor: 0xc06bff, ambientParticleMode: 'prism_up' },
  { mapLevel: 12, skyTop: 0x09211e, skyHorizon: 0x184c45, fogColor: 0x184c45, seaColor: 0x0c3d36, ringEmissive: 0x25ff96, torchColor: 0x25ff96, ambientParticleMode: 'steam' },
  { mapLevel: 13, skyTop: 0x060e1c, skyHorizon: 0x132642, fogColor: 0x132642, seaColor: 0x0a1c34, ringEmissive: 0x2ee6ff, torchColor: 0x2ee6ff, ambientParticleMode: 'mist' },
  { mapLevel: 14, skyTop: 0x14040c, skyHorizon: 0x330d20, fogColor: 0x330d20, seaColor: 0x2b0a18, ringEmissive: 0xff224b, torchColor: 0xff224b, ambientParticleMode: 'embers' },
  { mapLevel: 15, skyTop: 0x0d4a66, skyHorizon: 0x5fa9b0, fogColor: 0x5fa9b0, seaColor: 0x0d5566, ringEmissive: 0x4fc3e8, torchColor: 0x7ce4ff, ambientParticleMode: 'spray' },
  { mapLevel: 16, skyTop: 0x150a30, skyHorizon: 0x4a2a6a, fogColor: 0x4a2a6a, seaColor: 0x1a1440, ringEmissive: 0xff8fd0, torchColor: 0xff8fd0, ambientParticleMode: 'prism_up' },
  { mapLevel: 17, skyTop: 0x04080a, skyHorizon: 0x1d2826, fogColor: 0x1d2826, seaColor: 0x081416, ringEmissive: 0xffb04a, torchColor: 0xffb04a, ambientParticleMode: 'mist' },
  { mapLevel: 18, skyTop: 0x2a1030, skyHorizon: 0xb05a50, fogColor: 0xb05a50, seaColor: 0x12424a, ringEmissive: 0xff7a5c, torchColor: 0xff8a5c, ambientParticleMode: 'gold_petals' },
  { mapLevel: 19, skyTop: 0x020c12, skyHorizon: 0x0e4a4c, fogColor: 0x0e4a4c, seaColor: 0x052a30, ringEmissive: 0x35e0c0, torchColor: 0x46ffd8, ambientParticleMode: 'prism_up' },
  { mapLevel: 20, skyTop: 0x0a1220, skyHorizon: 0x33475c, fogColor: 0x33475c, seaColor: 0x12263a, ringEmissive: 0x9fc4ff, torchColor: 0xffd08a, ambientParticleMode: 'mist' },
  // What the last ruler leaves of it when he stands up again.
  { mapLevel: 21, skyTop: 0x02030a, skyHorizon: 0x1a2350, fogColor: 0x1a2350, seaColor: 0x080c28, ringEmissive: 0xbfd6ff, torchColor: 0x8fb8ff, ambientParticleMode: 'prism_up' },
]

export const ARENA_RADIUS = 21.5
export const ARENA_SHORE_RADIUS = 25.5
export const ARENA_SEA_LEVEL = -0.26

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Organic shoreline radius variation around the single circular island. */
export function arenaShoreRadiusAt(x: number, z: number): number {
  const angle = Math.atan2(z, x)
  return (
    ARENA_RADIUS +
    0.85 * Math.sin(angle * 3 + 0.4) +
    0.55 * Math.cos(angle * 5 - 0.8) +
    0.3 * Math.sin(angle * 7 + 1.2)
  )
}

/** Signed distance inward from the walkable shoreline (> 0 is dry arena land). */
export function arenaShoreDistance(x: number, z: number): number {
  const r = Math.hypot(x, z)
  return arenaShoreRadiusAt(x, z) - r
}

/** Continuous ground height of the clean single-island boss arena. */
export function arenaHeight(x: number, z: number): number {
  const d = arenaShoreDistance(x, z)
  if (d >= 2.6) {
    // Nearly flat combat plateau with very subtle organic undulation (<= 0.06m)
    return 0.03 * Math.sin(x * 0.22) * Math.cos(z * 0.22)
  }
  if (d >= 0) {
    const t = smoothstep(0, 2.6, d)
    return -0.22 * (1 - t) + 0.03 * Math.sin(x * 0.22) * Math.cos(z * 0.22) * t
  }
  return Math.max(-1.65, -0.22 + d * 0.34)
}

/** How close to the shoreline anyone can walk. */
export const SHORE_MARGIN = 0.55

/** True when [x, z] is inside the walkable dry island arena. */
export function arenaWalkable(x: number, z: number, margin = SHORE_MARGIN): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false
  return arenaShoreDistance(x, z) >= margin
}

/** Clamps any world coordinate safely inside the walkable island arena. */
export function clampToArena(x: number, z: number, margin = 0.75): [number, number] {
  const fx = Number.isFinite(x) ? x : 0
  const fz = Number.isFinite(z) ? z : 0
  const maxR = Math.max(2, arenaShoreRadiusAt(fx, fz) - margin)
  const r = Math.hypot(fx, fz)
  if (r <= maxR || r < 1e-6) return [fx, fz]
  const s = maxR / r
  return [fx * s, fz * s]
}
