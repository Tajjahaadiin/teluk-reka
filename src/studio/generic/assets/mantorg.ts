import { createMantorg } from '../../../character/mantorg'
import type { StudioAsset } from '../types'

export const mantorgAsset: StudioAsset = {
  id: 'mantorg',
  name: 'Mantorg',
  series: 'Seri Ikan &nbsp;/&nbsp; 006',
  subtitle: 'Studio Karakter',
  mark: `
    <circle cx="24" cy="24" r="24" fill="currentColor"/>
    <path fill="#2d3f52" d="M24 16c5 0 8 3 8 7 0 2-1 4-3 5l-5 4-5-4c-2-1-3-3-3-5 0-4 3-7 8-7z"/>
    <path fill="#2d3f52" d="M16 19 4 13l6 9zM32 19l12-6-6 9z"/>
    <path fill="#4fb5ab" d="M6 14l7 4-3 3zM42 14l-7 4 3 3z"/>
    <path fill="#f1e3c6" d="M20 27h8l-4 5z"/>
    <path fill="#f2b33c" d="M17 11l3 3-3 1zm14 0-3 3 3 1z"/>
    <path fill="#5fe6e0" d="M22 9l2-4 2 4z"/>
    <circle cx="21" cy="20" r="1.8" fill="#5fe6e0"/>
    <circle cx="27" cy="20" r="1.8" fill="#5fe6e0"/>`,
  create() {
    const model = createMantorg()
    return {
      root: model.root,
      pose: model.pose,
      style: ({ colors, wire }) => model.style({
        body: colors.body,
        wing: colors.wing,
        engine: colors.engine,
        accent: colors.accent,
        wire,
      }),
    }
  },
  poses: [
    { id: 'still', label: 'Diam', icon: '<path d="M3 12c3-4 7-5 11-5s7 2 7 5-4 4-7 4-9-1-11-4z"/><path d="M12 9l2-4 2 4"/>' },
    { id: 'swim', label: 'Renang', icon: '<path d="M2 13c4-5 8-6 12-6s7 2 7 6-4 5-7 5-8-1-12-5z"/><path d="M5 6l4 3m10 0 4-3"/>' },
    { id: 'dash', label: 'Laju', icon: '<path d="M2 12c4-5 8-6 12-6s7 2 7 6-4 5-7 5-8-1-12-5z"/><path d="M3 5h4M1 19h4m12-8 4-3"/>' },
    { id: 'greet', label: 'Sapa', icon: '<path d="M4 13c3-4 7-5 11-5s7 2 7 5-4 4-7 4-9-1-11-4z"/><path d="M18 8V3m3 2 1-3"/>' },
  ],
  colors: [
    { id: 'body', label: 'Badan', default: '#344e60' },
    { id: 'wing', label: 'Panel', default: '#ebe3cd' },
    { id: 'engine', label: 'Mesin', default: '#ebb347' },
    { id: 'accent', label: 'Cahaya', default: '#5ef2f2' },
  ],
  views: [
    { id: 'hero', label: '3/4', yaw: 0.9, elevation: 0.2, icon: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>' },
    { id: 'front', label: 'Depan', yaw: 0, elevation: 0.1 },
    { id: 'side', label: 'Samping', yaw: Math.PI / 2, elevation: 0.1 },
    { id: 'back', label: 'Belakang', yaw: Math.PI, elevation: 0.1 },
  ],
  shadow: 'pool',
  fit: { target: [0, 1.38, -0.15], span: 4.5, aspectSpan: 4.6 },
  filename: 'mantorg',
  stillPose: 'still',
  initialPose: 'swim',
}
