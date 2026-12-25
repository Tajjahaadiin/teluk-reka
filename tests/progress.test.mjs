import test from 'node:test'
import assert from 'node:assert/strict'
import {
  LEGACY_TIDE_KEY,
  STORAGE_KEY,
  createProgress,
} from '../src/progress.ts'

const empty = {
  A: { value: 0, completed: false, hasResult: false },
  B: { value: 0, completed: false, hasResult: false },
  C: { value: { mass: 1, distance: 1 }, completed: false, hasResult: false },
}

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

test('defaults are empty and read returns a defensive copy', () => {
  const storage = memoryStorage()
  withStorage(storage, () => {
    const p = createProgress()
    assert.equal(p.persistent, true)
    assert.deepEqual(p.read(), empty)
    const snapshot = p.read()
    snapshot.A.value = 180
    snapshot.C.value.mass = 5
    assert.deepEqual(p.read(), empty)
  })
})

test('records each station, keeps the first stamp, and persists across reloads', () => {
  const storage = memoryStorage()
  withStorage(storage, () => {
    const p = createProgress()
    p.record('A', 180, true)
    p.record('A', 180, true)
    p.record('A', 30, false)
    p.record('B', 105, false)
    p.record('B', 105, true)
    p.record('B', 15, false)
    p.record('C', { mass: 2, distance: 3 }, false)
    p.record('C', { mass: 3, distance: 2 }, true)
    p.record('C', { mass: 1, distance: 5 }, false)

    assert.deepEqual(createProgress().read(), {
      A: { value: 30, completed: true, hasResult: true },
      B: { value: 15, completed: true, hasResult: true },
      C: { value: { mass: 1, distance: 5 }, completed: true, hasResult: true },
    })
  })
})

test('rejects invalid values and leaves existing state untouched', () => {
  const storage = memoryStorage()
  withStorage(storage, () => {
    const p = createProgress()
    p.record('A', 180, true)
    for (const value of [-1, 361, 12.5, Number.NaN, '180']) p.record('A', value, true)
    for (const value of [-15, 16, 151, 170, 180, 7.5]) p.record('B', value, true)
    for (const value of [
      { mass: 0, distance: 1 },
      { mass: 6, distance: 1 },
      { mass: 2, distance: 0 },
      { mass: 2, distance: 6 },
      { mass: 2.5, distance: 2 },
      { mass: 2 },
      null,
    ]) p.record('C', value, true)
    p.record('D', 0, true)
    p.record('A', 90, 'yes')

    assert.deepEqual(p.read(), {
      A: { value: 180, completed: true, hasResult: true },
      B: { value: 0, completed: false, hasResult: false },
      C: { value: { mass: 1, distance: 1 }, completed: false, hasResult: false },
    })
  })
})

test('validates stored records per station and ignores damaged JSON', () => {
  withStorage(memoryStorage({
    [STORAGE_KEY]: JSON.stringify({
      A: { value: 180, completed: true, hasResult: true },
      B: { value: 17, completed: true, hasResult: true },
      C: { value: { mass: 2, distance: 4 }, completed: 'yes', hasResult: true },
    }),
  }), () => {
    assert.deepEqual(createProgress().read(), {
      A: { value: 180, completed: true, hasResult: true },
      B: { value: 0, completed: false, hasResult: false },
      C: { value: { mass: 1, distance: 1 }, completed: false, hasResult: false },
    })
  })

  withStorage(memoryStorage({ [STORAGE_KEY]: '{' }), () => {
    assert.deepEqual(createProgress().read(), empty)
  })

  withStorage(memoryStorage({
    [STORAGE_KEY]: JSON.stringify({
      A: { value: 45, completed: true, hasResult: false },
      B: { value: 90, completed: false, hasResult: true },
      C: { value: { mass: 5, distance: 5, extra: 1 }, completed: true, hasResult: true },
    }),
  }), () => {
    assert.deepEqual(createProgress().read(), {
      A: { value: 0, completed: false, hasResult: false },
      B: { value: 90, completed: false, hasResult: true },
      C: { value: { mass: 5, distance: 5 }, completed: true, hasResult: true },
    })
  })
})

test('migrates the old tide record to station A and removes the old key', () => {
  const storage = memoryStorage({
    [LEGACY_TIDE_KEY]: JSON.stringify({ phase: 180, completed: true, hasResult: true }),
  })
  withStorage(storage, () => {
    const p = createProgress()
    assert.deepEqual(p.read(), {
      A: { value: 180, completed: true, hasResult: true },
      B: { value: 0, completed: false, hasResult: false },
      C: { value: { mass: 1, distance: 1 }, completed: false, hasResult: false },
    })
    assert.equal(storage.data.has(LEGACY_TIDE_KEY), false)
    assert.deepEqual(createProgress().read().A, { value: 180, completed: true, hasResult: true })
  })
})

test('migrates legacy records without hasResult and ignores damaged legacy records', () => {
  const storage = memoryStorage({
    [LEGACY_TIDE_KEY]: JSON.stringify({ phase: 30, completed: false }),
  })
  withStorage(storage, () => {
    assert.deepEqual(createProgress().read().A, { value: 30, completed: false, hasResult: true })
  })

  const damaged = memoryStorage({ [LEGACY_TIDE_KEY]: '{' })
  withStorage(damaged, () => {
    assert.deepEqual(createProgress().read(), empty)
    assert.equal(damaged.data.has(LEGACY_TIDE_KEY), true)
  })
})

test('reset clears memory, new storage and legacy storage', () => {
  const storage = memoryStorage({
    [LEGACY_TIDE_KEY]: JSON.stringify({ phase: 180, completed: true, hasResult: true }),
  })
  withStorage(storage, () => {
    const p = createProgress()
    p.record('B', 45, true)
    p.reset()
    assert.deepEqual(p.read(), empty)
    assert.equal(storage.data.size, 0)
    assert.deepEqual(createProgress().read(), empty)
  })
})

test('keeps the session in memory when storage is missing or failing', () => {
  withStorage(undefined, () => {
    const p = createProgress()
    p.record('A', 180, true)
    assert.equal(p.persistent, false)
    assert.equal(p.read().A.completed, true)
    p.reset()
    assert.deepEqual(p.read(), empty)
  })

  withStorage({
    getItem() { throw new Error('blocked') },
    setItem() { throw new Error('blocked') },
    removeItem() { throw new Error('blocked') },
  }, () => {
    const p = createProgress()
    p.record('B', 90, true)
    p.record('C', { mass: 2, distance: 3 }, true)
    assert.equal(p.persistent, false)
    assert.equal(p.read().B.completed, true)
    assert.deepEqual(p.read().C.value, { mass: 2, distance: 3 })
    p.reset()
    assert.deepEqual(p.read(), empty)
  })

  const storage = memoryStorage()
  storage.setItem = () => { throw new Error('full') }
  withStorage(storage, () => {
    const p = createProgress()
    p.record('A', 180, true)
    assert.equal(p.persistent, false)
    assert.deepEqual(p.read().A, { value: 180, completed: true, hasResult: true })
  })
})
