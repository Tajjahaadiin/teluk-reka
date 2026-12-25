import test from 'node:test'
import assert from 'node:assert/strict'
import { createMotor } from '../src/adventure/motor.ts'
import { heightAt, start, walkable } from '../src/sceneNavigation.ts'
import { bridges, dock } from '../src/terrain.ts'
import { blockedByTrunk, trunkColliders } from '../src/island.ts'
import { signals } from '../src/expedition.ts'

const idle = { right: 0, forward: 0, sprint: false, jump: false, dodge: false, aim: false }
const controls = (patch = {}) => ({ ...idle, ...patch })

function run(motor, seconds, input = idle, yaw = 0, dt = 1 / 60) {
  const steps = Math.ceil(seconds / dt)
  for (let i = 0; i < steps; i++) motor.step(dt, input, yaw)
}

test('starts grounded at the safe dock spawn with the contract shape', () => {
  const motor = createMotor()
  assert.deepEqual(Object.keys(motor.state).sort(), [
    'aiming', 'dodging', 'grounded', 'heading', 'speed', 'x', 'y', 'z',
  ])
  assert.equal(motor.state.x, start[0])
  assert.equal(motor.state.z, start[1])
  assert.equal(motor.state.y, heightAt(...start))
  assert.equal(motor.state.heading, 0)
  assert.equal(motor.state.speed, 0)
  assert.equal(motor.state.grounded, true)
  assert.equal(motor.state.dodging, false)
  assert.equal(motor.state.aiming, false)
})

test('camera-relative eight-way movement is smooth and sprint is faster', () => {
  const walk = createMotor()
  run(walk, 1, controls({ forward: 1 }))
  assert.ok(walk.state.z < start[1] - 2)
  assert.ok(Math.abs(walk.state.x) < 1e-6)
  assert.ok(Math.abs(walk.state.heading) < 1e-6)
  assert.ok(walk.state.speed > 3 && walk.state.speed < 5)

  const sprint = createMotor()
  run(sprint, 0.6, controls({ forward: 1, sprint: true }))
  assert.ok(sprint.state.speed > walk.state.speed)

  const right = createMotor()
  run(right, 0.4, controls({ right: 1 }), 0, 1 / 60)
  assert.ok(right.state.x > start[0] + 0.4)
  assert.ok(Math.abs(right.state.heading - Math.PI / 2) < 0.1)

  const rotated = createMotor()
  run(rotated, 0.4, controls({ forward: 1 }), Math.PI / 2)
  assert.ok(rotated.state.x > start[0] + 0.5)
  assert.ok(Math.abs(rotated.state.z - start[1]) < 0.2)
})

test('aiming turns toward camera yaw, slows movement, disables sprint, and dodge cancels it', () => {
  const motor = createMotor()
  const yaw = 0.7
  run(motor, 0.5, controls({ forward: 1, sprint: true, aim: true }), yaw)
  assert.equal(motor.state.aiming, true)
  assert.ok(Math.abs(motor.state.heading - yaw) < 0.05)
  assert.ok(motor.state.speed <= 2.4)

  motor.step(1 / 60, controls({ aim: true, dodge: true }), yaw)
  assert.equal(motor.state.dodging, true)
  assert.equal(motor.state.aiming, false)
  run(motor, 0.5, controls({ aim: true }), yaw)
  assert.equal(motor.state.aiming, false, 'held aim stays canceled until released')
  run(motor, 0.1, controls(), yaw)
  motor.step(1 / 60, controls({ aim: true }), yaw)
  assert.equal(motor.state.aiming, true)
})

test('jump is edge-triggered with a short buffer and coyote window', () => {
  const motor = createMotor()
  const held = controls({ jump: true })
  run(motor, 0.1, held)
  const firstY = motor.state.y
  assert.equal(motor.state.grounded, false)
  assert.ok(firstY > heightAt(...start))
  run(motor, 0.2, held)
  assert.ok(motor.state.y > firstY, 'holding jump must not retrigger')
  run(motor, 1.2, held)
  assert.equal(motor.state.grounded, true)
  assert.ok(Math.abs(motor.state.y - heightAt(motor.state.x, motor.state.z)) < 1e-9)

  const buffered = createMotor()
  run(buffered, 0.05, controls({ jump: true }))
  assert.equal(buffered.state.grounded, false)
  run(buffered, 0.05, idle)
  // A press during the short buffer before landing still fires on touchdown.
  const second = createMotor()
  run(second, 0.05, controls({ jump: true }))
  run(second, 0.45, idle)
  second.step(1 / 60, controls({ jump: true }), 0)
  run(second, 0.1, controls({ jump: true }))
  assert.equal(second.state.grounded, false)
})

