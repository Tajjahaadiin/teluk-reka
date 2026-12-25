import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, heightAt, nearby, route, slide, start, stops, walkable } from '../src/sceneNavigation.ts'
import { bridges, dock, dunes, sandHeight, shoreDistance } from '../src/terrain.ts'
import { signals } from '../src/expedition.ts'

function follow(from, target) {
  const path = route(from, target)
  assert.deepEqual(path.at(-1), target, `No route from ${from} to ${target}`)
  let position = from
  for (let step = 0; path.length && step < 5000; step++) {
    const next = advance(position, path, .025)
    assert.ok(walkable(next), `Blocked position ${next} from ${from} to ${target}`)
    assert.ok(Math.hypot(next[0] - position[0], next[1] - position[1]) <= .025 + 1e-10)
    assert.ok(Math.abs(heightAt(...next) - heightAt(...position)) < .013, `Height jump at ${next}`)
    position = next
  }
  assert.equal(path.length, 0)
  assert.deepEqual(position, target)
  return position
}

for (const [id, target] of Object.entries({ A: [-20, 0], B: [-4, -19.5], C: [21, 1] })) {
  test(`station ${id} is reachable from spawn and both other stations`, () => {
    assert.deepEqual(stops.find(stop => stop.id === id)?.target, target)
    for (const from of [start, ...stops.filter(stop => stop.id !== id).map(stop => stop.target)]) {
      assert.equal(nearby(follow(from, target)), id)
    }
  })
}

test('complete signal circuit, including NPC approaches and return to the dock', () => {
  assert.deepEqual(start, [0, 24])
  assert.deepEqual(signals.map(s => [s.id, ...s.target]), [
    ['south', 2, 18], ['west', -22, 2], ['north', 0, -21], ['east', 25, -4],
  ])
  let position = start
  const approaches = [[-1, 21], [-23, -3], [3, -14], [25, 5]]
  for (const [i, signal] of signals.entries()) {
    position = follow(position, approaches[i])
    position = follow(position, signal.target)
  }
  follow(position, [0, 21])
  follow([0, 21], [0, 28.5])
})

test('four diagonal decks are continuous both ways and have solid side rails', () => {
  assert.equal(bridges.length, 4)
  for (const b of bridges) {
    assert.equal(b.halfWidth, 1.8)
    const [x, z] = b.start, dx = b.end[0]-x, dz = b.end[1]-z
    const mx = x+dx/2, mz = z+dz/2, len = Math.hypot(dx, dz)
    assert.ok(shoreDistance(mx, mz) < 0)
    assert.ok(Math.abs(heightAt(mx, mz)-b.archHeight) < 1e-8)
    for (const side of [-1, 1]) {
      assert.ok(!walkable([mx+side*1.7*dz/len, mz-side*1.7*dx/len]))
    }
    follow(b.start, b.end)
    follow(b.end, b.start)
  }
})

test('stairs climb to level terrace without buried steps', () => {
  follow([0, -14], [0, -21])
  for (let i = 0; i <= 50; i++) {
    const z = -14-i/10
    assert.ok(Math.abs(heightAt(0, z) - 2.4*i/50) < 1e-8)
    assert.ok(sandHeight(0, z) <= heightAt(0, z))
  }
  for (const p of [[-4, -22], [-4, -19.5], [5, -22], [0, -21]]) {
    assert.equal(heightAt(...p), 2.4)
    assert.equal(sandHeight(...p), 2.4)
  }
})

test('sea, lagoon, cliff, buildings, NPCs, dunes and rails reject destinations', () => {
  const blocked = [[0, 0], [-26, 1], [0, 29], [dock.halfWidth, 24], [3, -17],
    [-20, -3], [-4, -22], [21, -2], [-27, -7], [-22, 6], [5, -22], [28, 1],
    [-2, 21], [-23, -4], [3, -15], [25, 4], ...dunes.map(([x, z]) => [x, z])]
  for (const point of blocked) {
    assert.equal(walkable(point), false, `Expected obstacle at ${point}`)
    assert.deepEqual(route(start, point), [])
    assert.deepEqual(route(point, start), [])
  }
})

test('manual movement slides along rails and cannot tunnel across water', () => {
  const rail = slide(start, 5, 0)
  assert.ok(rail[0] > .5 && rail[0] < dock.halfWidth)
  const end = slide(rail, 2, 10)
  assert.ok(walkable(end) && end[1] > 28.5 && end[1] < dock.front)
  const bank = slide(start, 0, -50)
  assert.ok(walkable(bank) && bank[1] > 12 && bank[1] < 13)
  assert.ok(slide(bank, .2, -.2)[0] > .15)
})

test('bay and lagoon beaches cross sea level at surveyed points', () => {
  for (const [x, z, direction] of [[0, 12, 1], [-26, 4, 1], [0, -10, -1]]) {
    assert.equal(sandHeight(x, z), -.22)
    assert.ok(sandHeight(x, z-direction*.25) < -.22)
    const land = sandHeight(x, z+direction*.25)
    assert.ok(land > -.22 && land < 0)
  }
})
