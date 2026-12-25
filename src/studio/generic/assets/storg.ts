import { createStorg } from '../../../character/storg'
import type { StudioAsset } from '../types'

export const storgAsset: StudioAsset = {
  id: 'storg',
  name: 'Storg',
  series: 'Seri Ikan &nbsp;/&nbsp; 007',
  subtitle: 'Studio Karakter',
  mark: `
    <circle cx="24" cy="24" r="24" fill="currentColor"/>
    <path fill="#ee6a4c" d="M24 5l4 11 11-4-4 11 6 6-12 1-5 10-5-10-12-1 6-6-4-11 11 4z"/>
    <path fill="#f3e7c9" d="M24 15l4 4-1 5-3 3-3-3-1-5z"/>
    <circle cx="24" cy="23" r="4" fill="#4fe0d2"/>
    <circle cx="24" cy="23" r="2" fill="#b6fff6"/>
    <path fill="#2c3a4a" d="M11 36l-4 4 2 2 4-4z"/>
    <circle cx="8" cy="41" r="2.4" fill="#f0a02a"/>`,
  create() {
    const model = createStorg()
    return {
      root: model.root,
      pose: model.pose,
      style: ({ colors, wire }) => model.style({
        body: colors.body,
        plate: colors.plate,
        cannon: colors.cannon,
        accent: colors.accent,
        wire,
      }),
    }
  },
  poses: [
    { id: 'still', label: 'Diam', icon: '<path d="M12 3l3 7 7-2-2 7 5 4-7 1-3 6-3-6-7-1 5-4-2-7 7 2z"/>' },
    { id: 'walk', label: 'Jalan', icon: '<path d="M12 4l3 6 6-2-2 6 4 3-6 1-2 5-3-5-6-1 4-3-2-6 6 2z"/>' },
    { id: 'fire', label: 'Tembak', icon: '<path d="M4 16l8-4 4 3-2 4-6-1z"/><path d="M14 12l6-6m0 0 1 4m-1-4-4 1"/>' },
    { id: 'greet', label: 'Sapa', icon: '<path d="M12 5l3 6 6-2-2 6 4 3-6 1-2 4-3-4-6-1 4-3-2-6 6 2z"/><path d="M20 4V1m2 2 1-2"/>' },
  ],
  colors: [
    { id: 'body', label: 'Koral', default: '#ee6a4c' },
    { id: 'plate', label: 'Perisai', default: '#f3e7c9' },
    { id: 'cannon', label: 'Meriam', default: '#2c3a4a' },
    { id: 'accent', label: 'Reaktor', default: '#4fe0d2' },
  ],
  views: [
    { id: 'hero', label: '3/4', yaw: 0.6, elevation: 0.55, icon: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>' },
    { id: 'front', label: 'Depan', yaw: 0, elevation: 0.5 },
    { id: 'side', label: 'Samping', yaw: Math.PI / 2, elevation: 0.5 },
    { id: 'back', label: 'Belakang', yaw: Math.PI, elevation: 0.5 },
  ],
  shadow: 'pool',
  fit: { target: [0, 1.4, 0], span: 4.3, aspectSpan: 3.8 },
  filename: 'storg',
  stillPose: 'still',
  initialPose: 'still',
}
