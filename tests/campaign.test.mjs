import test from 'node:test'
import assert from 'node:assert/strict'
import { STORAGE_KEY, createCampaign } from '../src/adventure/campaign.ts'

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(key, String(value)) },
    removeItem: (key) => { data.delete(key) },
  }
}

function withStorage(storage, run) {
  if (storage === undefined) delete globalThis.localStorage
  else globalThis.localStorage = storage
  try {
    return run()
  } finally {
    delete globalThis.localStorage
  }
}

function near(c, state) {
  const [tx, tz] = state.target
  c.step(1 / 60, tx, tz, false)
}

function advance(c, seconds, x, z, dodging = false) {
  const steps = Math.ceil(seconds / (1 / 60))
  for (let i = 0; i < steps; i++) c.step(1 / 60, x, z, dodging)
}

// Talk stages complete with E; hazard stages run warning -> wave -> open.
function finishStage(c) {
  const s = c.state
  const [tx, tz] = s.target
  // Stay on the edge of the hazard zone: close enough to be warned, then counter at the peak.
  const standX = tx + 3
  const standZ = tz
  // Interact / puzzle setup first.
  if ([0, 2, 5, 7].includes(s.stage)) {
    c.step(1 / 60, tx, tz, false)
    c.act('interact')
    return
  }
  if ([6, 8, 10, 11].includes(s.stage)) {
    c.step(1 / 60, tx, tz, false)
    c.act('interact')
    c.act('interact')
  }
  // Wait until open while staying outside hazard radius.
  for (let i = 0; i < 1200 && c.state.stage === s.stage; i++) {
    c.step(1 / 60, standX, standZ, false)
    if (c.state.danger === 'open') {
      c.step(1 / 60, tx, tz, false)
      c.act('fire')
      if (c.state.stage === s.stage) advance(c, 1, tx, tz)
    }
  }
}

test('contract shape and initial state', () => {
  withStorage(memoryStorage(), () => {
    const c = createCampaign()
    assert.equal(typeof c.step, 'function')
    assert.equal(typeof c.act, 'function')
    assert.equal(typeof c.reset, 'function')
    const s = c.state
    assert.equal(s.stage, 0)
    assert.equal(s.title, 'Dermaga Reka')
    assert.deepEqual([...s.target], [-2, 21])
    assert.equal(s.hp, 3)
    assert.equal(s.tool, 'Arus')
    assert.equal(s.cooldown, 0)
    assert.equal(s.scan, 0)
    assert.equal(s.danger, 'safe')
    assert.equal(s.phase, 0)
    assert.equal(s.finished, false)
    assert.equal(s.rescues, 0)
    assert.equal(typeof s.objective, 'string')
    assert.equal(typeof s.prompt, 'string')
    assert.equal(typeof s.message, 'string')
  })
})

test('captain dialogue via E prompt and auto tool', () => {
  withStorage(memoryStorage(), () => {
    const c = createCampaign()
    c.step(1 / 60, -2, 21, false)
    assert.match(c.state.prompt, /\[E\]/)
    c.act('interact')
    assert.equal(c.state.stage, 1)
    assert.equal(c.state.rescues, 1)
    assert.match(c.state.message, /Kapten/)
    assert.equal(c.state.tool, 'Arus')
  })
})

test('scan reveals hint for three seconds', () => {
  withStorage(memoryStorage(), () => {
    const c = createCampaign()
    c.act('scan')
    assert.equal(c.state.scan, 3)
    assert.match(c.state.message, /Kapten/)
    advance(c, 1, 0, 24)
    assert.ok(c.state.scan > 1.9 && c.state.scan < 2.1)
    advance(c, 3, 0, 24)
    assert.equal(c.state.scan, 0)
  })
})

test('wave hazard warns, sweeps, damages once, and opens a firing chance', () => {
  withStorage(memoryStorage(), () => {
    const c = createCampaign()
    c.step(1 / 60, -2, 21, false)
    c.act('interact') // stage 1 wave
    const seen = new Set()
    let hpDropped = false
    for (let i = 0; i < 600 && c.state.stage === 1; i++) {
      c.step(1 / 60, 2, 18, false)
      seen.add(c.state.danger)
      if (c.state.hp < 3) hpDropped = true
      if (c.state.danger === 'open') c.act('fire')
    }
    assert.ok(seen.has('safe'))
    assert.ok(seen.has('warning'))
    assert.ok(seen.has('wave'))
    assert.ok(seen.has('open'))
    assert.ok(hpDropped, 'standing in the wave should cost one hp')
    assert.equal(c.state.stage, 2)
    assert.equal(c.state.hp, 2)
  })
})

