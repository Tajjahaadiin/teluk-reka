import { RECIPES, render, type Recipe, type SoundName } from './bank.ts'
import { INSTRUMENTS, isHeld, notesOf, renderNote, takesOf } from './instruments.ts'
import type { Stock } from './mixer.ts'
import { hall, RATE, seeded } from './synth.ts'

/**
 * The workshop. It runs in a worker of its own, renders every sound once while
 * the game loads, hands them over and closes.
 */

const port = self as unknown as {
  postMessage(message: Stock, transfer: Transferable[]): void
  close(): void
}

function deliver(stock: Stock) {
  port.postMessage(stock, stock.sides.map(side => side.buffer))
}

// The court and the title are heard first, then the duel.
deliver({ name: 'hall', take: 0, rate: RATE, sides: hall(seeded(7)), echo: 0 })

const sounds = Object.keys(RECIPES) as SoundName[]
const early = new Set<string>(['uiMove', 'uiPick', 'uiBack', 'uiOpen', 'uiDeny', 'sea', 'wind'])

function sound(name: SoundName) {
  const recipe: Recipe = RECIPES[name]
  for (let take = 0; take < (recipe.takes ?? 1); take += 1) {
    deliver({ name, take, ...render(name, take), echo: recipe.echo })
  }
}

sounds.filter(name => early.has(name)).forEach(sound)
for (const name of [...INSTRUMENTS].sort((a, b) => Number(b === 'harp') - Number(a === 'harp'))) {
  for (let take = 0; take < takesOf(name); take += 1) {
    deliver({ name, take, ...renderNote(name, take), echo: 0, midi: notesOf(name)?.[take], held: isHeld(name) })
  }
}
sounds.filter(name => !early.has(name)).forEach(sound)
port.close()
