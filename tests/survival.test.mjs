import assert from 'node:assert/strict'
import test from 'node:test'
import { arenaWalkable, clampToArena } from '../src/survival/arena.ts'
import { BOSS_ROSTER } from '../src/survival/bosses.ts'
import { CONQUEST_STORAGE_KEY, createCombatEngine } from '../src/survival/engine.ts'
import { SPIN_SKILL, WEAPONS } from '../src/survival/types.ts'

function memoryStorage() {
  const map = new Map()
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)) },
    removeItem: k => { map.delete(k) },
  }
}

test('arenaWalkable and clampToArena enforce single-island bounds', () => {
  assert.equal(arenaWalkable(0, 0), true)
  assert.equal(arenaWalkable(0, -10), true)
  assert.equal(arenaWalkable(40, 0), false)
  assert.equal(arenaWalkable(0, -35), false)
  assert.equal(arenaWalkable(Number.NaN, 0), false)

  const [cx, cz] = clampToArena(50, -50)
  assert.equal(arenaWalkable(cx, cz), true)
  assert.ok(Math.hypot(cx, cz) < 25)

  const [sx, sz] = clampToArena(3, 4)
  assert.equal(sx, 3)
  assert.equal(sz, 4)
})

test('3-hit melee combo progresses punch -> attack -> combo and boss knockback stays in arena', () => {
  const engine = createCombatEngine({ storage: memoryStorage() })
  assert.equal(engine.state.equippedWeapon, 'pulse_spear')

  // Position boss near arena edge to verify knockback clamping
  engine.state.boss.x = 0
  engine.state.boss.z = -18.5
  const initialHp = engine.state.boss.hp
  const spearDmg = WEAPONS.pulse_spear.damage

  // Hit 1: punch (1.0x)
  const r1 = engine.performAttack(0, 0, -16, 0, -1)
  assert.equal(r1.performed, true)
  assert.equal(r1.anim, 'punch')
  assert.equal(r1.hitStop, 0.025)
  assert.equal(engine.state.comboStep, 1)
  const hit1 = r1.events.find(e => e.type === 'hit')
  assert.ok(hit1 && !hit1.crit)
  assert.equal(hit1.damage, Math.round(spearDmg * 1.0))

  // Wait for cooldown within combo window (0.95s)
  for (let i = 0; i < 5; i++) engine.step(0.1, 0, 0, -16, false, false, false)

  // Hit 2: attack (1.1x)
  engine.state.boss.z = -18.5
  const r2 = engine.performAttack(0, 0, -16, 0, -1)
  assert.equal(r2.performed, true)
  assert.equal(r2.anim, 'attack')
  assert.equal(engine.state.comboStep, 2)
  const hit2 = r2.events.find(e => e.type === 'hit')
  assert.ok(hit2 && !hit2.crit)
  assert.equal(hit2.damage, Math.round(spearDmg * 1.1))

  for (let i = 0; i < 5; i++) engine.step(0.1, 0, 0, -16, false, false, false)

  // Hit 3: combo finisher (1.35x, crit)
  engine.state.boss.z = -19.5
  const r3 = engine.performAttack(0, 0, -17, 0, -1)
  assert.equal(r3.performed, true)
  assert.equal(r3.anim, 'combo')
  assert.equal(r3.hitStop, 0.05)
  assert.equal(engine.state.comboStep, 0)
  const hit3 = r3.events.find(e => e.type === 'hit')
  assert.ok(hit3 && hit3.crit)
  assert.equal(hit3.damage, Math.round(spearDmg * 1.35))

  assert.equal(engine.state.boss.hp, initialHp - (hit1.damage + hit2.damage + hit3.damage))
  assert.equal(arenaWalkable(engine.state.boss.x, engine.state.boss.z), true)
})

