import { createKapten } from '../../../character/kapten'
import type { StudioAsset } from '../types'

export const kaptenAsset: StudioAsset = {
  id: 'kapten',
  name: 'Kapten Pelabuhan',
  series: 'Seri Karakter &nbsp;/&nbsp; 002',
  subtitle: 'Studio Karakter',
  mark: `
    <circle cx="24" cy="24" r="24" fill="currentColor"/>
    <circle cx="24" cy="27" r="13.5" fill="#fdc8a2"/>
    <path fill="#7e756e" d="M10 25c0-4 2-7 5-8h18c3 1 5 4 5 8-1.5-2-3.5-2.5-5-1V20H15v4c-1.5-1.5-3.5-1-5 1z"/>
    <path fill="#3b5a78" d="M9 17c1-7 7-11 15-11s14 4 15 11H9z"/>
    <rect x="10" y="16" width="28" height="3.5" rx="1.5" fill="#293e54"/>
    <path fill="#293e54" d="M11 19.5q13 4 26 0-13 5.5-26 0z"/>
    <path fill="none" stroke="#f0c040" stroke-width="1.8" stroke-linecap="round" d="M11.5 18.5q12.5 3.2 25 0"/>
    <path fill="#f0c040" d="M24 8.5l4 1.5v3.5c0 2-1.8 3.5-4 4.2-2.2-.7-4-2.2-4-4.2V10l4-1.5z"/>
    <circle cx="18.5" cy="26" r="1.7" fill="#2a1e1a"/><circle cx="29.5" cy="26" r="1.7" fill="#2a1e1a"/>
    <ellipse cx="24" cy="28.8" rx="2.6" ry="1.9" fill="#f29b82"/>
    <path fill="#4a3730" d="M24 30.5c-2.8 0-4.2 1.8-6.4 1.6-1.2-.1-2-.9-2.2-1.7.7 1.9 2.4 3.1 4.5 2.9 1.9-.2 3.1-1.3 4.1-1.3s2.2 1.1 4.1 1.3c2.1.2 3.8-1 4.5-2.9-.2.8-1 1.6-2.2 1.7-2.2.2-3.6-1.6-6.4-1.6z"/>`,
  create() {
    const model = createKapten()
    return {
      root: model.root,
      pose: model.pose,
      style: ({ colors, wire }) => model.style({
        coat: colors.coat,
        cap: colors.cap,
        trim: colors.trim,
        boots: colors.boots,
        wire,
      }),
    }
  },
  poses: [
    { id: 'still', label: 'Diam', icon: '<circle cx="12" cy="5" r="2.2"/><path d="M8 10h8l1 6H7zM9 16v5m6-5v5"/>' },
    { id: 'salute', label: 'Hormat', icon: '<circle cx="12" cy="5.5" r="2.2"/><path d="M8 10h8l1 6H7zM9 16v5m6-5v5M8 10l-3-2 2-3"/>' },
    { id: 'walk', label: 'Jalan', icon: '<circle cx="12" cy="4.5" r="2"/><path d="M9 9l5-1 2 5-2 4M9 9l-2 6m7 2-3 4m4-4 3 4"/>' },
    { id: 'wave', label: 'Lambai', icon: '<circle cx="10" cy="5" r="2.2"/><path d="M6 10h7l1 6H6zM8 16v5m4-5v5M14 11l4-5m-1 0 2 1"/>' },
  ],
  colors: [
    { id: 'coat', label: 'Jas Hujan', default: '#f5c542' },
    { id: 'cap', label: 'Topi', default: '#3b5a78' },
    { id: 'trim', label: 'Lis', default: '#eb7562' },
    { id: 'boots', label: 'Sepatu Bot', default: '#3f4f63' },
  ],
  views: [
    { id: 'hero', label: '3/4', yaw: 0.7, elevation: 0.1, icon: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>' },
    { id: 'front', label: 'Depan', yaw: 0, elevation: 0.045 },
    { id: 'side', label: 'Samping', yaw: Math.PI / 2, elevation: 0.045 },
    { id: 'back', label: 'Belakang', yaw: Math.PI, elevation: 0.045 },
  ],
  shadow: 'feet',
  fit: { target: [0, 1.32, 0], span: 3.3, aspectSpan: 2.4 },
  filename: 'kapten',
  stillPose: 'still',
  initialPose: 'still',
}