test('dodge bursts in the movement direction and retreats when idle, with 0.9s cooldown', () => {
  const motor = createMotor()
  const before = { ...motor.state }
  motor.step(1 / 60, controls({ dodge: true }), 0)
  assert.equal(motor.state.dodging, true)
  run(motor, 0.15, idle)
  assert.ok(motor.state.z > before.z + 0.5, 'idle dodge should back away from facing')
  assert.ok(motor.state.speed > 5)
  run(motor, 0.35, idle)
  assert.equal(motor.state.dodging, false)

  // Attempt a second dodge before the cooldown expires; it must stay buffered/ignored.
  motor.step(1 / 60, controls({ dodge: true }), 0)
  run(motor, 0.05, idle)
  assert.equal(motor.state.dodging, false)

  run(motor, 0.5, idle)
  motor.step(1 / 60, controls({ dodge: true }), 0)
  assert.equal(motor.state.dodging, true, 'dodge available again after 0.9s')
})

test('substeps and slide checks prevent tunnelling into shore, rails, obstacles, and deck edges', () => {
  const motor = createMotor()
  // Large dt straight toward the dock side must stop at the rail.
  motor.step(0.5, controls({ right: 1 }), 0)
  assert.ok(walkable([motor.state.x, motor.state.z]))
  assert.ok(motor.state.x < dock.halfWidth)
  assert.ok(Math.abs(motor.state.y - heightAt(motor.state.x, motor.state.z)) < 1e-9)

  // Walk hard toward the water past the dock start.
  const water = createMotor()
  run(water, 0.7, controls({ forward: 1 }), 0, 1 / 30)
  for (let i = 0; i < 240; i++) {
    water.step(1 / 30, controls({ forward: 1 }), 0)
    assert.ok(walkable([water.state.x, water.state.z]), `blocked at ${water.state.x},${water.state.z}`)
  }

  // Jump toward a bridge rail at coarse timestep cannot cross it.
  const b = bridges[0]
  const angle = Math.atan2(b.end[0] - b.start[0], -(b.end[1] - b.start[1]))
  const bridge = createMotor()
  bridge.step(1 / 30, controls({ forward: 1 }), angle)
  for (let i = 0; i < 120; i++) {
    bridge.step(1 / 20, controls({ forward: 1, right: 1, jump: i % 10 === 0 }), angle)
    assert.ok(walkable([bridge.state.x, bridge.state.z]))
  }
})

test('stairs and bridges follow continuous height without cosmetic sinking', () => {
  const stairs = createMotor()
  stairs.step(1 / 60, controls({}), 0)
  Object.assign(stairs.state, { x: 0, z: -12, y: heightAt(0, -12) })
  for (let i = 0; i < 300; i++) {
    stairs.step(1 / 60, controls({ forward: 1 }), 0)
    assert.ok(walkable([stairs.state.x, stairs.state.z]))
    assert.ok(Math.abs(stairs.state.y - heightAt(stairs.state.x, stairs.state.z)) < 1e-6)
  }
  assert.ok(stairs.state.z < -14, 'climbed toward stairs')
})

test('non-finite and degenerate input is safe', () => {
  const motor = createMotor()
  motor.step(NaN, controls({ forward: 1 }), 0)
  motor.step(-1, controls({ forward: 1 }), 0)
  motor.step(1 / 60, controls({ forward: Infinity, right: NaN }), NaN)
  assert.ok(walkable([motor.state.x, motor.state.z]))
  assert.ok(Number.isFinite(motor.state.y))
  assert.ok(Number.isFinite(motor.state.heading))
  motor.step(0.25, controls({ forward: 1 }), 0)
  assert.ok(walkable([motor.state.x, motor.state.z]))
})