test('Spin 360 skill deals damage, emits slash + shockwave, and respects cooldown', () => {
  const engine = createCombatEngine({ storage: memoryStorage() })
  const initialHp = engine.state.boss.hp

  const spin1 = engine.performSpin(0, 0, -7)
  assert.equal(spin1.performed, true)
  assert.equal(spin1.hitStop, 0.055)
  assert.equal(engine.state.spinCooldown, SPIN_SKILL.cooldown)
  assert.equal(engine.state.stamina, 100 - SPIN_SKILL.staminaCost)

  const slash = spin1.events.find(e => e.type === 'slash')
  const shockwave = spin1.events.find(e => e.type === 'shockwave')
  const hit = spin1.events.find(e => e.type === 'hit')
  assert.ok(slash && slash.spin === true)
  assert.ok(shockwave && shockwave.radius === SPIN_SKILL.range)
  assert.ok(hit && hit.crit && hit.damage === SPIN_SKILL.damage)
  assert.equal(engine.state.boss.hp, initialHp - SPIN_SKILL.damage)

  // Immediate second spin fails due to cooldown
  const spin2 = engine.performSpin(0, 0, -7)
  assert.equal(spin2.performed, false)
  assert.equal(spin2.events.length, 0)
})

test('Blaster ranged projectile spawns on attack and hits boss on step', () => {
  const engine = createCombatEngine({ storage: memoryStorage() })
  engine.equipWeapon('pulse_blaster')
  assert.equal(engine.state.equippedWeapon, 'pulse_blaster')

  const initialHp = engine.state.boss.hp
  const res = engine.performAttack(0, 0, 0, 0, -1)
  assert.equal(res.performed, true)
  assert.equal(res.anim, 'attack')
  assert.equal(res.hitStop, 0)
  assert.ok(res.events.some(e => e.type === 'muzzle'))
  assert.equal(engine.state.projectiles.length, 1)

  // Step until projectile reaches boss at z = -10
  let hitEvent = null
  for (let i = 0; i < 10; i++) {
    const evs = engine.step(0.08, 0, 0, 0, false, false, false)
    const found = evs.find(e => e.type === 'hit')
    if (found) hitEvent = found
  }
  assert.ok(hitEvent)
  assert.equal(hitEvent.damage, WEAPONS.pulse_blaster.damage)
  assert.equal(engine.state.boss.hp, initialHp - WEAPONS.pulse_blaster.damage)
  assert.equal(engine.state.projectiles.length, 0)
})

test('Dodge i-frames block boss damage and Heal restores HP and consumes potions', () => {
  const engine = createCombatEngine({ storage: memoryStorage() })

  // Put boss directly into slam execute right next to player while dodging
  const dodge = engine.triggerDodge(0, 0, -10)
  assert.equal(dodge.ok, true)
  assert.equal(engine.state.stamina, 84)
  assert.ok(engine.state.invulnTimer >= 0.42)
  assert.ok(dodge.events.some(e => e.type === 'dodgeDust'))

  engine.state.boss.state = 'execute'
  engine.state.boss.attackKind = 'slam'
  engine.state.boss.attackExecuted = false
  engine.state.boss.stateTimer = 0.3

  const dodgeStepEvents = engine.step(0.05, 0, 0, -10, false, false, true)
  assert.ok(dodgeStepEvents.some(e => e.type === 'shockwave'))
  assert.equal(dodgeStepEvents.some(e => e.type === 'playerHit'), false)
  assert.equal(engine.state.hp, 120)

  // Now expire i-frames and take a barrage projectile hit
  engine.state.invulnTimer = 0
  engine.state.projectiles.push({
    id: 99,
    fromPlayer: false,
    x: 0,
    y: 0.9,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    damage: 50,
    life: 1.0,
    radius: 0.4,
    color: 0xff0000,
  })
  const hitEvents = engine.step(0.05, 0, 0, 0, false, false, false)
  assert.ok(hitEvents.some(e => e.type === 'playerHit' && e.damage === 50))
  assert.equal(engine.state.hp, 70)

  // Heal restores +45 HP and consumes 1 potion
  const healEvents = engine.heal(0, 0, 0)
  assert.equal(engine.state.hp, 115)
  assert.equal(engine.state.potions, 2)
  assert.ok(healEvents.some(e => e.type === 'heal' && e.amount === 45))

  // Cannot heal when HP is full
  engine.state.hp = engine.state.maxHp
  assert.equal(engine.heal(0, 0, 0).length, 0)
  assert.equal(engine.state.potions, 2)
})

