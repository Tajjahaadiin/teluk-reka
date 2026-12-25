import { mountStudio } from './studio'
import type { StudioAsset } from './types'

// Every file in ./assets exports one StudioAsset; adding an asset needs no edit here.
const modules = import.meta.glob<Record<string, unknown>>('./assets/*.ts', { eager: true })

const assets: Record<string, StudioAsset> = {}
for (const mod of Object.values(modules)) {
  for (const value of Object.values(mod)) {
    if (value && typeof value === 'object' && 'id' in value && 'create' in value) {
      const asset = value as StudioAsset
      assets[asset.id] = asset
    }
  }
}

const first = assets.badorg ?? Object.values(assets)[0]
if (!first) throw new Error('Belum ada aset studio.')
mountStudio({ asset: first, assets })
