import test from 'node:test'
import assert from 'node:assert/strict'
import {
  proximity,
  scientist,
  sites,
  targetFor,
} from '../src/lagoonQuest.ts'
import { advance, route, start, walkable } from '../src/sceneNavigation.ts'
import { resolvePlayerNpcCollisions } from '../src/worldNpcCollision.ts'
import { createProgress } from '../src/progress.ts'

const SPAWN = start
const STATION_A = [-20, 0]
const ILMUWAN = [-23, -4]
const LAGOON_CENTER = [-26, 1]
const PLAYER_RADIUS = 0.42
const NPC_RADIUS = 0.42

function walkTo(target) {
  let position = SPAWN
  const path = route(position, target)
  assert.ok(path.length, `no route from spawn to ${target}`)
  for (let i = 0; path.length && i < 1000; i++) {
    position = advance(position, path, 0.21)
    assert.ok(walkable(position), `left walkable ground at ${position}`)
  }
  assert.ok(Math.hypot(position[0] - target[0], position[1] - target[1]) <= 0.01)
  return position
}

test('lagoon contract exposes both observation sites, the scientist and their targets', () => {
  assert.deepEqual(Object.keys(sites).sort(), ['selatan', 'utara'])
  assert.deepEqual(targetFor('utara'), sites.utara)
  assert.deepEqual(targetFor('selatan'), sites.selatan)
  assert.deepEqual(targetFor(null), scientist)
  assert.notDeepEqual(targetFor('utara'), targetFor('selatan'))
  const before = sites.utara.slice()
  proximity(sites.utara)
  assert.deepEqual(sites.utara, before)
})

test('north and south lookouts sit on opposite lagoon edges and are reachable from spawn', () => {
  const north = sites.utara
  const south = sites.selatan
  assert.ok(north[1] < LAGOON_CENTER[1], 'utara should be north of the lagoon centre')
  assert.ok(south[1] > LAGOON_CENTER[1], 'selatan should be south of the lagoon centre')
  assert.ok(Math.hypot(north[0] - south[0], north[1] - south[1]) > 2, 'lookouts must be distinct')
  for (const site of ['utara', 'selatan']) {
    assert.equal(walkable(sites[site]), true, `${site} must be walkable`)
    walkTo(sites[site])
    assert.equal(proximity(sites[site]), site)
  }
})

test('scientist approach is reachable, close enough to talk, and clear of the NPC collider', () => {
  assert.equal(walkable(scientist), true)
  walkTo(scientist)
  const talkDistance = Math.hypot(scientist[0] - ILMUWAN[0], scientist[1] - ILMUWAN[1])
  assert.ok(talkDistance <= 2.8, 'approach should be inside the scientist talk radius')
  assert.ok(talkDistance > PLAYER_RADIUS + NPC_RADIUS, 'approach must not overlap the scientist collider')

  const mesh = { position: { x: ILMUWAN[0], y: 0, z: ILMUWAN[1] }, rotation: { y: 0 } }
  const result = resolvePlayerNpcCollisions([...scientist], [
    { id: 'ilmuwan', mesh, radius: NPC_RADIUS },
  ], 0.016)
  assert.deepEqual(result.position, [...scientist], 'standing at the approach must not be pushed out')
  assert.equal(result.activeNpcId, 'ilmuwan')
  assert.equal(proximity(scientist), 'ilmuwan')
})

test('proximity only reports a nearby objective and ignores station A', () => {
  assert.equal(proximity(STATION_A), null)
  assert.equal(proximity([0, 24]), null)
  for (const site of ['utara', 'selatan']) {
    const distance = Math.hypot(sites[site][0] - STATION_A[0], sites[site][1] - STATION_A[1])
    assert.ok(distance > 2, `${site} observation must not overlap station A`)
  }
  assert.ok(Math.hypot(scientist[0] - STATION_A[0], scientist[1] - STATION_A[1]) > 2)
  assert.equal(proximity(sites.utara), 'utara')
  assert.equal(proximity(sites.selatan), 'selatan')
  assert.equal(proximity(sites.utara.map((v, i) => v + (i === 0 ? 1.2 : 0))), 'utara')
  assert.equal(proximity(sites.selatan.map((v, i) => v + (i === 0 ? 1.2 : 0))), 'selatan')
})

test('station A completion remains authoritative across late, early and reset paths', () => {
  const storage = new Map()
  const previous = globalThis.localStorage
  globalThis.localStorage = {
    getItem: key => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: key => storage.delete(key),
  }
  try {
    const p = createProgress()
    p.record('A', 180, true)
    assert.equal(p.read().A.completed, true)
    // A late second observation must not revoke completion.
    p.record('A', 60, false)
    assert.equal(p.read().A.completed, true)
    assert.equal(createProgress().read().A.completed, true)

    const fresh = createProgress()
    fresh.reset()
    assert.equal(fresh.read().A.completed, false)
    // Completing on the first observation is enough, and the result persists.
    fresh.record('A', 0, true)
    assert.equal(fresh.read().A.completed, true)
    assert.equal(createProgress().read().A.completed, true)
  } finally {
    if (previous === undefined) delete globalThis.localStorage
    else globalThis.localStorage = previous
  }
})