test('Boss Phase 2 enrage at <= 50% HP, Victory unlocks Map 2, and Defeat triggers at 0 HP', () => {
  const store = memoryStorage()
  const engine = createCombatEngine({ storage: store })
  const boss = engine.state.boss

  // Drop boss to <= 50% HP to trigger Phase 2
  boss.hp = Math.floor(boss.maxHp * 0.5) + 10
  const enrageAttack = engine.performAttack(0, 0, -7, 0, -1)
  assert.equal(engine.state.boss.phase, 2)
  assert.equal(engine.state.boss.enrageFlash, 1.0)
  assert.ok(enrageAttack.events.some(e => e.type === 'enrage'))
  assert.ok(enrageAttack.events.some(e => e.type === 'shockwave'))

  // Reduce boss to 1 HP and land finishing blow
  engine.state.attackCooldown = 0
  engine.state.boss.hp = 1
  const winAttack = engine.performAttack(0, 0, -7, 0, -1)
  assert.equal(engine.state.boss.hp, 0)
  assert.equal(engine.state.boss.state, 'dead')
  assert.equal(engine.state.status, 'victory')
  assert.equal(engine.state.unlockedMaps, 2)
  assert.deepEqual(engine.state.clearedMaps, [0])
  assert.ok(winAttack.events.some(e => e.type === 'victory' && e.mapIndex === 0))
  assert.ok(store.getItem(CONQUEST_STORAGE_KEY))

  // Test Defeat state on Map 2
  engine.selectMap(1)
  assert.equal(engine.state.status, 'fighting')
  engine.state.hp = 15
  engine.state.boss.state = 'execute'
  engine.state.boss.attackKind = 'slam'
  engine.state.boss.attackExecuted = false
  engine.state.boss.stateTimer = 0.3
  const defeatEvents = engine.step(0.05, 0, 0, engine.state.boss.z, false, false, false)
  assert.equal(engine.state.hp, 0)
  assert.equal(engine.state.status, 'defeat')
  assert.ok(defeatEvents.some(e => e.type === 'defeat' && e.mapIndex === 1))
})

test('All 7 bosses load via selectMap and save/load/resetProgress persist cleanly', () => {
  const store = memoryStorage()
  const engine = createCombatEngine({ storage: store })

  for (let i = 0; i < BOSS_ROSTER.length; i++) {
    engine.selectMap(i)
    assert.equal(engine.state.mapIndex, i)
    assert.equal(engine.state.boss.config.id, BOSS_ROSTER[i].id)
    assert.equal(engine.state.boss.hp, BOSS_ROSTER[i].maxHp)
    assert.equal(engine.state.boss.state, 'intro')
    assert.equal(engine.state.boss.stateTimer, 1.1)
    assert.equal(engine.state.hp, 120)
    assert.equal(engine.state.potions, 3)
  }

  // Clear map 0 and verify persistence into a new engine instance
  engine.selectMap(0)
  engine.step(0.1, 0, 0, 0, false, false, false)
  engine.state.boss.hp = 1
  engine.performAttack(0, 0, -7, 0, -1)
  assert.equal(engine.state.status, 'victory')

  const reloaded = createCombatEngine({ storage: store })
  assert.equal(reloaded.state.unlockedMaps, 2)
  assert.deepEqual(reloaded.state.clearedMaps, [0])
  assert.ok(typeof reloaded.state.bestTimes[0] === 'number' && reloaded.state.bestTimes[0] > 0)

  // Reset clears storage and progress
  reloaded.resetProgress()
  assert.equal(store.getItem(CONQUEST_STORAGE_KEY), null)
  assert.equal(reloaded.state.unlockedMaps, 1)
  assert.deepEqual(reloaded.state.clearedMaps, [])
  assert.deepEqual(reloaded.state.bestTimes, {})
  assert.equal(reloaded.state.mapIndex, 0)
})

