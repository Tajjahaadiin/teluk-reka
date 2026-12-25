export type Site = 'utara' | 'selatan'

/** Walkable shore lookouts on the north and south edges of Laguna Koral. */
export const sites: Record<Site, readonly [number, number]> = {
  utara: [-26, -3],
  selatan: [-26, 5],
}

/** Walkable approach beside the scientist at [-23, -4]. */
export const scientist: readonly [number, number] = [-23, -3]

const NEAR = 1.55

/** Closest observation or scientist within reach, otherwise null. */
export function proximity(p: readonly [number, number]): Site | 'ilmuwan' | null {
  const [x, z] = p
  let best: Site | 'ilmuwan' | null = null
  let closest = NEAR
  const ds = Math.hypot(x - scientist[0], z - scientist[1])
  if (ds <= closest) {
    best = 'ilmuwan'
    closest = ds
  }
  for (const id of ['utara', 'selatan'] as const) {
    const [sx, sz] = sites[id]
    const d = Math.hypot(x - sx, z - sz)
    if (d <= closest) {
      best = id
      closest = d
    }
  }
  return best
}

/** Observation target; null targets the scientist's approach point. */
export function targetFor(site: Site | null): readonly [number, number] {
  return site === null ? scientist : sites[site]
}
