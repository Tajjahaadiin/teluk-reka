import assert from 'node:assert/strict'
import test from 'node:test'
import { ABYSS_SKILLS, OUT_OF_REACH } from '../src/survival/abyssSkills.ts'
import { arenaHeight, arenaWalkable } from '../src/survival/arena.ts'
import { BOSS_ROSTER, prizeOpen } from '../src/survival/bosses.ts'
import { COSMETIC_CATALOG, WEAPON_SKIN_CATALOG } from '../src/survival/cosmetics.ts'
import { CONQUEST_STORAGE_KEY, createCombatEngine } from '../src/survival/engine.ts'
import { WEAPONS } from '../src/survival/types.ts'

const DEEP = BOSS_ROSTER.filter(boss => boss.isAbyss)
const FRAME = 1 / 60

function shelf(saved) {
  const store = new Map(saved ? [[CONQUEST_STORAGE_KEY, JSON.stringify(saved)]] : [])
  return { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: key => store.delete(key) }
}

/** A duel that has just come to the wind-up of one skill. */
function duel(kind, { phase = 1, hero = [0, 3], from = [0, 0] } = {}) {
  const owner = DEEP.find(boss => [...boss.phase1Attacks, ...boss.phase2Attacks].includes(kind))
  const engine = createCombatEngine({ storage: null, mapIndex: owner.mapIndex, rng: () => 0.4 })
  const { boss } = engine.state
  Object.assign(boss, { x: from[0], z: from[1], phase, state: 'chase', stateTimer: 0 })
  if (phase === 2) boss.hp = Math.floor(boss.maxHp * 0.4)
  boss.config = { ...boss.config, phase1Attacks: [kind], phase2Attacks: [kind] }
  const at = [hero[0], arenaHeight(...hero), hero[1]]
  /** Plays on until the boss catches its breath; `move` steers the hero. */
  function play(move = () => {}) {
    const events = []
    let begun = false
    for (let i = 0; i < 700; i++) {
      move(at, boss, engine)
      events.push(...engine.step(FRAME, ...at, false, false, false))
      begun ||= boss.state === 'telegraph'
      if (begun && boss.state === 'chase' && !engine.state.projectiles.some(p => !p.fromPlayer)) break
    }
    assert.ok(begun, `${kind} never began`)
    return events
  }
  return { engine, boss, play }
}

test('the rulers of the deep follow the last overlord, each with skills nobody else has', () => {
  assert.deepEqual(DEEP.map(boss => boss.mapIndex), [14, 15, 16, 17, 18, 19])
  assert.equal(BOSS_ROSTER.length, 20)
  const skills = DEEP.slice(0, 5).map(boss => [...new Set([...boss.phase1Attacks, ...boss.phase2Attacks])].filter(kind => kind in ABYSS_SKILLS))
  for (const own of skills) assert.equal(own.length, 2)
  assert.equal(new Set(skills.flat()).size, 10)
  for (const { mapIndex } of DEEP) {
    assert.equal(COSMETIC_CATALOG.filter(item => item.mapIndex === mapIndex).length, 1)
    assert.equal(WEAPON_SKIN_CATALOG.filter(item => item.mapIndex === mapIndex).length, 1)
  }
})

test('every skill punishes a hero who only stands there, and leaves the boss on the island', () => {
  for (const kind of Object.keys(ABYSS_SKILLS)) {
    for (const phase of [1, 2]) {
      const hero = kind === 'sting_ring' ? [0, 5] : [0, 3]
      const { engine, boss, play } = duel(kind, { phase, hero })
      const events = play((at, now) => {
        assert.ok(arenaWalkable(now.x, now.z, 0.5))
        // The king's guard only answers whoever strikes it.
        if (now.stance) engine.performAttack(...at, now.x - at[0], now.z - at[2])
      })
      assert.ok(events.some(event => event.type === 'telegraph'), `${kind} comes without a warning`)
      assert.ok(events.some(event => event.type === 'playerHit'), `${kind} in phase ${phase} never hits`)
      assert.ok(engine.state.status !== 'fighting' || Math.abs(boss.airLift) < 1e-6, `${kind} ends in the air`)
    }
  }
})

