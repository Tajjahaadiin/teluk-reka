import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createRig, groundHeight } from '../src/adventure/rig.ts'
import { createMotor } from '../src/adventure/motor.ts'

const still = (over = {}) => ({
  x: 0, y: 0, z: 24, heading: 0, speed: 0, grounded: true, dodging: false, aiming: false, ...over,
})

test('default camera follows behind the player and looks down -Z', () => {
  const rig = createRig()
  rig.camera.aspect = 16 / 9
  rig.update(0, still())
  const p = rig.camera.position
  assert.ok(p.z > 24, 'camera sits behind a player facing -Z')
  assert.ok(p.y > 1, 'camera sits above the feet')
  assert.ok(Math.abs(p.x) < 1e-6, 'centered when not aiming')
  const dir = rig.camera.getWorldDirection(p.clone())
  assert.ok(dir.z < -0.5 && dir.y < 0, 'looks forward and slightly down')
})

test('turn wraps yaw and clamps pitch', () => {
  const rig = createRig()
  rig.turn(1000 * Math.PI, 0)
  assert.ok(rig.yaw >= -Math.PI && rig.yaw <= Math.PI)
  const wrapped = rig.yaw
  rig.turn(2 * Math.PI / 0.0024, 0)
  assert.ok(Math.abs(Math.atan2(Math.sin(rig.yaw - wrapped), Math.cos(rig.yaw - wrapped))) < 1e-9)
  rig.turn(0, 1e6)
  rig.update(0, still())
  const high = rig.camera.position.y
  const dir = rig.camera.getWorldDirection(rig.camera.position.clone())
  assert.ok(high > 1 && dir.y < 0, 'looking down from above the player')
  assert.ok(Number.isFinite(dir.x) && Number.isFinite(dir.y) && Number.isFinite(dir.z))
  rig.turn(0, -1e6)
  rig.update(0, still())
  assert.ok(rig.camera.position.y < high, 'pitch clamps low instead of flipping under the player')
  assert.ok(rig.camera.position.y >= groundHeight(rig.camera.position.x, rig.camera.position.z) + 0.25)
})

test('aiming switches to a closer shoulder camera and swap changes side', () => {
  const rig = createRig()
  rig.camera.aspect = 16 / 9
  rig.update(0, still())
  const follow = rig.camera.position.clone()
  const followFov = rig.camera.fov
  rig.update(0, still({ aiming: true }))
  const aim = rig.camera.position.clone()
  const followDist = follow.distanceTo({ x: 0, y: 1.38, z: 24 })
  const aimDist = aim.distanceTo({ x: 0, y: 1.38, z: 24 })
  assert.ok(aimDist < followDist, 'shoulder aim pulls the camera closer')
  assert.ok(rig.camera.fov > followFov, 'aim widens the field of view')
  assert.ok(Math.abs(aim.x) > 0.4, 'camera offsets to the shoulder side')
  rig.swap()
  rig.update(0, still({ aiming: true }))
  assert.ok(Math.sign(rig.camera.position.x) === -Math.sign(aim.x), 'swap mirrors the shoulder')
})

test('camera avoids terrain when the boom points into the cliff', () => {
  const rig = createRig()
  rig.yaw = Math.PI
  rig.update(0, still({ x: 0, y: 2.4, z: -20 }))
  const p = rig.camera.position
  assert.ok(p.y >= groundHeight(p.x, p.z) + 0.25, 'camera stays above the terrain surface')
})

test('camera boom stops before entering buildings', () => {
  const rig = createRig()
  rig.yaw = Math.PI
  rig.update(0, still({ x: -20, y: 0, z: 1.5 }))
  const p = rig.camera.position
  const inside = Math.abs(p.x + 20) < 1.65 && Math.abs(p.z + 3) < 1.45 && p.y < 3.2
  assert.equal(inside, false, 'camera is pushed out of the workshop volume')
  const dist = Math.hypot(p.x + 20, p.y - 1.56, p.z - 1.5)
  assert.ok(dist < 7.2, 'boom shortens on obstruction')
})

test('follow motion is smooth rather than snapping on small steps', () => {
  const rig = createRig()
  rig.update(0, still())
  rig.update(1 / 60, still({ z: 22 }))
  const mid = rig.camera.position.clone()
  rig.update(10, still({ z: 22 }))
  const settled = rig.camera.position.clone()
  assert.ok(Math.abs(mid.z - settled.z) > 0.1, 'one frame does not teleport the camera')
  assert.ok(settled.z < mid.z, 'camera catches up to the moved player')
})

