import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { ROLL_KEYS } from '../src/adventure/duelPoses.ts'
import { arenaHeight, arenaWalkable, clampToArena } from '../src/survival/arena.ts'
import { createArenaMotor, SPRINT_SPEED, WALK_SPEED } from '../src/survival/arenaMotor.ts'
import { createArenaRig } from '../src/survival/arenaRig.ts'
import { bindCombatInput } from '../src/survival/combatInput.ts'
import { createCombatEngine } from '../src/survival/engine.ts'
import { CHARGE_FULL, CHARGE_LIMIT, createHeroActions, DRINK_HEAL_AT, MOVES } from '../src/survival/heroActions.ts'
import { createScenes } from '../src/survival/scenes.ts'
import { followSight, sightUniforms } from '../src/survival/stage/sight.ts'

const FRAME = 1 / 60
const still = { right: 0, forward: 0, sprint: false, jump: false, dodge: false, aim: false }
const ahead = { ...still, forward: 1 }

function walk(motor, seconds, input, { dt = FRAME, yaw = 0, body = null, lock = null, watch } = {}) {
  for (let t = 0; t < seconds - 1e-6; t += dt) {
    motor.step(dt, input, yaw, lock, 1, body)
    watch?.(motor.state)
  }
  return motor.state
}

// --- Running --------------------------------------------------------------------

test('a run starts and ends gently, without stepping back', () => {
  const motor = createArenaMotor(0, 0)
  const first = walk(motor, FRAME, ahead).speed
  assert.ok(first > 0 && first < WALK_SPEED * 0.3)
  assert.ok(walk(motor, 0.4, ahead).speed > WALK_SPEED * 0.95)
  let before = motor.state.speed
  walk(motor, 0.5, still, {
    watch(state) {
      assert.ok(state.speed <= before + 1e-9)
      assert.ok(state.runZ <= 1e-9, 'it must not slide back')
      before = state.speed
    },
  })
  assert.equal(motor.state.speed, 0)
})

test('the same run covers the same ground at 30, 60 and 144 pictures a second', () => {
  const reach = dt => {
    const motor = createArenaMotor(0, 14)
    walk(motor, 1.2, { ...ahead, sprint: true }, { dt })
    return 14 - motor.state.z
  }
  const distances = [1 / 30, FRAME, 1 / 144].map(reach)
  assert.ok(Math.max(...distances) - Math.min(...distances) < 0.12, distances.join(' '))
  assert.ok(distances[1] > SPRINT_SPEED)
})

test('turning round never swings past the new direction', () => {
  const motor = createArenaMotor(0, 0)
  walk(motor, 0.3, ahead)
  let last = 0
  walk(motor, 0.6, { ...still, right: 1 }, {
    watch(state) {
      assert.ok(state.heading >= last - 1e-6 && state.heading <= Math.PI / 2 + 1e-3)
      last = state.heading
    },
  })
  assert.ok(Math.abs(last - Math.PI / 2) < 0.02)
})

test('the hero slides along the whole uneven shore, never off it and never stuck', () => {
  for (let degrees = 0; degrees < 360; degrees += 10) {
    for (const slant of [-70, -45, 45, 70]) {
      const outward = THREE.MathUtils.degToRad(degrees)
      const motor = createArenaMotor(...clampToArena(Math.sin(outward) * 40, Math.cos(outward) * 40))
      const { x, z } = motor.state
      walk(motor, 0.5, { ...ahead, sprint: true }, {
        yaw: Math.PI - outward - THREE.MathUtils.degToRad(slant),
        watch: state => assert.ok(arenaWalkable(state.x, state.z)),
      })
      const moved = Math.hypot(motor.state.x - x, motor.state.z - z)
      assert.ok(moved > 1.2, `stuck at ${degrees} degrees, slant ${slant}: ${moved.toFixed(2)} m`)
    }
  }
})

test('running straight into the sea stops the legs too', () => {
  const motor = createArenaMotor(...clampToArena(0, 40))
  walk(motor, 1, { ...ahead, sprint: true }, { yaw: Math.PI })
  assert.ok(motor.state.speed < 1.6, `${motor.state.speed}`)
})

