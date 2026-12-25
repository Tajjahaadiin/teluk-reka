export type Point = readonly [x: number, z: number]

export const deck = { left: -36, right: 36, back: -30, front: 30 }
export const pool = { left: -29, right: -23, back: -2, front: 4 }
export const dock = { halfWidth: 1.5, back: 23, front: 29 }

export function smooth(a: number, b: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// Signed shore field in world units. Vary the shoulders, keeping the four
// cardinal survey points fixed. Bound the gradient for navigation ray steps.
function coast(u: number, v: number, rx: number, rz: number) {
  const a = u / rx, b = v / rz
  const d = (1 - Math.sqrt(a*a + b*b)) * Math.min(rx, rz)
  if (Math.abs(d) >= 4) return d
  const wave = .56 * Math.sin(u * .68) * Math.sin(v * .83) + .27 * Math.sin(u * 1.23) * Math.sin(v * .52)
  return d + wave * (1 - Math.abs(d) / 4)
}

export function shoreDistance(x: number, z: number) {
  const islands = Math.max(coast(x, z-19, 12, 7), coast(x+23, z, 11, 13),
    coast(x, z+19, 14, 9), coast(x-23, z, 10, 12))
  return Math.min(islands, -coast(x+26, z-1, 3, 3))
}

export const cliffTerrace = { cx: 0, cz: -22, rx: 10, rz: 5, yaw: 0, height: 2.4 } as const
export const cliffStair = {
  start: [0, -14] as Point, end: [0, -19] as Point,
  halfWidth: 1.6, y0: 0, y1: cliffTerrace.height,
} as const

export interface ArchedBridge {
  readonly id: string
  readonly start: Point
  readonly end: Point
  readonly halfWidth: number
  readonly archHeight: number
}

export const bridges: readonly ArchedBridge[] = [
  { id: 'sw', start: [-7, 16], end: [-19, 8], halfWidth: 1.8, archHeight: 1.05 },
  { id: 'nw', start: [-7, -15], end: [-19, -8], halfWidth: 1.8, archHeight: 1.05 },
  { id: 'se', start: [7, 16], end: [19, 8], halfWidth: 1.8, archHeight: 1.05 },
  { id: 'ne', start: [7, -15], end: [19, -8], halfWidth: 1.8, archHeight: 1.05 },
]

const spans = bridges.map(b => {
  const dx = b.end[0] - b.start[0], dz = b.end[1] - b.start[1]
  const len = Math.hypot(dx, dz)
  return { ...b, len, ux: dx / len, uz: dz / len }
})

export function cliffDistance(x: number, z: number) {
  const { cx, cz, rx, rz } = cliffTerrace
  return (1 - Math.sqrt(((x-cx)/rx)**2 + ((z-cz)/rz)**2)) * rz
}

export function stairClearance(x: number, z: number) {
  return Math.min(cliffStair.halfWidth - .6 - Math.abs(x), cliffStair.start[1] + .4 - z, z - cliffStair.end[1] + .4)
}

export function bridgeClearance(x: number, z: number) {
  let gap = -Infinity
  for (const b of spans) {
    const dx = x - b.start[0], dz = z - b.start[1]
    const u = dx*b.ux + dz*b.uz, v = Math.abs(dx*b.uz - dz*b.ux)
    gap = Math.max(gap, Math.min(u, b.len-u, b.halfWidth-.62-v))
  }
  return gap
}

// Rails remain solid where planks overlap walkable sand. Include the round
// end posts so a diagonal approach cannot slip through at the landings.
export function railClearance(x: number, z: number) {
  const ax = Math.abs(x)
  let gap = Math.hypot(ax - dock.halfWidth, Math.max(0, dock.back-z, z-dock.front)) - .56
  gap = Math.min(gap, Math.hypot(ax - cliffStair.halfWidth + .06, Math.max(0, z-cliffStair.start[1], cliffStair.end[1]-z)) - .54)
  for (const b of spans) {
    const dx = x - b.start[0], dz = z - b.start[1]
    const u = dx*b.ux + dz*b.uz, v = Math.abs(dx*b.uz - dz*b.ux)
    const a = Math.max(0, -u, u-b.len)
    gap = Math.min(gap, Math.sqrt(a*a + (v-b.halfWidth+.08)**2) - .54)
  }
  return gap
}

function stairHeight(z: number) {
  const t = (z-cliffStair.start[1]) / (cliffStair.end[1]-cliffStair.start[1])
  return cliffStair.y1 * Math.max(0, Math.min(1, t))
}

export function elevationAt(x: number, z: number): number {
  for (const b of spans) {
    const dx = x - b.start[0], dz = z - b.start[1]
    const t = (dx*b.ux + dz*b.uz) / b.len
    if (t > 0 && t < 1 && Math.abs(dx*b.uz - dz*b.ux) <= b.halfWidth) return b.archHeight * 4*t*(1-t)
  }
  if (Math.abs(x) <= cliffStair.halfWidth && z >= cliffStair.end[1]) return stairHeight(z)
  return cliffDistance(x, z) >= 0 ? cliffTerrace.height : 0
}

export const dunes = [
  [-9, 20, 1.15, .42], [-5, 24, .85, .32], [8, 22, 1, .36], [5, 14.7, .84, .32],
  [-31, -3, 1, .4], [-29, 7, 1.16, .46], [-23, -10.5, .9, .34], [-15, 1, .95, .38],
  [-11.7, -18, .85, .3], [11.5, -19, 1, .41], [-4, -12.6, .78, .27],
  [17, 3, .95, .36], [22, -9, 1.1, .45], [29, -5, .88, .32], [25, 9, .92, .38],
] as const

export function sandHeight(x: number, z: number, d = shoreDistance(x, z)) {
  if (d < 0) return -.22 + d * (.74 - .32*d)
  const beach = -.22 * (1 - smooth(0, .45, d))
  if (z < -15) {
    const cliff = cliffTerrace.height * smooth(-1, .2, cliffDistance(x, z))
    // Cut through the escarpment under the treads, not across the top landing.
    if (cliff > 0) {
      const edge = smooth(cliffStair.halfWidth-.1, cliffStair.halfWidth+.45, Math.abs(x))
      return Math.min(cliff, stairHeight(z) + edge * cliffTerrace.height)
    }
  }
  for (const [a, b, r, h] of dunes) {
    const t = 1 - ((x-a)**2 + (z-b)**2) / (r*r)
    if (t > 0) return beach + h * t*t * smooth(.06, .53, d)
  }
  return beach || 0
}
