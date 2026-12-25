import { createKeporg } from '../../../character/keporg'
import type { StudioAsset } from '../types'

export const keporgAsset: StudioAsset = {
  id: 'keporg',
  name: 'Keporg',
  series: 'Seri Ikan &nbsp;/&nbsp; 002',
  subtitle: 'Studio Karakter',
  mark: `
    <circle cx="24" cy="24" r="24" fill="currentColor"/>
    <path fill="#e2563c" d="M9 27c0-7 6-12 15-12s15 5 15 12-7 9-15 9-15-2-15-9z"/>
    <path fill="#f3e7c9" d="M13 33c3 4 8 6 11 6s8-2 11-6c-3 2-7 3-11 3s-8-1-11-3z"/>
    <path fill="#f0a02a" d="M11 20l-5-6 3-3 6 7zm-3 9-6 3 1 4 7-2z"/>
    <path fill="#ffc94b" d="M20 9l3-5 3 5-3 3z"/>
    <path fill="#4fe0d2" d="M29 13l5-3 5 4-2 6-5 1-4-4z"/>
    <circle cx="20" cy="24" r="2.6" fill="#121a20"/>
    <circle cx="19.2" cy="23.2" r="0.9" fill="#fff"/>`,
  create() {
    const model = createKeporg()
    return {
      root: model.root,
      pose: model.pose,
      style: ({ colors, wire }) => model.style({
        body: colors.body,
        claw: colors.claw,
        plate: colors.plate,
        accent: colors.accent,
        wire,
      }),
    }
  },
  poses: [
    { id: 'still', label: 'Diam', icon: '<path d="M4 13c1-4 4-6 8-6s7 2 8 6-4 6-8 6-9-2-8-6z"/><path d="M7 8 4 4m13 4 3-4M3 18l-1 3m19-3 1 3"/><circle cx="9" cy="12" r="1"/>' },
    { id: 'walk', label: 'Jalan', icon: '<path d="M5 13c1-4 4-6 7-6s6 2 7 6-3 6-7 6-8-2-7-6z"/><path d="M6 19l-2 3m5-2-1 3m7-1v3m4-4 2 3"/>' },
    { id: 'claw', label: 'Capit', icon: '<path d="M6 20V8l4-4 4 4v6"/><path d="M14 14l3 3-2 5-4-2"/><path d="M6 20h6"/><circle cx="8" cy="10" r="1"/>' },
    { id: 'greet', label: 'Sapa', icon: '<path d="M4 14c1-4 4-6 8-6s7 2 8 6-4 6-8 6-9-2-8-6z"/><path d="M18 8V3m3 2 1-3M6 8 4 4"/><circle cx="9" cy="13" r="1"/>' },
  ],
  colors: [
    { id: 'body', label: 'Cangkang', default: '#e2563c' },
    { id: 'claw', label: 'Capit', default: '#f0a02a' },
    { id: 'plate', label: 'Perisai', default: '#f3e7c9' },
    { id: 'accent', label: 'Kristal', default: '#4fe0d2' },
  ],
  views: [
    { id: 'hero', label: '3/4', yaw: 0.62, elevation: 0.24, icon: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>' },
    { id: 'front', label: 'Depan', yaw: 0, elevation: 0.1 },
    { id: 'side', label: 'Samping', yaw: Math.PI / 2, elevation: 0.1 },
    { id: 'back', label: 'Belakang', yaw: Math.PI, elevation: 0.1 },
  ],
  shadow: 'pool',
  fit: { target: [-0.08, 1.05, 0.08], span: 3.45, aspectSpan: 3.8 },
  filename: 'keporg',
  stillPose: 'still',
  initialPose: 'still',
}