test('the first blow of every skill comes late enough to answer it', () => {
  for (const kind of Object.keys(ABYSS_SKILLS)) {
    for (const phase of [1, 2]) {
      const { engine, boss } = duel(kind, { phase, hero: kind === 'sting_ring' ? [0, 5] : [0, 3] })
      let warned = 0
      for (let i = 0; i < 400; i++) {
        const events = engine.step(FRAME, 0, arenaHeight(0, 3), kind === 'sting_ring' ? 5 : 3, false, false, false)
        if (boss.state === 'telegraph' || warned > 0) warned += FRAME
        if (events.some(event => event.type === 'playerHit')) break
      }
      assert.ok(warned > 0.42, `${kind} in phase ${phase} hits after ${warned.toFixed(2)} s`)
    }
  }
})

test('nothing reaches Hiorg while it swims under the sand', () => {
  const { engine, play } = duel('sand_ambush')
  let below = 0
  play((at, boss) => {
    if (boss.airLift > OUT_OF_REACH) return
    below += 1
    const { hp } = boss
    engine.state.attackCooldown = 0
    engine.state.stamina = 100
    engine.performAttack(boss.x, at[1], boss.z + 1, 0, -1)
    assert.equal(boss.hp, hp)
  })
  assert.ok(below > 30)
})

test('whoever keeps running is not where the shark breaks out', () => {
  const { play } = duel('sand_ambush', { hero: [0, 12], from: [0, 0] })
  let angle = Math.PI / 2
  const events = play(at => {
    angle += (7 / 12) * FRAME
    at[0] = Math.cos(angle) * 12
    at[2] = Math.sin(angle) * 12
    at[1] = arenaHeight(at[0], at[2])
  })
  assert.ok(!events.some(event => event.type === 'playerHit'))
})

test('close to the bell the stinging ring passes overhead', () => {
  const near = duel('sting_ring', { hero: [0, 2.4] }).play()
  assert.ok(!near.some(event => event.type === 'playerHit'))
})

test('a jump clears the wall of water, standing does not', () => {
  const height = at => arenaHeight(at[0], at[2])
  const wet = duel('tide_call', { hero: [0, 9] }).play()
  assert.ok(wet.filter(event => event.type === 'playerHit').length >= 2)
  const dry = duel('tide_call', { hero: [0, 9] }).play((at, _boss, engine) => {
    const close = engine.state.projectiles.some(p => p.behavior === 'tide_ring' && Math.abs(Math.hypot(p.x - at[0], p.z - at[2]) - p.radius) < 1.6)
    at[1] = height(at) + (close ? 1.2 : 0)
  })
  assert.ok(!dry.some(event => event.type === 'playerHit'))
})

test('the little lanterns can be cut down before they arrive', () => {
  const { engine, play } = duel('lure_swarm', { hero: [0, 9] })
  engine.equipWeapon('anchor_hammer')
  let cut = 0
  const events = play((at, boss) => {
    const swarm = engine.state.projectiles.filter(p => p.behavior === 'homing')
    const close = swarm.filter(p => Math.hypot(p.x - at[0], p.z - at[2]) < 3)
    if (close.length === 0) return
    engine.state.attackCooldown = 0
    engine.state.stamina = 100
    boss.x = -14
    engine.performAttack(...at, close[0].x - at[0], close[0].z - at[2])
    cut += swarm.length - engine.state.projectiles.filter(p => p.behavior === 'homing').length
  })
  assert.equal(cut, 5)
  assert.ok(!events.some(event => event.type === 'playerHit'))
})