test('Boss AI cycles intro -> chase -> telegraph -> execute (dash & barrage) -> recover', () => {
  const engine = createCombatEngine({ storage: memoryStorage() })
  assert.equal(engine.state.boss.state, 'intro')

  // Advance past 1.1s intro
  for (let i = 0; i < 12; i++) engine.step(0.1, 0, 0, -5, false, false, false)
  assert.equal(engine.state.boss.state, 'chase')

  // Advance until telegraph starts (badorg phase1[0] = 'vortex')
  for (let i = 0; i < 25 && engine.state.boss.state === 'chase'; i++) {
    engine.step(0.1, 0, 0, -5, false, false, false)
  }
  assert.equal(engine.state.boss.state, 'telegraph')
  assert.equal(engine.state.boss.attackKind, 'vortex')
  const [pullX, pullZ] = engine.getPlayerPull(0, -4)
  assert.ok(Math.hypot(pullX, pullZ) > 0)

  // Step halfway through telegraph and verify progress > 0 && < 1
  engine.step(0.1, 0, 0, -5, false, false, false)
  assert.ok(engine.state.boss.telegraphProgress > 0 && engine.state.boss.telegraphProgress < 1)

  // Advance to execute -> recover
  for (let i = 0; i < 20 && engine.state.boss.state !== 'recover'; i++) {
    engine.step(0.08, 0, 0, 12, false, false, false)
  }
  assert.equal(engine.state.boss.state, 'recover')

  // Test Starburst Nova on Storg (mapIndex 3, phase1[0] = 'nova')
  engine.selectMap(3)
  for (let i = 0; i < 45 && engine.state.boss.state !== 'execute'; i++) {
    engine.step(0.1, 0, 0, -5, false, false, false)
  }
  assert.equal(engine.state.boss.state, 'execute')
  assert.equal(engine.state.boss.attackKind, 'nova')
  engine.step(0.05, 0, 0, -5, false, false, false)
  assert.equal(engine.state.projectiles.filter(p => !p.fromPlayer).length, 8)
})


test('all 7 bosses define unique signature skills and Perfect Dodge refunds +20 stamina', () => {
  const seenSkills = new Set()
  const engine = createCombatEngine({ storage: memoryStorage() })
  for (let i = 0; i < 7; i++) {
    engine.selectMap(i)
    const skill = engine.state.boss.config.uniqueSkill
    assert.ok(skill.id && skill.name)
    seenSkills.add(skill.id)
    assert.ok(engine.state.boss.config.phase1Attacks.includes(skill.id))
  }
  assert.equal(seenSkills.size, 7)

  // Verify Perfect Dodge emits perfectDodge event and refunds stamina
  engine.selectMap(0)
  engine.state.boss.state = 'execute'
  engine.state.boss.attackKind = 'slam'
  engine.state.boss.attackExecuted = false
  engine.state.boss.stateTimer = 0.3
  engine.state.stamina = 50
  const dodge = engine.triggerDodge(engine.state.boss.x, 0, engine.state.boss.z + 1.5)
  assert.equal(dodge.ok, true)
  const staminaAfterDodge = engine.state.stamina
  const events = engine.step(0.05, engine.state.boss.x, 0, engine.state.boss.z + 1.5, false, false, true)
  assert.ok(events.some(e => e.type === 'perfectDodge'))
  assert.ok(engine.state.stamina >= staminaAfterDodge + 19)
})

