import { createDroid } from '../../../character/droid'
import type { StudioAsset } from '../types'

export const droidAsset: StudioAsset = {
  id: 'droid',
  name: 'Droid',
  series: 'Seri Karakter &nbsp;/&nbsp; 004',
  subtitle: 'Studio Karakter',
  mark: `
    <circle cx="24" cy="24" r="24" fill="currentColor"/>
    <line x1="24" y1="9" x2="24" y2="14" stroke="#4f5b66" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="24" cy="8" r="2.6" fill="#f0b849"/>
    <path fill="#eb7662" d="M20.5 14a3.5 3.2 0 0 1 7 0z"/>
    <circle cx="24" cy="26" r="13" fill="#f2ebd9"/>
    <path fill="#52b2b0" d="M18 14.4a13 13 0 0 1 12 0v3.2H18zM19 36.2h10a13 13 0 0 1-10 0z"/>
    <circle cx="10.8" cy="26" r="2.6" fill="#52b2b0" stroke="#f0b849" stroke-width="1.4"/>
    <circle cx="37.2" cy="26" r="2.6" fill="#52b2b0" stroke="#f0b849" stroke-width="1.4"/>
    <rect x="14" y="19" width="20" height="13" rx="5.5" fill="#18384a" stroke="#52b2b0" stroke-width="2.2"/>
    <path fill="none" stroke="#5cf2f2" stroke-width="2.2" stroke-linecap="round" d="M17.5 26q2-3.2 4 0M26.5 26q2-3.2 4 0"/>`,
  create() {
    const model = createDroid()
    return {
      root: model.root,
      pose: model.pose,
      style: ({ colors, wire }) => model.style({
        body: colors.body,
        trim: colors.trim,
        accent: colors.accent,
        glow: colors.glow,
        wire,
      }),
    }
  },
  poses: [
    { id: 'still', label: 'Diam', icon: '<circle cx="12" cy="12" r="6"/><path d="M12 3v3M8 10.5q1.5-2 3 0m2 0q1.5-2 3 0M10 21h4"/>' },
    { id: 'scan', label: 'Pindai', icon: '<circle cx="12" cy="12" r="6"/><path d="M12 3v3M4 12h2m12 0h2M8.5 11q1.5-2 3 0m2 0q1.5-2 3 0"/>' },
    { id: 'happy', label: 'Ceria', icon: '<circle cx="12" cy="13" r="5.5"/><path d="M12 4v3.5M4 10l2.5 2M20 10l-2.5 2M9 12q1.2-2 2.4 0m2.2 0q1.2-2 2.4 0"/>' },
    { id: 'boost', label: 'Laju', icon: '<circle cx="13" cy="11" r="5.5"/><path d="M14 3l-1 2.5M3 10h4M2 14h5M9 19h5l-2 2"/>' },
  ],
  colors: [
    { id: 'body', label: 'Badan', default: '#f2ebd9' },
    { id: 'trim', label: 'Panel', default: '#52b2b0' },
    { id: 'accent', label: 'Aksen', default: '#eb7662' },
    { id: 'glow', label: 'Energi', default: '#5cf2f2' },
  ],
  views: [
    { id: 'hero', label: '3/4', yaw: 0.7, elevation: 0.1, icon: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>' },
    { id: 'front', label: 'Depan', yaw: 0, elevation: 0.045 },
    { id: 'side', label: 'Samping', yaw: Math.PI / 2, elevation: 0.045 },
    { id: 'back', label: 'Belakang', yaw: Math.PI, elevation: 0.045 },
  ],
  shadow: 'pool',
  fit: { target: [0, 1.28, 0], span: 2.95, aspectSpan: 2.35 },
  filename: 'droid',
  stillPose: 'still',
  initialPose: 'still',
}