test('camera mode defaults to orbit and toggles to follow', () => {
  const rig = createRig()
  assert.equal(rig.mode, 'orbit')
  rig.toggleMode()
  assert.equal(rig.mode, 'follow')
  rig.toggleMode()
  assert.equal(rig.mode, 'orbit')
})

test('orbit mode never aligns yaw to player heading', () => {
  const rig = createRig()
  rig.update(0, still({ heading: 0 }))
  const yaw = rig.yaw
  for (let i = 0; i < 60; i++) rig.update(1 / 60, still({ speed: 6, heading: 0.8 }))
  assert.ok(Math.abs(rig.yaw - yaw) < 1e-9, 'orbit yaw is untouched by movement')
})

test('follow mode gently aligns yaw behind the heading while moving', () => {
  const rig = createRig()
  rig.toggleMode()
  rig.update(0, still())
  const before = rig.yaw
  rig.update(1 / 60, still({ speed: 5, heading: 0.6 }))
  const after = rig.yaw
  assert.ok(after > before, 'yaw turns toward the heading')
  assert.ok(after - before < 0.25, 'alignment is gradual, not a snap')
  for (let i = 0; i < 600; i++) rig.update(1 / 60, still({ speed: 5, heading: 0.6 }))
  assert.ok(Math.abs(rig.yaw - 0.6) < 0.02, 'eventually settles behind the player')
})

test('follow mode ignores backward movement to avoid feedback', () => {
  const rig = createRig()
  rig.toggleMode()
  rig.update(0, still())
  for (let i = 0; i < 120; i++) rig.update(1 / 60, still({ speed: 5, heading: Math.PI }))
  assert.ok(Math.abs(rig.yaw) < 1e-9, 'backing toward the camera does not spin the view')
})

test('follow mode allows manual look and resumes alignment afterward', () => {
  const rig = createRig()
  rig.toggleMode()
  rig.update(0, still())
  rig.turn(200, 0)
  const manual = rig.yaw
  assert.notEqual(manual, 0)
  rig.update(1 / 60, still({ speed: 5, heading: 0 }))
  assert.ok(Math.abs(rig.yaw - manual) < 1e-9, 'manual look is not overridden immediately')
  for (let i = 0; i < 300; i++) rig.update(1 / 60, still({ speed: 5, heading: 0 }))
  assert.ok(Math.abs(rig.yaw) < 0.05, 'alignment returns after the look hold expires')
})


const ANGLES = [0, Math.PI / 2, -Math.PI / 2, Math.PI]

function forwardDisplacement(rig, seconds = 1) {
  const motor = createMotor()
  // Flat, open ground on the pier apron away from the spawn rails.
  Object.assign(motor.state, { x: 0, y: 0, z: 20, heading: rig.yaw, speed: 0 })
  rig.update(0, motor.state)
  const startX = motor.state.x
  const startZ = motor.state.z
  const steps = Math.round(seconds * 60)
  for (let i = 0; i < steps; i++) {
    motor.step(1 / 60, {
      right: 0, forward: 1, sprint: false, jump: false, dodge: false, aim: false,
    }, rig.yaw)
    rig.update(1 / 60, motor.state)
  }
  return { dx: motor.state.x - startX, dz: motor.state.z - startZ }
}

test('camera yaw and motor forward agree at 0, +90, -90 and 180 degrees', () => {
  for (const yaw of ANGLES) {
    const rig = createRig()
    rig.yaw = yaw
    rig.update(0, still({ x: 0, y: 0, z: 20 }))
    const look = rig.camera.getWorldDirection(new THREE.Vector3())
    const { dx, dz } = forwardDisplacement(rig)
    const len = Math.hypot(dx, dz)
    assert.ok(len > 1, `motor moves forward at yaw ${yaw}`)
    const dot = (look.x * dx + look.z * dz) / (Math.hypot(look.x, look.z) * len)
    assert.ok(dot > 0.95, `camera and motor face the same way at yaw ${yaw} (dot ${dot})`)
    if (Math.abs(yaw) === Math.PI / 2) {
      assert.equal(Math.sign(dx), Math.sign(yaw), 'positive yaw travels +X, negative -X')
    }
  }
})