test('RMB Energy Shield blocks 80% damage, Perfect Parry counters with 0 DMG, and Mantorg Divebomb locks target at 60%', () => {
  const engine = createCombatEngine({ storage: memoryStorage() })
  // 1. Perfect Parry within 0.24s window
  engine.state.boss.state = 'execute'
  engine.state.boss.attackKind = 'slam'
  engine.state.boss.attackExecuted = false
  engine.state.boss.stateTimer = 0.3
  engine.state.stamina = 60
  engine.startShield()
  const hpBeforeParry = engine.state.hp
  const bossHpBefore = engine.state.boss.hp
  const parryEvents = engine.step(0.05, engine.state.boss.x, 0, engine.state.boss.z + 1.5, false, false, false)
  assert.ok(parryEvents.some(e => e.type === 'perfectParry'))
  assert.equal(engine.state.hp, hpBeforeParry)
  assert.ok(engine.state.boss.hp < bossHpBefore)

  // 2. Normal Shield Block (after parry window expires) mitigates 80% damage
  engine.state.parryTimer = 0
  engine.state.invulnTimer = 0
  engine.setShielding(true)
  engine.state.boss.state = 'execute'
  engine.state.boss.attackExecuted = false
  engine.state.boss.stateTimer = 0.3
  const hpBeforeBlock = engine.state.hp
  const blockEvents = engine.step(0.05, engine.state.boss.x, 0, engine.state.boss.z + 1.5, false, false, false)
  assert.ok(blockEvents.some(e => e.type === 'shieldBlock'))
  assert.ok(hpBeforeBlock - engine.state.hp <= 6) // 24 * 0.2 = 5

  // 3. Mantorg Divebomb locks targetX/Z once telegraphProgress >= 0.6
  engine.selectMap(5) // Mantorg
  engine.state.boss.state = 'telegraph'
  engine.state.boss.attackKind = 'divebomb'
  engine.state.boss.telegraphDuration = 1.0
  engine.state.boss.stateTimer = 0.5 // progress = 0.5 < 0.6 -> tracks
  engine.step(0.05, 4, 0, 4, false, false, false)
  assert.equal(engine.state.boss.targetX, 4)
  engine.state.boss.stateTimer = 0.25 // progress = 0.75 >= 0.6 -> locked!
  engine.step(0.05, 10, 0, 10, false, false, false)
  assert.equal(engine.state.boss.targetX, 4)
})

test('post-hit i-frames prevent same-frame multi-hits and Perfect Parry reflects projectiles & staggers boss', () => {
  const engine = createCombatEngine({ storage: memoryStorage() })
  // 1. Two overlapping enemy projectiles in same tick -> only 1 hits thanks to hurtInvulnTimer
  engine.state.projectiles.push(
    { id: 901, fromPlayer: false, x: 0, y: 1, z: 12, vx: 0, vy: 0, vz: 0, damage: 20, life: 1, radius: 0.5, color: 0xff5263 },
    { id: 902, fromPlayer: false, x: 0, y: 1, z: 12, vx: 0, vy: 0, vz: 0, damage: 20, life: 1, radius: 0.5, color: 0xff5263 },
  )
  const hp0 = engine.state.hp
  engine.step(0.05, 0, 0, 12, false, false, false)
  assert.equal(engine.state.hp, hp0 - 20)

  // 2. Perfect Parry on enemy projectile reflects it back as a golden player projectile
  const e2 = createCombatEngine({ storage: memoryStorage() })
  e2.startShield()
  e2.state.projectiles.push({
    id: 903, fromPlayer: false, x: 0, y: 1, z: 12, vx: 0, vy: 0, vz: 15, damage: 15, life: 1, radius: 0.5, color: 0xff5263,
  })
  const ev = e2.step(0.05, 0, 0, 12, false, false, false)
  assert.ok(ev.some(e => e.type === 'perfectParry'))
  const reflected = e2.state.projectiles.find(p => p.fromPlayer)
  assert.ok(reflected)
  assert.equal(reflected.color, 0xffe066)
  assert.ok(reflected.damage >= 27)
})