test('forward from rest at a large camera angle turns before moving', () => {
  const motor = createMotor()
  motor.step(1 / 60, controls({ forward: 1 }), Math.PI)
  assert.ok(Math.abs(motor.state.z - start[1]) < 1e-6, 'must not lunge toward camera yaw before turning')
  assert.ok(Math.abs(motor.state.x - start[0]) < 1e-6)
  assert.ok(motor.state.heading > 0 && motor.state.heading < Math.PI, 'turn is smooth, not instant')

  run(motor, 0.12, controls({ forward: 1 }), Math.PI)
  assert.ok(motor.state.z < start[1] + 0.02, 'still turning before moving from rest at a large angle')
  assert.ok(motor.state.heading > 1.5)

  run(motor, 0.5, controls({ forward: 1 }), Math.PI)
  assert.ok(motor.state.z > start[1] + 0.5)
  assert.ok(Math.abs(motor.state.heading - Math.PI) < 0.1)
  assert.ok(Math.abs(motor.state.x - start[0]) < 0.15, 'no sideways glide during the turn')
})

test('reversal pivots promptly without gliding backward through the turn', () => {
  const motor = createMotor()
  run(motor, 0.8, controls({ forward: 1 }), 0)
  const zBefore = motor.state.z

  run(motor, 0.12, controls({ forward: -1 }), 0)
  const turned = Math.atan2(Math.sin(motor.state.heading - Math.PI), Math.cos(motor.state.heading - Math.PI))
  assert.ok(Math.abs(turned) < 0.4, 'reversal should pivot promptly')
  assert.ok(motor.state.z > zBefore - 0.12, 'must not keep gliding backward while pivoting')

  run(motor, 0.6, controls({ forward: -1 }), 0)
  assert.ok(motor.state.z > zBefore + 0.5)
})

test('holding forward tracks continuous camera turns without sideways glide', () => {
  const motor = createMotor()
  run(motor, 0.5, controls({ forward: 1 }), 0)
  for (let i = 0; i < 60; i++) {
    const yaw = (Math.PI / 2) * (i + 1) / 60
    motor.step(1 / 60, controls({ forward: 1 }), yaw)
    const facingX = Math.sin(motor.state.heading)
    const facingZ = -Math.cos(motor.state.heading)
    assert.ok(motor.state.heading <= yaw + 0.25, 'heading keeps tracking camera yaw')
    assert.ok(facingX >= -0.05 && facingZ < 0.05, 'still moving forward while turning')
  }
  assert.ok(Math.abs(motor.state.heading - Math.PI / 2) < 0.15)
  assert.ok(motor.state.x > start[0] + 1.5)
})

test('aiming preserves camera-relative strafing while facing camera yaw', () => {
  const motor = createMotor()
  const yaw = 0.5
  run(motor, 0.5, controls({ right: 1, aim: true }), yaw)
  assert.equal(motor.state.aiming, true)
  assert.ok(Math.abs(motor.state.heading - yaw) < 0.05)
  assert.ok(motor.state.speed > 1 && motor.state.speed <= 2.4)
  const expectedX = Math.cos(yaw)
  const expectedZ = Math.sin(yaw)
  assert.ok((motor.state.x - start[0]) * expectedX + (motor.state.z - start[1]) * expectedZ > 0.4)
})

test('palm trunks block the motor before it can enter the collider', () => {
  const palm = trunkColliders.find(t => Math.abs(t.x + 14.8) < 0.01 && Math.abs(t.z + 1) < 0.01)
  assert.ok(palm, 'free-standing palm [-14.8,-1] expected in trunkColliders')
  assert.equal(palm.radius, 0.62)
  assert.equal(walkable([palm.x, palm.z]), true, 'trunk base sits on walkable sand')
  assert.equal(blockedByTrunk(palm.x, palm.z), true)

  for (const [dx, dz, yaw] of [[1, 0, -Math.PI / 2], [-1, 0, Math.PI / 2]]) {
    const motor = createMotor()
    const sx = palm.x + dx, sz = palm.z + dz
    Object.assign(motor.state, { x: sx, z: sz, y: heightAt(sx, sz), heading: 0 })
    run(motor, 1.5, controls({ forward: 1 }), yaw)
    const distance = Math.hypot(motor.state.x - palm.x, motor.state.z - palm.z)
    assert.ok(distance >= palm.radius - 1e-6, `motor entered trunk collider from ${[dx, dz]}: ${distance}`)
    assert.ok(distance < palm.radius + 0.2, 'motor should stop at the trunk, not bounce away')
    assert.equal(blockedByTrunk(motor.state.x, motor.state.z), false)
    assert.ok(walkable([motor.state.x, motor.state.z]))
  }
})

