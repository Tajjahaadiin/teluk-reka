/** Light, sky and ground colours of one territory. Angles in degrees, colours in sRGB. */
export interface Mood {
  zenith: number
  sky: number
  haze: number
  /** Haze per metre; the horizon disappears sooner when it is higher. */
  density: number
  /** Colour the air takes on towards the sun, and how strongly. */
  glow: number
  glowPower: number
  sun: number
  sunPower: number
  /** 0 is straight ahead of the starting position, positive to the right. */
  sunAt: number
  sunHeight: number
  /** Brightness of the light that comes from the sky itself. */
  ambient: number
  cloud: number
  cover: number
  stars: number
  /** 1 turns the sun into a black disc with a corona. */
  eclipse: number
  sea: number
  sand: number
  stone: number
  grass: number
  /** The great coral on the horizon. */
  coral: number
  coralPower: number
  exposure: number
  /** Tint of the dark and bright parts of the finished picture. */
  shadow: number
  light: number
  saturation: number
}

const GOLDEN: Mood = {
  zenith: 0x2a5f90, sky: 0x8fb2ba, haze: 0xb9bda8, density: 0.0072,
  glow: 0xffb053, glowPower: 1.2,
  sun: 0xffd6a0, sunPower: 5, sunAt: 44, sunHeight: 20, ambient: 0.95,
  cloud: 0xfff3dc, cover: 0.58, stars: 0, eclipse: 0,
  sea: 0x14606b, sand: 0xbca379, stone: 0x9b9486, grass: 0x9a8f38,
  coral: 0xffb835, coralPower: 1.35,
  exposure: 0.96, shadow: 0x14283a, light: 0xfff2d8, saturation: 1.06,
}

const mood = (changes: Partial<Mood>): Mood => ({ ...GOLDEN, ...changes })