test('Boss Stagger Break triggers staggered state and next melee/spin deals 2.5x critical execution', () => {
  const store = memoryStorage()
  const engine = createCombatEngine({ storage: store })
  const boss = engine.state.boss

  // Melee hits build stagger (+10, +10, +22 finisher) and reset decay delay to 3.5s
  engine.state.boss.x = 0
  engine.state.boss.z = -10
  engine.performAttack(0, 0, -7, 0, -1)
  assert.equal(boss.stagger, 10)
  assert.equal(boss.staggerDecayDelay, 3.5)

  // Wait out decay delay (>3.5s) and verify stagger decays at -5/s
  for (let i = 0; i < 40; i++) engine.step(0.1, 0, 0, 10, false, false, false)
  assert.ok(boss.stagger < 10)

  // Build stagger up to maxStagger (100 for Badorg) via Parries (+42 each) + Spin (+32)
  boss.stagger = 0
  boss.state = 'execute'
  boss.attackKind = 'slam'
  boss.attackExecuted = false
  boss.stateTimer = 0.3
  engine.startShield()
  engine.step(0.05, boss.x, 0, boss.z + 1.5, false, false, false)
  assert.equal(boss.stagger, 42)

  // Spin (+32) -> 74
  const spin1 = engine.performSpin(boss.x, 0, boss.z + 1.5)
  assert.equal(spin1.performed, true)
  assert.equal(boss.stagger, 74)

  // Reset spin cooldown and Spin again (+32 -> 106 >= 100 -> Stagger Break!)
  engine.state.spinCooldown = 0
  engine.state.stamina = 100
  const spin2 = engine.performSpin(boss.x, 0, boss.z + 1.5)
  assert.ok(spin2.events.some(e => e.type === 'staggerBreak'))
  assert.equal(boss.state, 'staggered')
  assert.equal(boss.stagger, boss.maxStagger)
  assert.equal(boss.stateTimer, 2.6)
  assert.equal(engine.state.duelStats.staggerBreaks, 1)

  // First melee attack against staggered boss deals 2.5x damage (execution: true), resets stagger, enters recover(0.5s), hitStop=0.075
  engine.state.attackCooldown = 0
  engine.state.comboTimer = 0
  const hpBeforeExec = boss.hp
  const execRes = engine.performAttack(boss.x, 0, boss.z + 1.5, 0, -1)
  assert.equal(execRes.performed, true)
  assert.equal(execRes.hitStop, 0.075)
  const execHit = execRes.events.find(e => e.type === 'hit')
  assert.ok(execHit && execHit.execution === true && execHit.crit === true)
  assert.equal(execHit.damage, Math.round(WEAPONS.pulse_spear.damage * 2.5))
  assert.equal(boss.hp, hpBeforeExec - execHit.damage)
  assert.equal(boss.stagger, 0)
  assert.equal(boss.state, 'recover')
  assert.equal(boss.stateTimer, 0.5)
})

test('Supercharged 3rd Blaster shot & Storg Prism twin-shot relic work as expected', () => {
  const store = memoryStorage()
  const engine = createCombatEngine({ storage: store })
  engine.equipWeapon('pulse_blaster')

  // Shots 1 and 2 are standard
  const s1 = engine.performAttack(0, 0, 0, 0, -1)
  assert.equal(s1.events.find(e => e.type === 'muzzle')?.charged, undefined)
  assert.equal(engine.state.projectiles.length, 1)
  assert.equal(engine.state.projectiles[0].radius, 0.35)

  engine.state.attackCooldown = 0
  const s2 = engine.performAttack(0, 0, 0, 0, -1)
  assert.equal(s2.events.find(e => e.type === 'muzzle')?.charged, undefined)
  assert.equal(engine.state.projectiles.length, 2)

  // Shot 3 is Supercharged: 1.5x damage, radius 0.52, color 0xffe066, muzzle.charged = true, +14 stagger
  engine.state.projectiles = []
  engine.state.attackCooldown = 0
  const s3 = engine.performAttack(0, 0, 0, 0, -1)
  const muzzle3 = s3.events.find(e => e.type === 'muzzle')
  assert.equal(muzzle3?.charged, true)
  assert.equal(muzzle3?.color, 0xffe066)
  assert.equal(engine.state.projectiles.length, 1)
  const chargedProj = engine.state.projectiles[0]
  assert.equal(chargedProj.damage, WEAPONS.pulse_blaster.damage * 1.5)
  assert.equal(chargedProj.radius, 0.52)
  assert.equal(chargedProj.color, 0xffe066)

  // Step until charged projectile hits boss -> +14 stagger
  const hpBefore = engine.state.boss.hp
  for (let i = 0; i < 10; i++) engine.step(0.08, 0, 0, 0, false, false, false)
  assert.equal(engine.state.boss.hp, hpBefore - Math.round(WEAPONS.pulse_blaster.damage * 1.5))
  assert.equal(engine.state.boss.stagger, 14)

  // Unlock Storg Prism (map 3 cleared) -> fires 2 parallel offset projectiles (±0.35m perpendicular)
  engine.state.clearedMaps.push(3)
  engine.selectMap(0)
  assert.equal(engine.hasRelic('storg_prism'), true)
  engine.equipWeapon('pulse_blaster')
  const twinRes = engine.performAttack(0, 0, 0, 0, -1)
  assert.equal(twinRes.performed, true)
  assert.equal(engine.state.projectiles.length, 2)
  const xs = engine.state.projectiles.map(p => p.x).sort((a, b) => a - b)
  assert.ok(Math.abs(xs[0] - (-0.35)) < 1e-6)
  assert.ok(Math.abs(xs[1] - 0.35) < 1e-6)
})