test('dodging avoids damage and counter at the wave peak opens a longer chance', () => {
  withStorage(memoryStorage(), () => {
    const c = createCampaign()
    c.step(1 / 60, -2, 21, false)
    c.act('interact')
    // Walk into the wave while dodging: no damage.
    let sawOpen = false
    let dodged = true
    for (let i = 0; i < 900 && c.state.stage === 1; i++) {
      c.step(1 / 60, 2, 18, true)
      if (c.state.danger === 'wave' && c.state.hp < 3) dodged = false
      if (c.state.danger === 'open') {
        sawOpen = true
        c.act('fire')
      }
    }
    assert.ok(sawOpen)
    assert.equal(dodged, true)
    assert.equal(c.state.hp, 3)
    assert.equal(c.state.stage, 2)

    // Counter: fire at the peak during the wave.
    const d = createCampaign()
    d.reset()
    d.step(1 / 60, -2, 21, false)
    d.act('interact')
    for (let i = 0; i < 300 && d.state.danger !== 'wave'; i++) d.step(1 / 60, 2, 18, true)
    advance(d, 0.25, 2, 18, true) // reach peak
    assert.equal(d.state.danger, 'wave')
    d.act('fire')
    assert.equal(d.state.danger, 'open')
    assert.match(d.state.message, /Tangkisan/)
  })
})

test('early fire bounces without progress; late open chance closes and repeats', () => {
  withStorage(memoryStorage(), () => {
    const c = createCampaign()
    c.step(1 / 60, -2, 21, false)
    c.act('interact')
    c.step(1 / 60, 2, 18, true)
    // Fire while safe: bounce.
    advance(c, 0.5, 2, 18, true)
    c.act('fire')
    assert.equal(c.state.stage, 1)
    // Wait for warning then fire early: bounce.
    for (let i = 0; i < 300 && c.state.danger !== 'warning'; i++) c.step(1 / 60, 2, 18, true)
    advance(c, 0.4, 2, 18, true)
    c.act('fire')
    assert.equal(c.state.stage, 1)
    assert.match(c.state.message, /Pelindung|memantul/)
    // Let open chance expire without firing.
    for (let i = 0; i < 900 && c.state.danger !== 'safe'; i++) c.step(1 / 60, 6 + 2, 18, true)
    assert.equal(c.state.stage, 1)
    assert.equal(c.state.danger, 'safe')
  })
})

test('hazard pauses while hp recovers and respawns at zero preserving progress', () => {
  withStorage(memoryStorage(), () => {
    const c = createCampaign()
    c.step(1 / 60, -2, 21, false)
    c.act('interact')
    // Take three hits by standing in waves; the third sends us back to safety.
    let lowest = 3
    for (let i = 0; i < 3600; i++) {
      c.step(1 / 60, 2, 18, false)
      if (c.state.hp < lowest) lowest = c.state.hp
      if (c.state.hp === 3 && lowest < 3) break
    }
    assert.equal(lowest, 1, 'hp reaches one before the lethal sweep')
    assert.equal(c.state.hp, 3, 'respawn restores hp')
    assert.equal(c.state.stage, 1, 'progress preserved after respawn')
    assert.match(c.state.message, /Kostum rusak|pos aman/)
    // Recovery: one hit, then stay outside hazard for 8s.
    for (let i = 0; i < 900 && c.state.hp === 3; i++) c.step(1 / 60, 2, 18, false)
    assert.equal(c.state.hp, 2)
    advance(c, 8.2, 50, 50)
    assert.equal(c.state.hp, 3)
  })
})

