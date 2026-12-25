import { createBatu } from '../../../character/batu'
import type { StudioAsset } from '../types'

export const batuAsset: StudioAsset = {
  id: 'batu',
  name: 'Batu Karang',
  series: 'Seri Alam &nbsp;/&nbsp; 001',
  subtitle: 'Studio Alam',
  mark: `
    <circle cx="24" cy="24" r="24" fill="currentColor"/>
    <path fill="#8f979b" d="M8 34l3-12 8-9 8 3 4 8 8-2 5 7-3 7-14 2-11-2z"/>
    <path fill="#737b80" d="M19 13l8 3 4 8-6 6-7-2-3-9z"/>
    <path fill="#dd6350" d="M10 31l1-8-3-4 3-1 2 4 3-6 3 1-3 6 4-1 1 3-4 2-1 6z"/>
    <path fill="#ee8a5f" d="M29 37l1-6 4-3 2 2-3 3-1 5z"/>
    <path fill="#ac8459" d="M24 39l15-4 1 3-15 5z"/>
    <path fill="#87643f" d="M26 35l8-5 2 2-8 5z"/>
    <path fill="#9ca2a4" d="M14 40l3-4 4 1 1 4-5 1z"/>`,
  create() {
    const model = createBatu()
    return {
      root: model.root,
      pose: model.pose,
      style: ({ colors, wire }) => model.style({
        rock: colors.rock,
        rockDark: colors.rockDark,
        coral: colors.coral,
        wood: colors.wood,
        wire,
      }),
    }
  },
  poses: [
    { id: 'still', label: 'Diam', icon: '<path d="M4 19l3-9 7-4 7 5 2 7-4 4H8z"/><path d="M17 14l2-6 3 5-2 3z"/>' },
    { id: 'angin', label: 'Angin', icon: '<path d="M3 10c4-2 8 2 12 0s7-2 8 1M4 15c4-2 8 2 12 0s7-2 7 1M6 20c3-1 6 1 10 0"/><path d="M10 19l4-3 4 3-4 2z"/>' },
    { id: 'getar', label: 'Getar', icon: '<path d="M9 18l2-8 6-3 6 4 2 6-4 4H12z"/><path d="M3 8l2 2-2 3m3-6 2 2-2 3m16-3 2 3-2 3m5-5 2 2-2 3M7 22l2 2m10-2 2 2"/>' },
  ],
  colors: [
    { id: 'rock', label: 'Batu', default: '#7d878d' },
    { id: 'rockDark', label: 'Batu Tua', default: '#646e74' },
    { id: 'coral', label: 'Karang', default: '#dd6350' },
    { id: 'wood', label: 'Kayu Apung', default: '#9e764b' },
  ],
  views: [
    { id: 'hero', label: '3/4', yaw: 0.62, elevation: 0.24, icon: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>' },
    { id: 'front', label: 'Depan', yaw: 0, elevation: 0.1 },
    { id: 'side', label: 'Samping', yaw: Math.PI / 2, elevation: 0.1 },
    { id: 'back', label: 'Belakang', yaw: Math.PI, elevation: 0.1 },
  ],
  shadow: 'feet',
  fit: { target: [0.1, 1.0, 0.12], span: 3.2, aspectSpan: 4.3 },
  filename: 'batu',
  stillPose: 'still',
  initialPose: 'still',
}