test('a boss cannot be walked through, and a lunge stops at it', () => {
  const body = { x: 0, z: 0, radius: 2 }
  const motor = createArenaMotor(0, 8)
  walk(motor, 3, { ...ahead, sprint: true }, { body })
  assert.ok(Math.hypot(motor.state.x, motor.state.z) > 1.9)
  motor.reset(0, 3)
  motor.push(0, -1, 4, 0.3)
  walk(motor, 0.5, still, { body })
  assert.ok(motor.state.z > 1.8, `${motor.state.z}`)
})

test('a roll goes where the stick points, a backstep away from the enemy', () => {
  const motor = createArenaMotor(0, 0)
  walk(motor, 0.7, { ...still, right: 1, dodge: true })
  assert.ok(motor.state.x > 3.6 && motor.state.x < 5.6, `${motor.state.x}`)
  motor.reset(0, 0)
  walk(motor, 0.7, { ...still, dodge: true })
  assert.ok(motor.state.z > 1.8 && motor.state.z < 2.9, `${motor.state.z}`)
})

test('a roll turns once head over heels, always onwards and always on the ground', () => {
  const [first] = ROLL_KEYS
  const last = ROLL_KEYS.at(-1)
  assert.deepEqual([first[0], last[0]], [0, 1])
  assert.equal(last[1].rootRotX, Math.PI * 2)
  for (let i = 1; i < ROLL_KEYS.length; i++) {
    const [at, pose] = ROLL_KEYS[i]
    const [before, earlier] = ROLL_KEYS[i - 1]
    assert.ok(at > before)
    // The boots stand while the weight swings forward and settles, hence the small slack.
    assert.ok(pose.rootRotX > (earlier.rootRotX ?? 0) - 0.1, `turns back at ${at}`)
    if (at < 1) assert.equal(pose.touch, 1)
  }
})

test('the roll of the body and the roll over the ground take equally long', () => {
  const motor = createArenaMotor(0, 0)
  let rolling = 0
  walk(motor, 1, { ...ahead, dodge: true }, { watch: state => { rolling += state.dodging ? FRAME : 0 } })
  const { hero, run } = fighter()
  hero.press('dodge', 'roll')
  run(rolling - 0.05)
  assert.equal(hero.state.phase, 'dodge')
  run(0.25)
  assert.equal(hero.state.phase, 'free')
})

// --- Fighting -------------------------------------------------------------------

function fighter({ weapon = 'pulse_spear', critical = false, stamina = true } = {}) {
  const log = []
  let combo = 0
  let now = 0
  const context = { moving: false, sprinting: false, speed: 0, grounded: true, landed: false, attackHeld: false, heavyHeld: false }
  const hero = createHeroActions({
    weapon: () => weapon,
    comboStep: () => combo,
    commit: () => stamina,
    strike(kind, step, charge) {
      log.push({ what: 'strike', kind, step, charge, at: now })
      combo = kind === 'light' ? (step + 1) % 3 : 0
    },
    canSpin: () => true,
    spin: () => log.push({ what: 'spin', at: now }),
    canDrink: () => true,
    drink: () => log.push({ what: 'drink', at: now }),
    dodge: () => true,
    aim: () => [0, -1],
    criticalReady: () => critical,
    push: (x, z, metres) => log.push({ what: 'push', z, metres, at: now }),
    animate: name => log.push({ what: 'animate', name, at: now }),
  })
  const run = seconds => {
    const until = now + seconds
    while (now < until - 1e-6) {
      now += FRAME
      hero.update(FRAME, context)
    }
  }
  const strikes = () => log.filter(entry => entry.what === 'strike')
  return { hero, log, context, run, strikes }
}