test('prism puzzle requires alignment before firing; anchor requires cable and load', () => {
  withStorage(memoryStorage(), () => {
    const c = createCampaign()
    c.state.stage = 6
    c.state.target = [-4, -19.5]
    c.step(1 / 60, -4, -19.5, false)
    // Not aligned: fire during open bounces.
    for (let i = 0; i < 600 && c.state.danger !== 'open'; i++) c.step(1 / 60, -4, -19.5, false)
    c.step(1 / 60, -4, -19.5, false)
    c.act('fire')
    assert.equal(c.state.stage, 6)
    assert.match(c.state.message, /sejajar|Putar/)
    // Rotate twice with E, then fire when open.
    c.act('interact')
    c.act('interact')
    for (let i = 0; i < 900 && c.state.stage === 6; i++) {
      c.step(1 / 60, 50, 50, false)
      if (c.state.danger === 'open') {
        c.step(1 / 60, -4, -19.5, false)
        c.act('fire')
      }
    }
    assert.equal(c.state.stage, 7)
  })
  withStorage(memoryStorage(), () => {
    const c = createCampaign()
    c.state.stage = 8
    c.state.target = [21, 1]
    for (let i = 0; i < 600 && c.state.danger !== 'open'; i++) c.step(1 / 60, 21, 1, false)
    c.step(1 / 60, 21, 1, false)
    c.act('fire')
    assert.equal(c.state.stage, 8)
    c.act('interact')
    c.act('fire')
    assert.equal(c.state.stage, 8)
    c.act('interact')
    for (let i = 0; i < 900 && c.state.stage === 8; i++) {
      c.step(1 / 60, 21, 1, false)
      if (c.state.danger === 'open') {
        c.step(1 / 60, 21, 1, false)
        c.act('fire')
      }
    }
    assert.equal(c.state.stage, 9)
  })
})

test('far from the hazard zone there is no warning, no damage, and no counter', () => {
  withStorage(memoryStorage(), () => {
    const c = createCampaign()
    c.step(1 / 60, -2, 21, false)
    c.act('interact') // stage 1 wave, target [2, 18]
    const seen = new Set()
    for (let i = 0; i < 600; i++) {
      c.step(1 / 60, 2 + 6, 18, false)
      seen.add(c.state.danger)
    }
    assert.deepEqual([...seen], ['safe'], 'a wave far away must not warn or sweep')
    assert.equal(c.state.hp, 3)
    assert.equal(c.state.phase, 0)
    // Walk in: the warning starts and the sweep lands.
    let warned = false
    for (let i = 0; i < 200 && !warned; i++) {
      c.step(1 / 60, 2, 18, false)
      if (c.state.danger === 'warning') warned = true
    }
    assert.equal(warned, true)
    for (let i = 0; i < 300 && c.state.danger !== 'open'; i++) c.step(1 / 60, 2, 18, false)
    assert.equal(c.state.danger, 'open')
    assert.equal(c.state.hp, 2)
  })
  withStorage(memoryStorage(), () => {
    const c = createCampaign()
    c.step(1 / 60, -2, 21, false)
    c.act('interact')
    let wave = false
    for (let i = 0; i < 400 && !wave; i++) {
      c.step(1 / 60, 2 + 6, 18, false)
      if (c.state.danger === 'wave') wave = true
    }
    assert.equal(wave, false)
  })
})

test('counter is impossible far from the wave but works near the zone edge', () => {
  withStorage(memoryStorage(), () => {
    const c = createCampaign()
    c.step(1 / 60, -2, 21, false)
    c.act('interact')
    // 3 m out: inside the counter reach; wait for the peak and counter.
    const x = 2 + 3
    for (let i = 0; i < 200 && c.state.danger !== 'warning'; i++) c.step(1 / 60, x, 18, false)
    assert.equal(c.state.danger, 'warning')
    advance(c, 1.45, x, 18)
    assert.equal(c.state.danger, 'wave')
    advance(c, 0.25, x, 18)
    c.act('fire')
    assert.equal(c.state.danger, 'open')
    assert.match(c.state.message, /Tangkisan/)
  })
  withStorage(memoryStorage(), () => {
    const c = createCampaign()
    c.step(1 / 60, -2, 21, false)
    c.act('interact')
    // 30 m out: cannot interact and cannot counter, so no open chance is ever offered.
    const x = 2 + 30
    for (let i = 0; i < 600; i++) {
      c.step(1 / 60, x, 18, false)
      if (c.state.danger === 'wave') c.act('fire')
    }
    assert.equal(c.state.hp, 3)
    assert.notEqual(c.state.danger, 'open')
    assert.equal(c.state.stage, 1)
  })
})

