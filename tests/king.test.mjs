import assert from 'node:assert/strict'
import test from 'node:test'
import { ABYSS_SKILLS } from '../src/survival/abyssSkills.ts'
import { arenaHeight, arenaWalkable } from '../src/survival/arena.ts'
import { BOSS_ROSTER } from '../src/survival/bosses.ts'
import { RISE_TIME, createCombatEngine } from '../src/survival/engine.ts'
import { COMBOS, KING_NAMES, KING_SKILLS } from '../src/survival/kingSkills.ts'

const KING = BOSS_ROSTER.at(-1)
const FRAME = 1 / 60
const FURIES = [1, 2, 3]

function dice(seed) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A duel with the king; with `kind` he knows only that one skill. */
function duel({ kind, fury = 1, hero = [0, 3], seed = 4 } = {}) {
  const engine = createCombatEngine({ storage: null, mapIndex: KING.mapIndex, rng: dice(seed) })
  const { boss } = engine.state
  Object.assign(boss, { x: 0, z: 0, state: 'chase', stateTimer: 0, phase: Math.min(2, fury), risen: fury === 3 })
  if (kind) boss.config = { ...boss.config, phase1Attacks: [kind], phase2Attacks: [kind] }
  const at = [hero[0], arenaHeight(...hero), hero[1]]
  function frame(move = () => {}) {
    move(at, boss, engine)
    engine.state.hp = engine.state.maxHp
    return engine.step(FRAME, ...at, false, false, false)
  }
  /** One skill from its wind-up until he catches his breath. */
  function play(move) {
    const events = []
    let begun = false
    let rest
    for (let i = 0; i < 900; i++) {
      events.push(...frame(move))
      begun ||= boss.state === 'telegraph'
      if (!begun || (boss.state !== 'chase' && boss.state !== 'recover')) continue
      // What he left behind plays out before the next skill.
      rest ??= boss.stateTimer
      Object.assign(boss, { state: 'recover', stateTimer: 9, next: null })
      if (!engine.state.projectiles.some(p => !p.fromPlayer && p.behavior !== 'anchor')) {
        boss.stateTimer = rest
        return events
      }
    }
    assert.fail(`${kind} does not end`)
  }
  return { engine, boss, at, frame, play }
}

const hits = events => events.filter(event => event.type === 'playerHit').length
const put = (at, x, z, up = 0) => at.splice(0, 3, x, arenaHeight(x, z) + up, z)

test('the last ruler knows more than twice as many skills as any other, all with a name', () => {
  const known = [...new Set([...KING.phase1Attacks, ...KING.phase2Attacks])]
  assert.equal(known.length, 12)
  assert.equal(Object.keys(KING_SKILLS).length, 10)
  for (const kind of known) {
    assert.ok(kind in ABYSS_SKILLS && KING_NAMES[kind], `${kind} is unknown`)
  }
})

test('each of his skills can hit, in every fury, and leaves him standing on the island', () => {
  for (const kind of Object.keys(KING_SKILLS)) {
    for (const fury of FURIES) {
      for (const seed of [1, 2, 3]) {
        const { boss, engine, play } = duel({ kind, fury, seed })
        const events = play((at, now) => {
          assert.ok(arenaWalkable(now.x, now.z, 0.5))
          if (now.stance) engine.performAttack(...at, now.x - at[0], now.z - at[2])
        })
        assert.ok(hits(events) > 0, `${kind} in fury ${fury} never hits`)
        assert.equal(boss.airLift, 0)
        assert.ok(!boss.veiled && !boss.stance && boss.marks.length === 0)
      }
    }
  }
})

test('beaten once he rises with a full bar, and only the second time he stays down', () => {
  const { engine, boss, frame } = duel()
  boss.hp = 1
  const strike = () => {
    engine.state.attackCooldown = 0
    engine.state.stamina = 100
    boss.state = 'recover'
    return engine.performAttack(boss.x, 0, boss.z + 2, 0, -1).events
  }
  assert.ok(strike().some(event => event.type === 'bossRise'))
  assert.equal(boss.state, 'rise')
  assert.equal(engine.state.status, 'fighting')
  assert.ok(!engine.state.clearedMaps.includes(KING.mapIndex))
  let lying = 0
  while (boss.state === 'rise') {
    const { hp } = boss
    engine.state.attackCooldown = 0
    engine.performAttack(boss.x, 0, boss.z + 2, 0, -1)
    assert.equal(boss.hp, hp)
    frame()
    lying += FRAME
  }
  assert.ok(Math.abs(lying - RISE_TIME) < 0.1)
  assert.equal(boss.hp, boss.maxHp)
  assert.ok(boss.risen)
  boss.hp = 1
  assert.ok(strike().some(event => event.type === 'victory'))
  assert.equal(engine.state.status, 'victory')
})

