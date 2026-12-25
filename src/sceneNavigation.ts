import { bridgeClearance, cliffDistance, deck, dock, dunes, elevationAt, pool, railClearance, shoreDistance, stairClearance, type Point } from './terrain.ts'
export { deck, pool, type Point }
export type Station = 'A' | 'B' | 'C'

export const stops: { id: Station; target: Point }[] = [
  { id: 'A', target: [-20, 0] },
  { id: 'B', target: [-4, -19.5] },
  { id: 'C', target: [21, 1] },
]
export const start: Point = [0, 24]

/** Continuous walking height across plaza, wooden stairs, cliff terrace, and arched Mangrove bridge. */
export function heightAt(x: number, z: number): number {
  return elevationAt(x, z)
}

// Centre exclusion radii already include player clearance.
const obstacles = [
  [-20, -3, 2.4], [-4, -22, 2.4], [21, -2, 2.4],
  [-27, -7, 2.4], [-22, 6, 2.4], [5, -22, 2.4], [28, 1, 2.4],
  [-2, 21, .9], [-23, -4, .9], [3, -15, 1], [25, 4, .9],
  ...dunes.map(([x, z, r]) => [x, z, r + .2]),
]

// Conservative travel distance: shore field gradient is bounded by 2.5;
// the remaining fields are unit Lipschitz, including at deck transitions.
function clearance(x: number, z: number) {
  const pier = Math.min(dock.halfWidth - Math.abs(x), z - dock.back, dock.front - .42 - z)
  let gap = Math.max((shoreDistance(x, z) - .6) / 2.5, pier, bridgeClearance(x, z))
  if (gap < 0) return gap
  const cd = cliffDistance(x, z)
  gap = Math.min(gap, railClearance(x, z), Math.max(-1.55 - cd, cd - .35, stairClearance(x, z)))
  for (const [a, b, radius] of obstacles) {
    gap = Math.min(gap, Math.sqrt((x-a)**2 + (z-b)**2) - radius)
  }
  return gap
}

export function walkable([x, z]: Point) {
  return clearance(x, z) >= 0
}

export function nearby([x, z]: Point) {
  return stops.find(({ target: [a, b] }) => Math.hypot(a - x, b - z) <= 1.55)?.id ?? null
}

// Small substeps keep keyboard movement responsive along shorelines, stairs, and bridges.
export function slide([x, z]: Point, dx: number, dz: number): Point {
  const n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / .06)
  for (let i = 0; i < n; i++) {
    const nx = x + dx/n, nz = z + dz/n
    if (walkable([nx, z])) x = nx
    if (walkable([x, nz])) z = nz
  }
  return [x, z]
}

function clear([x, z]: Point, [tx, tz]: Point) {
  const dx = tx - x, dz = tz - z, length = Math.hypot(dx, dz)
  for (let s = 0; s < length;) {
    const gap = clearance(x + dx * (s / length), z + dz * (s / length))
    // Keep shortcuts off tangent contacts, tapering at exact user endpoints.
    if (gap < Math.min(.005, s * .1, (length - s) * .1)) return false
    s += Math.max(.001, gap)
  }
  return true
}

// Cache checked edges, not just cell occupancy: diagonals can clip posts.
const step = .4, width = Math.ceil((deck.right - deck.left) / step) + 1
const size = width * (Math.ceil((deck.front - deck.back) / step) + 1)
const cells: Point[] = Array.from({ length: size }, (_, i) =>
  [deck.left + (i % width) * step, deck.back + Math.floor(i / width) * step])
const gaps = cells.map(([x, z]) => clearance(x, z) - .015)
const checked = new Uint8Array(size), links = new Uint8Array(size)
const queue = new Int32Array(size), previous = new Int32Array(size)
const directions = [-1, 1, -width, width, -width-1, -width+1, width-1, width+1]

function anchor(p: Point) {
  const col = Math.round((p[0] - deck.left) / step), row = Math.round((p[1] - deck.back) / step)
  let best = -1, distance = Infinity
  for (let j = row-2; j <= row+2; j++) for (let i = col-2; i <= col+2; i++) {
    const k = j * width + i
    if (!(gaps[k] >= 0)) continue
    const [x, z] = cells[k], d = (x - p[0])**2 + (z - p[1])**2
    if (d < distance && clear(p, cells[k])) {
      distance = d
      best = k
    }
  }
  return best
}

export function route(from: Point, to: Point): Point[] {
  if (!walkable(from) || !walkable(to)) return []
  if (clear(from, to)) return [to]
  const first = anchor(from), last = anchor(to)
  if (first < 0 || last < 0) return []
  previous.fill(-1)
  previous[first] = first
  queue[0] = first
  let tail = 1
  for (let i = 0; i < tail && previous[last] < 0; i++) {
    const k = queue[i]
    for (let j = 0; j < directions.length; j++) {
      const n = k + directions[j], bit = 1 << j
      if (previous[n] !== -1 || gaps[n] < 0) continue
      if (!(checked[k] & bit)) {
        checked[k] |= bit
        if (gaps[k] + gaps[n] >= step * Math.SQRT2 || clear(cells[k], cells[n])) links[k] |= bit
      }
      if (!(links[k] & bit)) continue
      previous[n] = k
      queue[tail++] = n
    }
  }
  if (previous[last] < 0) return []
  const chain = [to]
  for (let i = last; i !== first; i = previous[i]) chain.push(cells[i])
  chain.push(cells[first])
  const path: Point[] = []
  // Probe progressively longer shortcuts instead of tracing every prefix.
  let i = chain.length - 1
  while (i >= 0) {
    let next = i
    for (let stride = 1; next > 0; stride *= 2) {
      const candidate = Math.max(0, i - stride)
      if (!clear(from, chain[candidate])) break
      next = candidate
    }
    while (next > 0 && clear(from, chain[next-1])) next--
    from = chain[next]
    path.push(from)
    i = next - 1
  }
  return path
}

export function advance(position: Point, path: Point[], budget: number): Point {
  while (path.length && budget > 0) {
    const [x, z] = position
    const dx = path[0][0] - x, dz = path[0][1] - z
    const length = Math.hypot(dx, dz)
    if (budget < length) return [x + dx * (budget / length), z + dz * (budget / length)]
    position = path.shift()!
    budget -= length
  }
  return position
}