test('Victory Rank S (no-hit), bestRanks persistence, and boss relic passives', () => {
  const store = memoryStorage()
  const engine = createCombatEngine({ storage: store })

  // No-hit clear on map 0 -> Rank S + badorg_core unlocked
  engine.step(0.1, 0, 0, 0, false, false, false)
  engine.state.boss.hp = 1
  const winRes = engine.performAttack(0, 0, -7, 0, -1)
  const victoryEv = winRes.events.find(e => e.type === 'victory')
  assert.ok(victoryEv)
  assert.equal(victoryEv.rank, 'S')
  assert.equal(victoryEv.relicName, BOSS_ROSTER[0].relic.name)
  assert.equal(engine.state.lastRank, 'S')
  assert.equal(engine.state.bestRanks[0], 'S')
  assert.equal(engine.hasRelic('badorg_core'), true)

  // Reload from storage and confirm bestRanks & unlockedRelics persist
  const reloaded = createCombatEngine({ storage: store })
  assert.equal(reloaded.state.bestRanks[0], 'S')
  assert.equal(reloaded.hasRelic('badorg_core'), true)

  // Re-clear map 0 with heavy damage (> 100 -> Rank C) and verify bestRanks[0] stays 'S'
  reloaded.selectMap(0)
  reloaded.state.duelStats.damageTaken = 110
  reloaded.state.boss.hp = 1
  const lowerRes = reloaded.performAttack(0, 0, -7, 0, -1)
  assert.equal(lowerRes.events.find(e => e.type === 'victory')?.rank, 'C')
  assert.equal(reloaded.state.lastRank, 'C')
  assert.equal(reloaded.state.bestRanks[0], 'S')

  // Verify Penyorg Shell (map 4) & Gurtorg Crown (map 6) passive caps
  reloaded.state.clearedMaps.push(4, 6)
  reloaded.selectMap(0)
  assert.equal(reloaded.state.maxHp, 150)
  assert.equal(reloaded.state.hp, 150)
  assert.equal(reloaded.state.maxPotions, 4)
  assert.equal(reloaded.state.potions, 4)
})

test('Blaster Energy depletes with no passive regen, recharges on melee, and Boss Ranged Deflect Shield shatters on melee', () => {
  const engine = createCombatEngine({ storage: memoryStorage() })
  engine.equipWeapon('pulse_blaster')
  assert.equal(engine.state.blasterAmmo, 6)

  // Fire 6 shots to empty Blaster Energy
  for (let i = 0; i < 6; i++) {
    engine.state.attackCooldown = 0
    engine.state.stamina = 100
    const res = engine.performAttack(0, 0, -5, 0, -1)
    assert.equal(res.performed, true)
  }
  assert.equal(engine.state.blasterAmmo, 0)

  // 7th shot fails with ammoEmpty event
  engine.state.attackCooldown = 0
  const emptyRes = engine.performAttack(0, 0, -5, 0, -1)
  assert.equal(emptyRes.performed, false)
  assert.ok(emptyRes.events.some(e => e.type === 'ammoEmpty'))

  // Step 1 second -> no passive ammo regen, still 0; projectiles hit boss and activate rangedShield after 3 hits
  for (let i = 0; i < 10; i++) engine.step(0.1, 0, 0, 12, false, false, false)
  assert.equal(engine.state.blasterAmmo, 0)
  assert.equal(engine.state.boss.rangedShield, true)

  // Switch to Pulse Spear and hit boss in melee -> shatters rangedShield & recharges +2 Blaster Energy!
  engine.equipWeapon('pulse_spear')
  engine.state.attackCooldown = 0
  engine.state.stamina = 100
  const bx = engine.state.boss.x
  const bz = engine.state.boss.z
  const meleeRes = engine.performAttack(bx, 0, bz + 1.8, 0, -1)
  assert.equal(meleeRes.performed, true)
  assert.equal(engine.state.boss.rangedShield, false)
  assert.ok(meleeRes.events.some(e => e.type === 'rangedShieldBreak'))
  assert.equal(engine.state.blasterAmmo, 2)
})