test('interact/E is blocked while the hazard alert owns the stage', () => {
  withStorage(memoryStorage(), () => {
    const c = createCampaign()
    c.state.stage = 6
    c.state.target = [-4, -19.5]
    c.step(1 / 60, -4, -19.5, false)
    for (let i = 0; i < 200 && c.state.danger !== 'warning'; i++) c.step(1 / 60, -4, -19.5, false)
    assert.equal(c.state.danger, 'warning')
    c.act('interact')
    c.act('interact')
    // Still unaligned because the alert blocked E: firing at open must still bounce.
    for (let i = 0; i < 300 && c.state.danger !== 'open'; i++) c.step(1 / 60, -4, -19.5, false)
    assert.equal(c.state.danger, 'open')
    c.act('fire')
    assert.equal(c.state.stage, 6)
    assert.match(c.state.message, /sejajar|Putar/)
  })
})

test('one dodge press near the start protects through the whole wave', () => {
  withStorage(memoryStorage(), () => {
    const c = createCampaign()
    c.step(1 / 60, -2, 21, false)
    c.act('interact')
    for (let i = 0; i < 200 && c.state.danger !== 'warning'; i++) c.step(1 / 60, 2, 18, false)
    assert.equal(c.state.danger, 'warning')
    // A single dodge press during the warning, then standing still.
    c.step(1 / 60, 2, 18, true)
    advance(c, 2.2, 2, 18, false)
    assert.equal(c.state.hp, 3)
  })
})

test('full campaign reaches ending and stays finished', () => {
  withStorage(memoryStorage(), () => {
    const c = createCampaign()
    for (let guard = 0; guard < 20 && c.state.stage < 12; guard++) {
      finishStage(c)
    }
    assert.equal(c.state.stage, 12)
    assert.equal(c.state.finished, true)
    assert.equal(c.state.rescues, 12)
    assert.match(c.state.title, /Teluk Pulih/)
    assert.match(c.state.message, /Kapal merapat/)
    // No more hazards or actions after winning.
    c.act('fire')
    advance(c, 10, 0, 21)
    assert.equal(c.state.finished, true)
    assert.equal(c.state.danger, 'safe')
    assert.equal(c.state.stage, 12)
  })
})

test('checkpoint persists in isolated localStorage and reset clears it', () => {
  const storage = memoryStorage()
  withStorage(storage, () => {
    const c = createCampaign()
    c.step(1 / 60, -2, 21, false)
    c.act('interact')
    // Complete the dock wave to reach the scientist.
    for (let i = 0; i < 900 && c.state.stage < 2; i++) {
      c.step(1 / 60, 6, 18, true)
      if (c.state.danger === 'open') {
        c.step(1 / 60, 2, 18, false)
        c.act('fire')
      }
    }
    assert.equal(c.state.stage, 2)
    c.step(1 / 60, -23, -4, false)
    c.act('interact')
    assert.equal(c.state.stage, 3)
    assert.ok(storage.data.has(STORAGE_KEY))
    assert.equal([...storage.data.keys()].length, 1)

    const reloaded = createCampaign()
    assert.equal(reloaded.state.stage, 3)
    assert.equal(reloaded.state.rescues, 3)
    assert.equal(reloaded.state.finished, false)
    // Loading does not spawn a hazard immediately.
    reloaded.step(1 / 60, 0, 0, false)
    assert.equal(reloaded.state.danger, 'safe')

    reloaded.reset()
    assert.equal(reloaded.state.stage, 0)
    assert.equal(reloaded.state.rescues, 0)
    assert.equal(reloaded.state.hp, 3)
    assert.equal(reloaded.state.finished, false)
    assert.equal(storage.data.has(STORAGE_KEY), false)
    const afterReset = createCampaign()
    assert.equal(afterReset.state.stage, 0)
  })
})

test('damaged or foreign storage data is ignored and missing storage still works', () => {
  withStorage(memoryStorage({ [STORAGE_KEY]: '{broken' }), () => {
    assert.equal(createCampaign().state.stage, 0)
  })
  withStorage(memoryStorage({ [STORAGE_KEY]: JSON.stringify({ stage: 99 }) }), () => {
    assert.equal(createCampaign().state.stage, 0)
  })
  withStorage(undefined, () => {
    const c = createCampaign()
    c.step(1 / 60, -2, 21, false)
    c.act('interact')
    assert.equal(c.state.stage, 1)
  })
})