test('follow mode diagonal movement does not circle from camera feedback', () => {
  for (const yaw of ANGLES) {
    const rig = createRig()
    rig.toggleMode()
    rig.yaw = yaw
    const motor = createMotor()
    Object.assign(motor.state, { x: 0, y: 0, z: 20, heading: 0, speed: 0 })
    rig.update(0, motor.state)
    const startX = motor.state.x
    const startZ = motor.state.z
    let maxYawDrift = 0
    for (let i = 0; i < 240; i++) {
      motor.step(1 / 60, {
        right: 1, forward: 1, sprint: false, jump: false, dodge: false, aim: false,
      }, rig.yaw)
      rig.update(1 / 60, motor.state)
      const drift = Math.abs(Math.atan2(Math.sin(rig.yaw - yaw), Math.cos(rig.yaw - yaw)))
      maxYawDrift = Math.max(maxYawDrift, drift)
    }
    const travel = Math.hypot(motor.state.x - startX, motor.state.z - startZ)
    assert.ok(maxYawDrift < 0.1, `diagonal input keeps follow yaw steady at ${yaw}`)
    assert.ok(travel > 3, `diagonal input keeps moving instead of circling at ${yaw}`)
  }
})

test('follow mode ignores diagonal heading and still aligns on forward heading', () => {
  const rig = createRig()
  rig.toggleMode()
  rig.update(0, still({ x: 0, y: 0, z: 20 }))
  const yaw = rig.yaw
  // Diagonal travel sits outside the forward cone: do not chase it.
  for (let i = 0; i < 120; i++) {
    rig.update(1 / 60, still({ x: 0, y: 0, z: 20, speed: 5, heading: 0.8 }))
  }
  assert.ok(Math.abs(rig.yaw - yaw) < 1e-9, 'diagonal heading does not pull the camera around')
  // Straight forward movement still aligns gently.
  rig.update(1 / 60, still({ x: 0, y: 0, z: 20, speed: 5, heading: 0.6 }))
  assert.ok(Math.abs(rig.yaw) > 1e-9, 'forward heading aligns')
})

test('orbit mode ignores heading even while moving and turning', () => {
  const rig = createRig()
  rig.update(0, still({ x: 0, y: 0, z: 20 }))
  const yaw = rig.yaw
  for (let i = 0; i < 120; i++) {
    rig.update(1 / 60, still({ x: 0, y: 0, z: 20, speed: 6, heading: 0.9 }))
  }
  assert.ok(Math.abs(rig.yaw - yaw) < 1e-9)
})

test('zoom wheel pixels dolly smoothly within bounds while preserving collision', () => {
  const rig = createRig()
  rig.update(0, still({ x: 0, y: 0, z: 20 }))
  const baseDist = rig.camera.position.distanceTo(new THREE.Vector3(0, 1.56, 20))
  rig.zoom(200)
  rig.update(1 / 60, still({ x: 0, y: 0, z: 20 }))
  const midDist = rig.camera.position.distanceTo(new THREE.Vector3(0, 1.56, 20))
  assert.ok(midDist > baseDist, 'positive wheel zooms out')
  assert.ok(midDist < baseDist + 2, 'zoom eases in rather than teleporting')
  rig.update(10, still({ x: 0, y: 0, z: 20 }))
  const outDist = rig.camera.position.distanceTo(new THREE.Vector3(0, 1.56, 20))
  assert.ok(outDist > midDist)
  rig.zoom(1e6)
  rig.update(10, still({ x: 0, y: 0, z: 20 }))
  const maxDist = rig.camera.position.distanceTo(new THREE.Vector3(0, 1.56, 20))
  assert.ok(maxDist <= 12.01, 'zoom out is bounded')
  rig.zoom(-1e6)
  rig.update(10, still({ x: 0, y: 0, z: 20 }))
  const minDist = rig.camera.position.distanceTo(new THREE.Vector3(0, 1.56, 20))
  assert.ok(minDist >= 3.59, 'zoom in is bounded')
  rig.zoom(NaN)
  rig.update(10, still({ x: 0, y: 0, z: 20 }))
  assert.ok(Number.isFinite(rig.camera.position.x))

  // Collision still applies after zooming out near a building.
  const wallRig = createRig()
  wallRig.yaw = Math.PI
  wallRig.zoom(1e6)
  wallRig.update(0, still({ x: -20, y: 0, z: 1.5 }))
  wallRig.update(10, still({ x: -20, y: 0, z: 1.5 }))
  const p = wallRig.camera.position
  const inside = Math.abs(p.x + 20) < 1.65 && Math.abs(p.z + 3) < 1.45 && p.y < 3.2
  assert.equal(inside, false, 'zoomed boom still stops before the workshop')
  assert.ok(p.y >= groundHeight(p.x, p.z) + 0.25, 'zoomed boom stays above terrain')
})