test('three presses make three different blows, each landing with its pose', () => {
  const { hero, run, strikes } = fighter()
  for (const { hit, cancel } of MOVES.pulse_spear.light) {
    const before = strikes().length
    hero.press('light')
    run(hit - FRAME)
    assert.equal(strikes().length, before, 'the blow must wait for the swing')
    run(FRAME * 3)
    assert.equal(strikes().length, before + 1)
    run(cancel - hit)
  }
  assert.deepEqual(strikes().map(entry => entry.step), [0, 1, 2])
})

test('a press a little early still counts, one far too early does not', () => {
  const { hero, run, strikes } = fighter()
  const [first] = MOVES.pulse_spear.light
  hero.press('light')
  run(first.cancel - 0.2)
  hero.press('light')
  run(0.6)
  assert.equal(strikes().length, 2)
  run(1)
  hero.press('heavy')
  run(0.02)
  assert.equal(hero.state.phase, 'charge')
  hero.press('drink')
  run(0.6)
  run(2)
  assert.equal(hero.state.phase, 'free')
})

test('a heavy blow grows while it is held and goes off by itself in the end', () => {
  const { hero, run, context, strikes } = fighter()
  context.heavyHeld = true
  hero.press('heavy')
  run(CHARGE_FULL * 0.6)
  assert.ok(hero.state.charge > 0.3 && hero.state.charge < 0.7)
  context.heavyHeld = false
  run(0.4)
  const half = strikes()[0].charge
  run(1)
  context.heavyHeld = true
  hero.press('heavy')
  run(CHARGE_LIMIT + 0.4)
  assert.equal(strikes()[1].charge, 1)
  assert.ok(half < 1)
})

test('a dodge breaks off a swing after the blow, not before it', () => {
  const { hero, run, strikes } = fighter()
  const [first] = MOVES.pulse_spear.light
  hero.press('light')
  run(first.hit * 0.5)
  hero.press('dodge')
  run(first.hit * 0.3)
  assert.equal(hero.state.phase, 'attack')
  run(0.2)
  assert.equal(strikes().length, 1)
  assert.equal(hero.state.phase, 'dodge')
})

test('small hits flinch, big ones knock over, and a committed heavy blow stands firm', () => {
  const { hero, run } = fighter()
  assert.equal(hero.hurt(0.1, 0, -1), 'flinch')
  run(1)
  assert.equal(hero.state.phase, 'free')
  assert.equal(hero.hurt(0.3, 0, -1), 'down')
  assert.equal(hero.hurt(0.3, 0, -1), 'steady', 'nobody is hit while lying down')
  run(1.5)
  hero.press('heavy')
  run(0.3)
  assert.equal(hero.state.phase, 'attack')
  assert.equal(hero.hurt(0.1, 0, -1), 'steady')
  assert.equal(hero.hurt(0.4, 0, -1), 'down')
})

test('the flask only heals once it is at the lips', () => {
  const { hero, run, log } = fighter()
  hero.press('drink')
  run(DRINK_HEAL_AT * 0.6)
  hero.hurt(0.1, 0, -1)
  run(1.5)
  assert.equal(log.filter(entry => entry.what === 'drink').length, 0)
  hero.press('drink')
  run(1.2)
  assert.equal(log.filter(entry => entry.what === 'drink').length, 1)
})

test('a staggered boss within reach is answered with a critical blow', () => {
  const { hero, run, strikes } = fighter({ critical: true })
  hero.press('light')
  run(0.6)
  assert.equal(strikes()[0].kind, 'critical')
})

test('the engine rewards a long hold, and asks for stamina up front', () => {
  const damage = (kind, charge) => {
    const engine = createCombatEngine()
    const { boss } = engine.state
    boss.x = 0
    boss.z = -2
    boss.state = 'chase'
    const before = boss.hp
    engine.performAttack(0, 0, 0, 0, -1, { kind, charge, committed: true })
    return before - boss.hp
  }
  assert.ok(damage('heavy', 0) > damage('light', 0))
  assert.ok(damage('heavy', 1) > damage('heavy', 0) * 1.3)

  const engine = createCombatEngine()
  const full = engine.state.stamina
  assert.equal(engine.commitAttack('heavy'), 'ok')
  assert.ok(engine.state.stamina < full)
  engine.state.stamina = 1
  assert.equal(engine.commitAttack('heavy'), 'tired')
  engine.equipWeapon('pulse_blaster')
  engine.state.stamina = full
  engine.state.blasterAmmo = 0
  assert.equal(engine.commitAttack('light'), 'empty')
})