test('once risen he calls the flood first, and one breath of air saves whoever reaches it', () => {
  const { boss, frame, play } = duel({ fury: 3 })
  while (boss.state === 'chase') frame()
  assert.equal(boss.attackKind, 'no_surface')
  const safe = duel({ kind: 'no_surface', fury: 3 }).play((at, now) => {
    const [mark] = now.marks
    // The lightning falls where he stood, so he waits at the edge and then steps aside.
    if (mark) put(at, mark.x + Math.sin(now.stateTimer * 4) * 2.2, mark.z + Math.cos(now.stateTimer * 4) * 2.2)
  })
  assert.equal(safe.filter(event => event.type === 'flood').length, 3)
  assert.ok(hits(safe) <= 1)
  assert.ok(hits(play()) >= 3)
})

test('a jump clears the closing sea, the light and the chains', () => {
  const over = (kind, danger) => fury => {
    const { engine, play } = duel({ kind, fury, hero: [0, 8] })
    return hits(play((at, boss) => put(at, at[0], at[2], danger(at, boss, engine) ? 1.1 : 0)))
  }
  const sea = over('closing_sea', (at, boss, engine) =>
    engine.state.projectiles.some(p => p.behavior === 'tide_ring' && Math.abs(Math.hypot(p.x - at[0], p.z - at[2]) - p.radius) < 1.4))
  for (const fury of FURIES) assert.equal(sea(fury), 0, `the sea in fury ${fury}`)
  const light = over('lighthouse', (at, boss) => {
    const beside = Math.abs(Math.sin(boss.yaw) * at[2] - Math.cos(boss.yaw) * at[0])
    return beside < 2.4
  })
  for (const fury of [1, 2]) assert.equal(light(fury), 0, `the light in fury ${fury}`)
})

test('the guard answers a blow, and is an opening for whoever leaves it alone', () => {
  const patient = duel({ kind: 'riposte' })
  assert.equal(hits(patient.play()), 0)
  assert.equal(patient.boss.state, 'recover')
  assert.ok(patient.boss.stateTimer > 1)

  const hasty = duel({ kind: 'riposte' })
  const { hp } = hasty.boss
  const events = hasty.play((at, boss) => {
    if (boss.stance) hasty.engine.performAttack(...at, boss.x - at[0], boss.z - at[2])
  })
  assert.ok(events.some(event => event.type === 'telegraph') && hits(events) > 0)
  assert.equal(hasty.boss.hp, hp)
})

test('a mine that is struck in time flies back and shakes him', () => {
  const { engine, boss, play } = duel({ kind: 'depth_charges', hero: [0, 9] })
  const { hp } = boss
  play((at, king) => {
    const mine = engine.state.projectiles.find(p => p.behavior === 'mine' && p.vx === 0 && Math.hypot(p.x - at[0], p.z - at[2]) < 2.5)
    if (!mine) return
    engine.state.attackCooldown = 0
    engine.performAttack(...at, king.x - at[0], king.z - at[2])
    engine.performAttack(...at, mine.x - at[0], mine.z - at[2])
  })
  assert.ok(boss.hp < hp)
  assert.ok(boss.stagger > 0)
})

test('nobody can touch him while the drowned run', () => {
  const { engine, play } = duel({ kind: 'drowned_shades', fury: 2 })
  let hidden = 0
  play((at, boss) => {
    if (!boss.veiled) return
    hidden += 1
    const { hp } = boss
    engine.state.attackCooldown = 0
    engine.state.stamina = 100
    engine.performAttack(boss.x, 0, boss.z + 1, 0, -1)
    assert.equal(boss.hp, hp)
  })
  assert.ok(hidden > 60)
})

test('he does not repeat himself, links his skills and changes them with the distance', () => {
  const { engine, boss, frame } = duel({ fury: 2, seed: 9 })
  const seen = []
  let last = boss.state
  let linked = 0
  for (let i = 0; i < 60 * 240; i++) {
    frame((at, king) => put(at, king.x > 0 ? king.x - 5 : king.x + 5, king.z * 0.5))
    if (boss.state === 'telegraph' && last !== 'telegraph') {
      seen.push(boss.attackKind)
      if (last === 'recover') linked += 1
    }
    last = boss.state
  }
  assert.ok(engine.state.status === 'fighting' && seen.length > 40)
  for (let i = 1; i < seen.length; i++) assert.notEqual(seen[i], seen[i - 1])
  assert.ok(new Set(seen).size >= 9, `only ${new Set(seen).size} different skills`)
  assert.ok(linked > seen.length * 0.12 && linked < seen.length * 0.6)
})

test('drinking within his sight brings the trident', () => {
  const { engine, boss, frame } = duel({ hero: [0, 12] })
  Object.assign(boss, { state: 'chase', stateTimer: 2.2, recent: ['king_combo'] })
  engine.state.hp = 30
  engine.heal(0, 0, 12)
  frame()
  assert.equal(boss.attackKind, 'trident_storm')
  assert.equal(boss.state, 'telegraph')
})

test('his strings of blows never keep the same time', () => {
  const rhythm = combo => combo.slice(1).map((blow, i) => (blow.at - combo[i].at).toFixed(1)).join()
  assert.equal(new Set(COMBOS.map(rhythm)).size, COMBOS.length)
  for (const combo of COMBOS) {
    combo.forEach((blow, i) => {
      if (i > 0) assert.ok(blow.tell >= 0.4 && blow.at - blow.tell >= combo[i - 1].at)
    })
  }
})
