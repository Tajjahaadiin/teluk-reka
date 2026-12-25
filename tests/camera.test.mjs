import test from 'node:test'
import assert from 'node:assert/strict'
import { CameraRig } from '../src/camera.ts'

test('follow and shoulder steer in place and reverse along the same heading', () => {
  const rig = new CameraRig()
  assert.equal(rig.mode, 'follow')
  rig.update([0, 0], 0, false)
  const follow = rig.camera.position.clone()
  assert.ok(follow.z > 0)
  rig.select('shoulder', 0)
  rig.update([0, 0], 0, false)
  assert.ok(rig.camera.position.z < follow.z && rig.camera.position.x > 0)
  for (const mode of ['follow', 'shoulder']) {
    rig.select(mode, 0)
    assert.equal(Math.hypot(...rig.drive(1, 0, .1)), 0)
    const [x, z] = rig.drive(0, 1, .1)
    assert.ok(x > 0 && z < 0)
    assert.deepEqual(rig.drive(0, -1, .1), [-x, -z])
  }
})

test('orbit wraps yaw, clamps pitch and moves relative to the camera', () => {
  const rig = new CameraRig()
  rig.select('orbit', 0)
  rig.turn(8.5 * Math.PI, 100)
  assert.ok(Math.abs(rig.yaw - Math.PI / 2) < 1e-10)
  assert.ok(rig.pitch < Math.PI / 2)
  rig.turn(0, -200)
  assert.ok(rig.pitch > 0)
  const [x, z] = rig.drive(0, 1, 1)
  assert.ok(x > 0 && Math.abs(z) < 1e-10)
  rig.update([0, 0], 0, false)
  assert.ok(rig.camera.position.x < 0)
})

test('fixed holds its view in the dead zone, then pans without translating', () => {
  const rig = new CameraRig()
  rig.select('fixed', 0)
  rig.update([0, 0], 0, false)
  const pos = rig.camera.position.clone(), rotation = rig.camera.quaternion.clone()
  rig.update([1, 1], .1, false)
  assert.ok(rotation.equals(rig.camera.quaternion))
  rig.update([25, 4], .1, false)
  assert.ok(!rotation.equals(rig.camera.quaternion))
  assert.ok(pos.equals(rig.camera.position))
  assert.ok(rig.drive(0, 1, 1)[0] > 0)
})
