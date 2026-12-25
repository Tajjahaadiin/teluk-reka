import { createSemakPakis } from '../../../character/semak-pakis'
import type { StudioAsset } from '../types'

export const semakPakisAsset: StudioAsset = {
  id: 'semak-pakis',
  name: 'Semak Pakis',
  series: 'Seri Alam &nbsp;/&nbsp; 005',
  subtitle: 'Studio Alam',
  mark: `
    <circle cx="24" cy="24" r="24" fill="currentColor"/>
    <path fill="#dcc08a" d="M6 33c3-4 10-6 18-6s15 2 18 6c-3 4-10 6-18 6s-15-2-18-6z"/>
    <path fill="#b2925f" d="M8 35c4 3 10 5 16 5s13-2 16-4c-4 3-10 5-16 5s-12-2-16-6z"/>
    <path fill="#8a9240" d="M11 34c-1-8 1-14 3-18l3 1c-1 6-2 12-2 17zm5 0c0-8 2-13 5-16l3 2c-3 4-4 9-4 14zm-8-2c-1-6 0-11 1-14l2 1c-1 4-1 8-1 13z"/>
    <path fill="#aaae4b" d="M14 34c0-9 2-15 5-19l2 1c-2 5-3 11-3 18zm6-1c1-7 3-12 6-15l2 2c-2 3-4 7-4 13z"/>
    <path fill="#467233" d="M32 33c-4-1-8-3-11-7l2-2c3 3 6 5 10 6zm1-1c3-3 6-7 7-11l-3-1c-1 4-3 8-6 10zm-1-2c-4-4-6-8-7-12l3-1c1 4 3 8 6 11z"/>
    <path fill="#639338" d="M31 33c-5-2-8-5-10-9l3-1c2 4 5 6 9 7zm2-1c3-4 5-8 5-12l-3-1c0 4-2 8-4 11zm-1-2c-3-4-5-9-5-13l3-1c0 5 1 9 4 12z"/>
    <path fill="#7fae3f" d="M30 32c-4-3-6-7-7-11l3-1c1 4 3 8 6 10zm3-2c2-4 3-8 3-12l-3-1c0 4-1 8-3 11zm-2-2c-2-4-3-8-2-12l3 1c0 4 0 8 2 11z"/>
    <path fill="#e24b45" d="M14 30l1-4 3 1-1 4zm3-2 1-4 3 1-1 4zm-1 0-2-3 3-2 2 3zm1-1 3-2 1 3-3 2z"/>
    <path fill="#e24b45" d="M29 28l1-4 3 1-1 4zm3-2 1-4 3 1-1 4zm-1 0-2-3 3-2 2 3zm1-1 3-2 1 3-3 2z"/>
    <path fill="#b0aca0" d="M20 35l2-2 3 1 1 2-3 1zm8 0 2-2 2 1-1 2z"/>
    <path fill="#75512f" d="M27 32l-2 2 2 1 2-2zm4-1 2 2-2 1-2-2z"/>`,
  create() {
    const model = createSemakPakis()
    return {
      root: model.root,
      pose: model.pose,
      style: ({ colors, wire }) => model.style({
        leaf: colors.leaf,
        leafDark: colors.leafDark,
        grass: colors.grass,
        soil: colors.soil,
        flower: colors.flower,
        wire,
      }),
    }
  },
  poses: [
    { id: 'still', label: 'Diam', icon: '<path d="M4 20c1-2 5-3 9-3s8 1 9 3-5 3-9 3-10-1-9-3z"/><path d="M12 18V8m0 4c-3-2-5-5-5-8 3 1 5 4 5 7zm0 0c0-3 2-6 5-7 0 3-2 6-5 7z"/><path d="M7 18c-1-4 0-8 1-10l2 1-1 9z"/>' },
    { id: 'angin', label: 'Angin', icon: '<path d="M3 8c4-2 8 2 12 0s6-2 6 1M4 13c4-2 8 2 12 0s5-1 5 1"/><path d="M5 20c1-2 5-3 9-3s8 1 9 3-5 3-9 3-10-1-9-3z"/><path d="M11 18c1-4 1-8 3-11 2 2 3 6 2 10-2-2-4-2-5 1zm7-1c2-3 4-5 7-6-1 3-3 5-5 7-1-1-2-1-2-1z"/>' },
    { id: 'mekar', label: 'Mekar', icon: '<path d="M4 21c1-2 5-3 9-3s8 1 9 3-5 3-9 3-10-1-9-3z"/><path d="M11 19V9m0 3c-3-2-5-4-5-7 3 1 5 3 5 6zm0 0c0-3 2-6 5-7 0 3-2 6-5 7z"/><circle cx="8" cy="9" r="2"/><path d="M8 7c0-2 1-3 2-3s1 2-1 3m0 3c-2 0-3 1-3 2s2 1 3-1m1 1c2 0 3 0 3-1s-2-1-3 0m-1 0c0 2 0 3 1 3s1-2 0-3"/><circle cx="18" cy="11" r="1.6"/><path d="M18 9c0-1 1-3 2-2s0 2-1 3m-1 3c-1 0-3 0-2-1s2-1 3 0m1 1c1 0 3 0 2-1s-2-1-3 0"/><circle cx="15" cy="17" r="1.2"/>' },
  ],
  colors: [
    { id: 'leaf', label: 'Pakis', default: '#6db843' },
    { id: 'leafDark', label: 'Pakis Tua', default: '#4b9135' },
    { id: 'grass', label: 'Rumput', default: '#a8a044' },
    { id: 'soil', label: 'Pasir', default: '#e6cc9c' },
    { id: 'flower', label: 'Bunga', default: '#d9483b' },
  ],
  views: [
    { id: 'hero', label: '3/4', yaw: 0.62, elevation: 0.28, icon: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>' },
    { id: 'front', label: 'Depan', yaw: 0, elevation: 0.14 },
    { id: 'side', label: 'Samping', yaw: Math.PI / 2, elevation: 0.14 },
    { id: 'back', label: 'Belakang', yaw: Math.PI, elevation: 0.14 },
  ],
  shadow: 'feet',
  fit: { target: [0.02, 0.78, 0.04], span: 2.35, aspectSpan: 3.6 },
  filename: 'semak-pakis',
  stillPose: 'still',
  initialPose: 'still',
}
