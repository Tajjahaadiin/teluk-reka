import { createFlowerTree } from '../../../character/flower-tree'
import type { StudioAsset } from '../types'

export const flowerTreeAsset: StudioAsset = {
  id: 'flower-tree',
  name: 'Pohon Bunga',
  series: 'Seri Alam &nbsp;/&nbsp; 002',
  subtitle: 'Studio Alam',
  mark: `
    <circle cx="24" cy="24" r="24" fill="currentColor"/>
    <path fill="#8a5a35" d="M21 44l1-14-4-5 3-2 4 3 3-4 3 3-3 5 1 14z"/>
    <path fill="#6aa03c" d="M10 21c0-6 5-10 11-9 2-4 8-5 12-1 5 0 8 5 6 10-3 4-8 4-11 3-4 3-9 4-13 2-3 0-5-2-5-5z"/>
    <path fill="#8cbb4a" d="M14 15c2-4 6-5 9-3 1-3 5-4 7-1 2 1 2 4 0 5-3 2-6 1-8 0-2 2-5 2-8-1z"/>
    <path fill="#4d8034" d="M12 27c3 2 7 1 9-1 3 2 8 1 10-2-1 5-6 8-10 7-4 2-8 0-9-4z"/>
    <path fill="#f4776d" d="M16 22c1-2 4-2 5 0 1-2 4-2 5 0 1 2-1 4-3 4 0 2-2 4-4 3s-3-3-2-5c-1 0-2-1-1-2z"/>
    <circle cx="21" cy="24" r="1.4" fill="#f3ca46"/>
    <path fill="#f4776d" d="M32 20c1-1 3-1 4 0 1-1 3-1 4 0 0 2-1 3-3 3 0 1-1 3-3 2s-2-3-1-4z"/>
    <circle cx="36" cy="22" r="1" fill="#f3ca46"/>`,
  create() {
    const model = createFlowerTree()
    return {
      root: model.root,
      pose: model.pose,
      style: ({ colors, wire }) => model.style({
        leaf: colors.leaf,
        leafDark: colors.leafDark,
        trunk: colors.trunk,
        flower: colors.flower,
        wire,
      }),
    }
  },
  poses: [
    { id: 'still', label: 'Diam', icon: '<path d="M12 21v-7m0 0c-4 0-6-3-6-6 3 0 6 2 6 6zm0 0c0-4 2-7 6-8 0 4-2 7-6 8z"/><circle cx="8" cy="12" r="1.6"/><circle cx="16" cy="10" r="1.6"/>' },
    { id: 'angin', label: 'Angin', icon: '<path d="M3 9c4-2 8 2 12 0s6-2 6 1M4 14c4-2 8 2 12 0s5-1 5 1M6 19c3-1 6 1 10 0"/><path d="M11 21v-6m0 0c-3 0-5-2-5-4 3 0 5 1 5 4zm0 0c0-3 2-5 5-5 0 3-2 5-5 5z"/>' },
    { id: 'mekar', label: 'Mekar', icon: '<circle cx="12" cy="12" r="2"/><path d="M12 10c0-3 1-5 3-5s2 4-1 5m-4 0c-2-2-4-2-4 0s2 3 4 2m4 0c3 1 5 3 3 5s-4-2-3-5m-4 2c1 2 1 5-1 5s-2-4 1-5m2-2c-1 3-3 5-5 3s2-4 5-3"/><circle cx="6" cy="6" r="1"/><circle cx="18" cy="6" r="1"/><circle cx="18" cy="18" r="1"/><circle cx="6" cy="18" r="1"/>' },
  ],
  colors: [
    { id: 'leaf', label: 'Daun', default: '#7cc252' },
    { id: 'leafDark', label: 'Daun Tua', default: '#3b6e2c' },
    { id: 'trunk', label: 'Batang', default: '#8c5e3c' },
    { id: 'flower', label: 'Bunga', default: '#e65c52' },
  ],
  views: [
    { id: 'hero', label: '3/4', yaw: 0.62, elevation: 0.24, icon: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>' },
    { id: 'front', label: 'Depan', yaw: 0, elevation: 0.1 },
    { id: 'side', label: 'Samping', yaw: Math.PI / 2, elevation: 0.1 },
    { id: 'back', label: 'Belakang', yaw: Math.PI, elevation: 0.1 },
  ],
  shadow: 'feet',
  fit: { target: [0, 1.68, 0.08], span: 3.75, aspectSpan: 4.5 },
  filename: 'flower-tree',
  stillPose: 'still',
  initialPose: 'still',
}