test('dodging or jumping into a palm trunk cannot pass through it', () => {
  const palm = trunkColliders.find(t => Math.abs(t.x + 14.8) < 0.01 && Math.abs(t.z + 1) < 0.01)
  const motor = createMotor()
  const sx = palm.x + 1, sz = palm.z
  Object.assign(motor.state, { x: sx, z: sz, y: heightAt(sx, sz), heading: -Math.PI / 2 })
  motor.step(1 / 60, controls({ dodge: true }), -Math.PI / 2)
  run(motor, 0.5, idle, -Math.PI / 2)
  assert.ok(Math.hypot(motor.state.x - palm.x, motor.state.z - palm.z) >= palm.radius - 1e-6, 'dodge stopped at trunk')
  assert.equal(blockedByTrunk(motor.state.x, motor.state.z), false)

  const jumper = createMotor()
  Object.assign(jumper.state, { x: sx, z: sz, y: heightAt(sx, sz), heading: -Math.PI / 2 })
  for (let i = 0; i < 90; i++) {
    jumper.step(1 / 60, controls({ forward: 1, sprint: true, jump: i % 30 === 0 }), -Math.PI / 2)
    assert.ok(Math.hypot(jumper.state.x - palm.x, jumper.state.z - palm.z) >= palm.radius - 1e-6, 'jump path cannot enter trunk')
    assert.equal(blockedByTrunk(jumper.state.x, jumper.state.z), false)
  }
})

test('all targets remain reachable when palm trunks are blocked', () => {
  const targets = {
    A: [-20, 0], B: [-4, -19.5], C: [21, 1],
    south: signals[0].target, west: signals[1].target, north: signals[2].target, east: signals[3].target,
    scientist: [-23, -3], lagoonUtara: [-26, -3], lagoonSelatan: [-26, 5], home: [0, 21],
  }
  for (const [name, [x, z]] of Object.entries(targets)) {
    assert.ok(walkable([x, z]), `${name} must still be walkable`)
    assert.equal(blockedByTrunk(x, z), false, `${name} must not be inside a trunk collider`)
  }

  // Flood-fill the walkable-minus-trunk field from spawn and check every target is reached.
  const step = 0.2
  const minX = -36, maxX = 36, minZ = -30, maxZ = 30
  const cols = Math.round((maxX - minX) / step) + 1
  const rows = Math.round((maxZ - minZ) / step) + 1
  const open = (x, z) => walkable([x, z]) && !blockedByTrunk(x, z)
  const seen = new Uint8Array(cols * rows)
  const queued = [[Math.round((start[0] - minX) / step), Math.round((start[1] - minZ) / step)]]
  seen[queued[0][0] * rows + queued[0][1]] = 1
  for (let head = 0; head < queued.length; head++) {
    const [i, j] = queued[head]
    for (const [di, dj] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) {
      const ni = i + di, nj = j + dj
      if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue
      const index = ni * rows + nj
      if (seen[index]) continue
      seen[index] = 1
      if (open(minX + ni * step, minZ + nj * step)) queued.push([ni, nj])
      else seen[index] = 0
    }
  }
  for (const [name, [x, z]] of Object.entries(targets)) {
    const ci = Math.round((x - minX) / step), cj = Math.round((z - minZ) / step)
    let reachable = false
    for (let di = -8; di <= 8 && !reachable; di++) {
      for (let dj = -8; dj <= 8 && !reachable; dj++) {
        const ni = ci + di, nj = cj + dj
        if (ni < 0 || nj < 0 || ni >= cols || nj >= rows || !seen[ni * rows + nj]) continue
        reachable = Math.hypot(minX + ni * step - x, minZ + nj * step - z) <= 1.5
      }
    }
    assert.ok(reachable, `${name} became unreachable from spawn with trunk collision`)
  }
})
