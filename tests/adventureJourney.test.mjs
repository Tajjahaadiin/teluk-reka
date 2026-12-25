import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createMotor } from '../src/adventure/motor.ts'
import { createCampaign } from '../src/adventure/campaign.ts'
import { route, start, walkable } from '../src/sceneNavigation.ts'
import { blockedByTrunk } from '../src/island.ts'
import { resolvePlayerNpcCollisions } from '../src/worldNpcCollision.ts'

const DT = 1 / 60

// NPCs as placed by src/worldExpansion.ts, with the same collider radii.
const NPC_PLACEMENTS = [
  ['kapten', -2, 21, false],
  ['ilmuwan', -23, -4, false],
  ['droid', 3, -15, true],
  ['teknisi', 25, 4, false],
]

function makeNpcs() {
  return NPC_PLACEMENTS.map(([id, x, z, isDrone]) => ({
    id,
    mesh: { position: new THREE.Vector3(x, 0, z), rotation: { y: 0 } },
    radius: 0.42,
    isDrone,
    baseY: 0,
  }))
}

// A person-shaped approach point: on walkable ground, clear of trunks and NPC
// bodies, and within the campaign's 2.6 m reach of the target.
function npcSafe([tx, tz]) {
  const options = []
  for (let i = 0; i < 32; i++) {
    const angle = (i * Math.PI) / 16
    // Stay inside the campaign's reach with margin for NPC cylinder push-out.
    for (const radius of [2.15, 2.25, 2.35, 2.4]) {
      const x = tx + radius * Math.cos(angle)
      const z = tz + radius * Math.sin(angle)
      if (!walkable([x, z]) || blockedByTrunk(x, z)) continue
      if (NPC_PLACEMENTS.some(([, nx, nz]) => Math.hypot(x - nx, z - nz) < 0.84)) continue
      options.push([x, z])
    }
  }
  return options
}

test('a motor-and-campaign playthrough clears all 12 stages on foot within 12 minutes', () => {
  const motor = createMotor()
  const campaign = createCampaign()
  const npcs = makeNpcs()

  assert.equal(motor.state.x, start[0])
  assert.equal(motor.state.z, start[1])
  assert.equal(campaign.state.stage, 0)

  let frames = 0
  function tick(input, yaw) {
    assert.ok(++frames * DT <= 720, 'exceeded twelve simulated minutes')
    motor.step(DT, input, yaw)
    // Mirror src/adventure/main.ts: the campaign sees the resolved position and
    // the world pushes the player out of solid NPC cylinders.
    campaign.step(DT, motor.state.x, motor.state.z, motor.state.dodging)
    const { position } = resolvePlayerNpcCollisions([motor.state.x, motor.state.z], npcs, DT)
    motor.state.x = position[0]
    motor.state.z = position[1]
  }

  function walkTo(tx, tz) {
    const path = route([motor.state.x, motor.state.z], [tx, tz])
    assert.ok(path.length, `no route from ${motor.state.x.toFixed(2)},${motor.state.z.toFixed(2)} to ${tx.toFixed(2)},${tz.toFixed(2)}`)
    let guard = 0
    while (path.length && guard++ < 8000) {
      const [wx, wz] = path[0]
      const distance = Math.hypot(wx - motor.state.x, wz - motor.state.z)
      if (distance < 0.15) {
        path.shift()
        continue
      }
      // Aim mode turns the character toward the camera yaw and walks forward,
      // matching holding aim with the camera pointed at the waypoint.
      const yaw = Math.atan2(wx - motor.state.x, -(wz - motor.state.z))
      tick({ right: 0, forward: 1, sprint: distance > 6, jump: false, dodge: false, aim: true }, yaw)
      assert.ok(guard < 8000, `stuck walking to ${tx.toFixed(2)},${tz.toFixed(2)}`)
      assert.ok(Number.isFinite(motor.state.x) && Number.isFinite(motor.state.z))
    }
  }

  // Head for an NPC-safe point of the current stage target. If the first leg
  // leaves us out of reach, try the other safe points from the start position.
  function approachTarget() {
    const [tx, tz] = campaign.state.target
    const options = npcSafe([tx, tz]).sort(
      (a, b) =>
        Math.hypot(a[0] - motor.state.x, a[1] - motor.state.z) -
        Math.hypot(b[0] - motor.state.x, b[1] - motor.state.z),
    )
    const origin = [motor.state.x, motor.state.z]
    for (const [x, z] of options.slice(0, 12)) {
      walkTo(x, z)
      if (Math.hypot(motor.state.x - tx, motor.state.z - tz) <= 2.55) return
      const back = route([motor.state.x, motor.state.z], origin)
      if (back.length) walkTo(origin[0], origin[1])
      if (Math.hypot(motor.state.x - origin[0], motor.state.z - origin[1]) > 0.2) {
        assert.fail(`could not return to approach origin ${origin} while trying stage ${campaign.state.stage}`)
      }
    }
    assert.fail(`could not reach stage ${campaign.state.stage} target ${tx},${tz}`)
  }

  function finishStage() {
    const stage = campaign.state.stage
    approachTarget()
    const idle = {right:0,forward:0,sprint:false,jump:false,dodge:false,aim:false}
    // Follow the live prompt rather than parsing translated objective copy.
    for (let i = 0; i < 1800 && campaign.state.stage === stage; i++) {
      const s = campaign.state
      if (s.distance > 2.55) { approachTarget(); continue }
      if (s.danger === 'wave' && s.phase >= .84 && s.cooldown === 0) campaign.act('fire')
      else if (s.danger === 'open' || s.danger === 'safe') {
        if (s.prompt.startsWith('[E]') && i % 12 === 0) campaign.act('interact')
        else if (s.danger === 'open' && s.cooldown === 0) campaign.act('fire')
      }
      tick(idle, motor.state.heading)
    }
  }

  for (let stage = 0; stage < 12; stage++) {
    assert.equal(campaign.state.stage, stage, `expected stage ${stage}`)
    finishStage()
    assert.equal(campaign.state.stage, stage + 1, `stage ${stage} did not advance`)
  }

  assert.equal(campaign.state.finished, true)
  assert.equal(campaign.state.stage, 12)
  assert.equal(campaign.state.rescues, 12)
  assert.ok(walkable([motor.state.x, motor.state.z]))
})