/** One mood per territory, in map order. */
export const MOODS: readonly Mood[] = [
  // 1 · golden morning over the coast
  mood({}),
  // 2 · amber sunset on the golden current
  mood({
    zenith: 0x34507f, sky: 0xc08f74, haze: 0xd3a078, density: 0.0078, glow: 0xff7d2a, glowPower: 1.45,
    sun: 0xffab62, sunPower: 4.8, sunAt: 34, sunHeight: 13, ambient: 0.9, cloud: 0xffcf9a, cover: 0.6,
    sea: 0x205a70, sand: 0xb58f69, stone: 0x958a80, grass: 0xa87a30, shadow: 0x1f1f3c, light: 0xffe6c4,
  }),
  // 3 · steel overcast around the claw fortress
  mood({
    zenith: 0x3b4650, sky: 0x76838a, haze: 0x97a2a2, density: 0.013, glow: 0xd9c08a, glowPower: 0.55,
    sun: 0xe6e0cf, sunPower: 2.7, sunAt: -38, sunHeight: 34, ambient: 1.1, cloud: 0xd7dcdb, cover: 0.86,
    sea: 0x24454e, sand: 0x958a78, stone: 0x7d8283, grass: 0x7d7a48, coral: 0xffc861, coralPower: 1.05,
    shadow: 0x161f29, light: 0xf0f2ee, saturation: 0.86,
  }),
  // 4 · violet dusk under the first stars
  mood({
    zenith: 0x17173c, sky: 0x64477f, haze: 0xa07794, density: 0.0095, glow: 0xff8f86, glowPower: 1.05,
    sun: 0xffb3a0, sunPower: 3.4, sunAt: 46, sunHeight: 14, ambient: 0.95, cloud: 0xe8b4c4, cover: 0.5, stars: 0.6,
    sea: 0x2a2f5c, sand: 0x927b83, stone: 0x7b7589, grass: 0x8c6a6e, coral: 0xffb35c, coralPower: 1.5,
    shadow: 0x17143a, light: 0xffe4e2, saturation: 0.98,
  }),
  // 5 · emerald mist over the lagoon
  mood({
    zenith: 0x24505a, sky: 0x74a098, haze: 0x9dbbaa, density: 0.0155, glow: 0xf2e6a4, glowPower: 0.75,
    sun: 0xf4ecc6, sunPower: 3.2, sunAt: 28, sunHeight: 30, ambient: 1.05, cloud: 0xe4efe4, cover: 0.62,
    sea: 0x1b5c56, sand: 0x958f75, stone: 0x7c8a80, grass: 0x5f8a4e, coral: 0xffd468, coralPower: 1.15,
    shadow: 0x0f2a2a, light: 0xf4fbe8, saturation: 0.92,
  }),
  // 6 · moonlit night
  mood({
    zenith: 0x060b1c, sky: 0x1b3050, haze: 0x2f4c66, density: 0.0088, glow: 0x7fb6ea, glowPower: 0.75,
    sun: 0xa9c8ff, sunPower: 2.9, sunAt: 27, sunHeight: 17, ambient: 1.15, cloud: 0x7f9cc4, cover: 0.46, stars: 1,
    sea: 0x0d2a44, sand: 0x6f7480, stone: 0x626b7a, grass: 0x4b627a, coral: 0xffc65a, coralPower: 1.6,
    exposure: 1.15, shadow: 0x0a1330, light: 0xe6f0ff, saturation: 0.95,
  }),
  // 7 · crimson twilight at the king's court
  mood({
    zenith: 0x130b22, sky: 0x4f2741, haze: 0x81474a, density: 0.0095, glow: 0xff6a34, glowPower: 1.25,
    sun: 0xffa07a, sunPower: 3.9, sunAt: 36, sunHeight: 14, ambient: 0.95, cloud: 0xd8878a, cover: 0.62, stars: 0.35,
    sea: 0x2c1f3a, sand: 0x86695f, stone: 0x736768, grass: 0x7d4a38, coral: 0xffa04a, coralPower: 1.5,
    shadow: 0x170d2a, light: 0xffe4d2, saturation: 0.97,
  }),
  // 8–14 · the same shores once the overclock has poisoned them
  mood({
    zenith: 0x120f18, sky: 0x452a2c, haze: 0x7c4c38, density: 0.0115, glow: 0xff6a1c, glowPower: 1.45,
    sun: 0xffa266, sunPower: 4.1, sunAt: 38, sunHeight: 15, ambient: 0.98, cloud: 0xa8654c, cover: 0.8,
    sea: 0x2a1f28, sand: 0x7e6050, stone: 0x676060, grass: 0x7a4226, coral: 0xff8a34, coralPower: 1.55,
    shadow: 0x120f1c, light: 0xffe2c4, saturation: 0.97,
  }),
  mood({
    zenith: 0x0d1218, sky: 0x3c3c34, haze: 0x726747, density: 0.0115, glow: 0xffcb50, glowPower: 1.2,
    sun: 0xffdfa0, sunPower: 3.9, sunAt: -34, sunHeight: 19, ambient: 1, cloud: 0xa49468, cover: 0.88,
    sea: 0x1c2a2c, sand: 0x7c7058, stone: 0x68655c, grass: 0x877228, coral: 0xffd04a, coralPower: 1.5,
    shadow: 0x0e151c, light: 0xfff4d8, saturation: 0.95,
  }),
  mood({
    zenith: 0x0d0b16, sky: 0x3d1e2a, haze: 0x6c3532, density: 0.012, glow: 0xff4a1c, glowPower: 1.5,
    sun: 0xff9072, sunPower: 4, sunAt: 27, sunHeight: 13, ambient: 1, cloud: 0x98504a, cover: 0.82,
    sea: 0x1e1624, sand: 0x735650, stone: 0x5f5658, grass: 0x6c3428, coral: 0xff7c40, coralPower: 1.6,
    shadow: 0x100c1c, light: 0xffdccc, saturation: 0.97,
  }),
  mood({
    zenith: 0x070618, sky: 0x2a2152, haze: 0x4d4079, density: 0.0105, glow: 0xc58aff, glowPower: 1.1,
    sun: 0xddbcff, sunPower: 3.5, sunAt: 42, sunHeight: 18, ambient: 1.05, cloud: 0x8a70bc, cover: 0.6, stars: 0.9,
    sea: 0x15163c, sand: 0x6a617e, stone: 0x5d576e, grass: 0x5a4a80, coral: 0xffb0c8, coralPower: 1.45,
    shadow: 0x0d0a2c, light: 0xf4e8ff, saturation: 0.97,
  }),
  mood({
    zenith: 0x04100f, sky: 0x1b3d35, haze: 0x426a56, density: 0.0125, glow: 0xc8ff9a, glowPower: 0.95,
    sun: 0xdcffd0, sunPower: 3.3, sunAt: -30, sunHeight: 22, ambient: 1.05, cloud: 0x6f9a80, cover: 0.74,
    sea: 0x0d3632, sand: 0x666f5c, stone: 0x59635b, grass: 0x4b7a42, coral: 0xffe070, coralPower: 1.45,
    shadow: 0x071c20, light: 0xf0ffe8, saturation: 0.95,
  }),
  mood({
    zenith: 0x02040b, sky: 0x10243c, haze: 0x26435c, density: 0.0092, glow: 0x5cc8ff, glowPower: 0.95,
    sun: 0xaae2ff, sunPower: 3.2, sunAt: 15, sunHeight: 15, ambient: 1.15, cloud: 0x4c7290, cover: 0.42, stars: 1,
    eclipse: 1, sea: 0x0a2236, sand: 0x5c6876, stone: 0x525d6c, grass: 0x365e78, coral: 0x9fe4ff, coralPower: 1.45,
    exposure: 1.15, shadow: 0x061230, light: 0xe6f6ff, saturation: 0.97,
  }),
  mood({
    zenith: 0x050208, sky: 0x280f1f, haze: 0x4a1f30, density: 0.0105, glow: 0xff3a5c, glowPower: 1.35,
    sun: 0xff9ca0, sunPower: 3.6, sunAt: 13, sunHeight: 15, ambient: 1.1, cloud: 0x7a3448, cover: 0.62, stars: 0.7,
    eclipse: 1, sea: 0x190b18, sand: 0x665056, stone: 0x574c52, grass: 0x5c2c38, coral: 0xff7a62, coralPower: 1.65,
    exposure: 1.12, shadow: 0x0e0618, light: 0xffdede, saturation: 1,
  }),
  // 15 · clear, cold morning above the drop-off
  mood({
    zenith: 0x0b3354, sky: 0x3d7f98, haze: 0x6fa3aa, density: 0.0066, glow: 0xffe9b8, glowPower: 1.05,
    sun: 0xf4ffe6, sunPower: 4.6, sunAt: 24, sunHeight: 36, ambient: 1.05, cloud: 0xd8f4f0, cover: 0.4,
    sea: 0x0a5c6c, sand: 0xa7a58c, stone: 0x7b8c8c, grass: 0x4d8a72, coral: 0x9ff4ff, coralPower: 1.35,
    shadow: 0x07283a, light: 0xeefff6, saturation: 1.04,
  }),
  // 16 · thunder behind violet clouds
  mood({
    zenith: 0x060718, sky: 0x1b1c44, haze: 0x343460, density: 0.0115, glow: 0xb880ff, glowPower: 0.7,
    sun: 0xd6d0ff, sunPower: 3.3, sunAt: -26, sunHeight: 24, ambient: 1.15, cloud: 0x565a92, cover: 0.92,
    sea: 0x121a40, sand: 0x6a6a82, stone: 0x5a5e78, grass: 0x4a4a84, coral: 0xff8fd8, coralPower: 1.35,
    exposure: 1.12, shadow: 0x070a2a, light: 0xf0ecff, saturation: 1,
  }),
  // 17 · the hour without light, fog up to the knees
  mood({
    zenith: 0x030607, sky: 0x141f1f, haze: 0x2f3b36, density: 0.021, glow: 0xffb04a, glowPower: 0.95,
    sun: 0xc8dccc, sunPower: 2.4, sunAt: 38, sunHeight: 30, ambient: 1.15, cloud: 0x45544e, cover: 0.8,
    sea: 0x0a1a1c, sand: 0x5f5e52, stone: 0x50564f, grass: 0x4a5a3c, coral: 0xffa83c, coralPower: 1.8,
    exposure: 1.2, shadow: 0x050d10, light: 0xfff0d4, saturation: 0.88,
  }),
  // 18 · evening over the drowned court, red as its coral
  mood({
    zenith: 0x121a3c, sky: 0x40486c, haze: 0x6a6274, density: 0.0075, glow: 0xff7a3c, glowPower: 1.25,
    sun: 0xffc49a, sunPower: 4.4, sunAt: 36, sunHeight: 14, ambient: 1, cloud: 0xd88a7a, cover: 0.55, stars: 0.35,
    sea: 0x123f56, sand: 0x94806f, stone: 0x7c7a7c, grass: 0x9c5438, coral: 0xff5a3c, coralPower: 1.6,
    shadow: 0x1a1236, light: 0xffeada, saturation: 1.05,
  }),
  // 19 · jade night at the bottom of the world
  mood({
    zenith: 0x01060d, sky: 0x06222e, haze: 0x133a42, density: 0.0085, glow: 0x4ce0c8, glowPower: 0.7,
    sun: 0xd4fff0, sunPower: 3.7, sunAt: 22, sunHeight: 24, ambient: 1.15, cloud: 0x2c5f66, cover: 0.45, stars: 1,
    sea: 0x04323a, sand: 0x5f7470, stone: 0x51655f, grass: 0x2f7a66, coral: 0x5cffd8, coralPower: 1.45,
    exposure: 1.14, shadow: 0x03171e, light: 0xe8fff6, saturation: 1.02,
  }),
  // 20 · a cold moon over the place where the first diver went down
  mood({
    zenith: 0x060b16, sky: 0x26384e, haze: 0x54687c, density: 0.0088, glow: 0xdfe9ff, glowPower: 1,
    sun: 0xdde8ff, sunPower: 4.2, sunAt: -64, sunHeight: 30, ambient: 1.3, cloud: 0x8094aa, cover: 0.62, stars: 0.8,
    sea: 0x122a3e, sand: 0x7b8088, stone: 0x666c76, grass: 0x4c5c5e, coral: 0xffcf8a, coralPower: 1.5,
    exposure: 1.1, shadow: 0x0a1426, light: 0xf2f5ff, saturation: 0.86,
  }),
  // 20, once he has risen: the sea has put out the moon
  mood({
    zenith: 0x010208, sky: 0x0b1240, haze: 0x1c2a66, density: 0.0082, glow: 0x8fb4ff, glowPower: 1.05,
    sun: 0xc4d6ff, sunPower: 3.9, sunAt: 21, sunHeight: 23, ambient: 1.4, cloud: 0x3a4c9a, cover: 0.5, stars: 1,
    eclipse: 1, sea: 0x060c30, sand: 0x5d688c, stone: 0x505a80, grass: 0x35509a, coral: 0xb8d4ff, coralPower: 1.8,
    exposure: 1.16, shadow: 0x050a2c, light: 0xf0f4ff, saturation: 1.08,
  }),
]

export function moodOf(mapIndex: number): Mood {
  return MOODS[Math.max(0, Math.min(MOODS.length - 1, Math.trunc(mapIndex) || 0))]
}

/** Unit vector to the sun. */
export function sunDirection({ sunAt, sunHeight }: Mood): [number, number, number] {
  const at = (sunAt * Math.PI) / 180
  const up = (sunHeight * Math.PI) / 180
  return [Math.sin(at) * Math.cos(up), Math.sin(up), -Math.cos(at) * Math.cos(up)]
}