test('Wearables unlock on clear, apply micro-buffs, toggle per slot, and persist in storage', () => {
  const store = memoryStorage()
  const engine = createCombatEngine({ storage: store, rng: () => 0.99 })

  // Locked before map clear
  assert.equal(engine.equipCosmetic('badorg_crest'), false)

  // Clear Map 1 (index 0) and Map 5 (index 4)
  engine.state.boss.hp = 1
  const win = engine.performAttack(0, 0, -7, 0, -1)
  const victoryEv = win.events.find(e => e.type === 'victory')
  assert.equal(victoryEv?.unlockedCosmeticId, 'badorg_crest')

  // Equip Badorg Crest (+4% speed)
  assert.equal(engine.equipCosmetic('badorg_crest'), true)
  assert.equal(engine.state.equippedCosmetics.head, 'badorg_crest')
  assert.equal(engine.getCosmeticBuffs().moveSpeedPct, 0.04)

  // Unlock Map 5 & equip Penyorg Shell (+12 Max HP + 30 Relic HP = 162)
  engine.state.clearedMaps.push(4)
  assert.equal(engine.equipCosmetic('penyorg_shell'), true)
  assert.equal(engine.state.maxHp, 162)

  // Reload from storage and verify equipped cosmetics persist
  const reloaded = createCombatEngine({ storage: store })
  assert.equal(reloaded.state.equippedCosmetics.head, 'badorg_crest')
  assert.equal(reloaded.state.equippedCosmetics.back, 'penyorg_shell')
  assert.equal(reloaded.getCosmeticBuffs().maxHpBonus, 12)

  // Toggle off and unequip all
  assert.equal(reloaded.equipCosmetic('badorg_crest'), true)
  assert.equal(reloaded.state.equippedCosmetics.head, undefined)
  reloaded.unequipAllCosmetics()
  assert.deepEqual(reloaded.state.equippedCosmetics, {})
})

test('Map Weapon Skins drop randomly (40% / 60% Rank S / 100% 3-win pity), have 0 buffs, and persist', () => {
  const store = memoryStorage()
  // rng = 0.99 misses 40% & 60% rolls on clear 1 & 2, guaranteed pity drop on clear 3!
  const engine = createCombatEngine({ storage: store, rng: () => 0.99 })

  // Clear 1 -> no drop
  engine.state.boss.hp = 1
  engine.performAttack(0, 0, -7, 0, -1)
  assert.equal(engine.state.unlockedWeaponSkins.length, 0)
  assert.equal(engine.state.lastDroppedWeaponSkin, null)

  // Clear 2 -> no drop
  engine.selectMap(0)
  engine.state.boss.hp = 1
  engine.performAttack(0, 0, -7, 0, -1)
  assert.equal(engine.state.unlockedWeaponSkins.length, 0)

  // Clear 3 -> 100% pity drop for Map 1 ('skin_badorg_fists')
  engine.selectMap(0)
  engine.state.boss.hp = 1
  const win3 = engine.performAttack(0, 0, -7, 0, -1)
  const victoryEv = win3.events.find(e => e.type === 'victory')
  assert.equal(victoryEv?.droppedWeaponSkinId, 'skin_badorg_fists')
  assert.equal(engine.state.lastDroppedWeaponSkin, 'skin_badorg_fists')
  assert.ok(engine.state.unlockedWeaponSkins.includes('skin_badorg_fists'))

  // Equip skin -> 0 stat buffs
  const beforeBuffs = engine.getCosmeticBuffs()
  assert.equal(engine.equipWeaponSkin('skin_badorg_fists'), true)
  assert.equal(engine.state.equippedWeaponSkins.fists, 'skin_badorg_fists')
  assert.deepEqual(engine.getCosmeticBuffs(), beforeBuffs)

  // Reload from storage and verify weapon skin unlock & equip persist
  const reloaded = createCombatEngine({ storage: store })
  assert.ok(reloaded.state.unlockedWeaponSkins.includes('skin_badorg_fists'))
  assert.equal(reloaded.state.equippedWeaponSkins.fists, 'skin_badorg_fists')
})