// --- Camera ---------------------------------------------------------------------

test('a locked camera turns round smoothly when the boss blinks behind the hero', () => {
  const rig = createArenaRig()
  rig.lockOn = true
  const hero = { x: 0, y: 0, z: 0, heading: 0, speed: 0, grounded: true, dodging: false, aiming: false }
  const boss = { x: 0, y: 1.4, z: -6 }
  const view = new THREE.Vector3()
  const before = new THREE.Vector3()
  const run = seconds => {
    let fastest = 0
    for (let t = 0; t < seconds; t += FRAME) {
      rig.update(FRAME, hero, boss)
      rig.camera.getWorldDirection(view)
      if (t > 0) fastest = Math.max(fastest, view.angleTo(before))
      before.copy(view)
    }
    return THREE.MathUtils.radToDeg(fastest)
  }
  run(1)
  boss.x = 1.5
  boss.z = 6
  assert.ok(run(1.5) < 7, 'the picture must not whip round')
  const towards = new THREE.Vector3(boss.x, boss.y, boss.z).sub(rig.camera.position).normalize()
  assert.ok(THREE.MathUtils.radToDeg(view.angleTo(towards)) < 22, 'in the end the boss is in view')
})

// --- Scenes ---------------------------------------------------------------------

const cast = {
  hero: { x: 0, y: arenaHeight(0, 12), z: 12, heading: 0 },
  boss: { x: 0, y: arenaHeight(0, -10), z: -10 },
  size: { middle: 1.4, top: 2.8 },
}

function stage() {
  const heard = []
  let now = 0
  const camera = new THREE.PerspectiveCamera(50, 16 / 9)
  const scenes = createScenes({ grey: 0, black: 0 }, {
    roar: () => heard.push(['roar', now]),
    begin: () => heard.push(['begin', now]),
    verdict: scene => heard.push([scene, now]),
  })
  const play = seconds => {
    let last = null
    let pace = null
    for (let t = 0; t < seconds; t += FRAME) {
      now += FRAME
      scenes.tick(FRAME)
      camera.position.set(0, 3, 18)
      camera.lookAt(0, 1, 0)
      const fov = scenes.direct(camera, cast, 50)
      assert.ok(fov > 30 && fov < 70)
      const { x, y, z } = camera.position
      assert.ok(y > arenaHeight(x, z) + 0.2, 'the camera must stay above the ground')
      if (last) {
        const step = last.distanceTo(camera.position)
        assert.ok(pace === null || Math.abs(step - pace) < 0.2, `the flight jerks at ${now.toFixed(2)} s`)
        pace = step
      }
      last = camera.position.clone()
    }
  }
  return { scenes, heard, play }
}

test('a boss shows itself, roars, and only then the duel begins', () => {
  const { scenes, heard, play } = stage()
  scenes.arrive()
  assert.equal(scenes.holds, true)
  play(5)
  assert.deepEqual(heard.map(([what]) => what), ['roar', 'begin'])
  assert.equal(scenes.holds, false)
})

test('the introduction can be cut short', () => {
  const { scenes, heard, play } = stage()
  scenes.arrive()
  play(0.5)
  scenes.skip()
  play(1)
  assert.deepEqual(heard.map(([what]) => what), ['begin'])
})

test('victory and defeat speak once, after a breath', () => {
  for (const name of ['felled', 'fallen']) {
    const { scenes, heard, play } = stage()
    scenes[name]()
    play(6)
    assert.equal(heard.length, 1)
    assert.equal(heard[0][0], name)
    assert.ok(heard[0][1] > 0.9)
  }
})