test('the maw only draws in what is in front of it', () => {
  const { engine, boss } = duel('maw_devour', { hero: [0, 6] })
  for (let i = 0; i < 5; i++) engine.step(FRAME, 0, 0, 6, false, false, false)
  assert.equal(boss.state, 'telegraph')
  assert.ok(engine.getPlayerPull(0, 6)[1] < -1)
  assert.deepEqual(engine.getPlayerPull(0, -6), [0, 0])
})

test('an old save that ended with map 14 goes on into the deep and keeps its clothes', () => {
  const all = Array.from({ length: 14 }, (_, map) => map)
  const { state } = createCombatEngine({ storage: shelf({ unlockedMaps: 14, clearedMaps: all }) })
  assert.equal(state.unlockedMaps, 15)
  assert.equal(state.unlockedRelics.length, 14)
  // Reaching the last overlord always opened the whole first wardrobe.
  assert.ok(prizeOpen(3, [], 14))
  assert.ok(!prizeOpen(14, all, 15))
  assert.ok(prizeOpen(14, [...all, 14], 16))
  const fresh = createCombatEngine({ storage: shelf({ unlockedMaps: 5, clearedMaps: [0, 1, 2, 3] }) })
  assert.equal(fresh.state.unlockedMaps, 5)
})

test('the relics of the deep do what they promise', () => {
  const withRelics = maps => createCombatEngine({ storage: shelf({ unlockedMaps: 19, clearedMaps: maps }) })
  const blow = (maps, kind) => {
    const engine = withRelics(maps)
    engine.state.boss.state = 'recover'
    const { hp } = engine.state.boss
    engine.performAttack(0, 0, -7.5, 0, -1, { kind, committed: true })
    return hp - engine.state.boss.hp
  }
  assert.ok(Math.abs(blow([14], 'dash') / blow([], 'dash') - 1.3) < 0.03)
  assert.ok(Math.abs(blow([17], 'heavy') / blow([], 'heavy') - 1.2) < 0.03)
  assert.equal(blow([14, 17], 'light'), blow([], 'light'))

  const thirsty = withRelics([16])
  thirsty.state.hp = 20
  thirsty.heal(0, 0, 0)
  assert.equal(thirsty.state.hp, 20 + 45 + 20)

  // The pearl catches exactly one last blow.
  const lucky = withRelics([18])
  lucky.selectMap(0)
  const { boss } = lucky.state
  let revived = 0
  for (let i = 0; i < 6000 && lucky.state.status === 'fighting'; i++) {
    lucky.state.hp = Math.min(lucky.state.hp, 3)
    revived += lucky.step(FRAME, boss.x, 0, boss.z + 1.5, false, false, false).filter(event => event.type === 'revive').length
  }
  assert.equal(revived, 1)
  assert.equal(lucky.state.status, 'defeat')
  lucky.selectMap(0)
  assert.equal(lucky.state.status, 'fighting')
})

test('the new weapons trade speed for weight', () => {
  const [blades, spear, sword, hammer] = ['tide_blades', 'pulse_spear', 'abyss_sword', 'anchor_hammer'].map(id => WEAPONS[id])
  assert.ok(blades.damage < spear.damage && spear.damage < sword.damage && sword.damage < hammer.damage)
  assert.ok(blades.cooldown < spear.cooldown && spear.cooldown < sword.cooldown && sword.cooldown < hammer.cooldown)
  assert.ok(sword.range > spear.range && hammer.range < spear.range)
  assert.deepEqual(Object.values(WEAPONS).map(weapon => weapon.slot), [1, 2, 3, 4, 5, 6])
  const shaken = id => {
    const engine = createCombatEngine({ storage: null })
    engine.equipWeapon(id)
    engine.performAttack(0, 0, -7.5, 0, -1)
    return engine.state.boss.stagger
  }
  assert.ok(shaken('tide_blades') < shaken('pulse_spear') && shaken('abyss_sword') < shaken('anchor_hammer'))
})