test('ruins only thin out while the camera stands among them', () => {
  const camera = new THREE.PerspectiveCamera()
  const hero = { x: 0, z: 18, radius: 0.6 }
  const foe = { x: 0, z: 12, radius: 1.6 }
  const { uGoals, uSieve } = sightUniforms
  const settle = () => {
    let on = false
    for (let i = 0; i < 120; i += 1) on = followSight(FRAME, camera, hero, foe)
    return on
  }
  camera.position.set(0, 3, 10)
  assert.equal(settle(), false)
  assert.equal(uSieve.value, 0)
  camera.position.set(0, 3, 24)
  assert.equal(settle(), true)
  assert.ok(uSieve.value > 0.99)
  assert.deepEqual(uGoals.value.map(goal => goal.toArray()), [[0, 18, 0.6], [0, 12, 1.6]])
})

// --- Keys -----------------------------------------------------------------------

function keyboard() {
  const win = new EventTarget()
  const doc = Object.assign(new EventTarget(), {
    defaultView: win,
    pointerLockElement: null,
    exitPointerLock() {
      doc.pointerLockElement = null
      doc.dispatchEvent(new Event('pointerlockchange'))
    },
  })
  const canvas = Object.assign(new EventTarget(), { ownerDocument: doc, focus() {} })
  const paused = []
  let menu = false
  const nothing = () => {}
  const input = bindCombatInput(canvas, {
    onTurn: nothing, onZoom: nothing, onSwapShoulder: nothing, onToggleLockOn: nothing, onAttackPress: nothing, onHeavyPress: nothing,
    onPause: value => paused.push(value),
    isUiOpen: () => menu,
  })
  return {
    input,
    paused,
    escape: () => win.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Escape', repeat: false })),
    down: code => win.dispatchEvent(Object.assign(new Event('keydown'), { code, repeat: false })),
    up: code => win.dispatchEvent(Object.assign(new Event('keyup'), { code })),
    grab() {
      doc.pointerLockElement = canvas
      doc.dispatchEvent(new Event('pointerlockchange'))
    },
    lose: () => doc.exitPointerLock(),
    openMenu: () => { menu = true },
  }
}

test('Esc pauses and resumes', async () => {
  const { paused, escape } = keyboard()
  escape()
  await new Promise(resolve => setTimeout(resolve, 270))
  escape()
  assert.deepEqual(paused, [true, false])
})

test('losing the mouse pauses once, and the same Esc does not undo it', () => {
  const { paused, escape, grab, lose } = keyboard()
  grab()
  lose()
  escape()
  assert.deepEqual(paused, [true])
})

test('letting go of the mouse for a menu is no pause', () => {
  const { input, paused, grab, lose, openMenu } = keyboard()
  grab()
  input.exitLock()
  assert.deepEqual(paused, [])
  grab()
  openMenu()
  lose()
  assert.deepEqual(paused, [])
})

test('the space bar rolls and runs on while it is held, C jumps', async () => {
  const { input, down, up } = keyboard()
  down('KeyW')
  down('Space')
  const first = input.read()
  assert.deepEqual([first.dodge, first.jump, first.sprint, first.forward], [true, false, false, 1])
  await new Promise(resolve => setTimeout(resolve, 290))
  const later = input.read()
  assert.deepEqual([later.dodge, later.sprint], [false, true])
  up('Space')
  assert.equal(input.read().sprint, false)
  down('KeyC')
  assert.equal(input.read().jump, true)
  assert.equal(input.read().jump, false)
})

test('the key that skipped a scene does not also start the duel with a dodge', () => {
  const { input, down } = keyboard()
  down('Space')
  input.forget()
  assert.equal(input.read().dodge, false)
  down('KeyC')
  input.forget()
  assert.equal(input.read().jump, false)
})

test('whoever jumps with the space bar still rolls with Ctrl', () => {
  const { input, down } = keyboard()
  input.setSpaceKey('jump')
  down('Space')
  const jump = input.read()
  assert.deepEqual([jump.jump, jump.dodge], [true, false])
  down('ControlLeft')
  assert.equal(input.read().dodge, true)
})
