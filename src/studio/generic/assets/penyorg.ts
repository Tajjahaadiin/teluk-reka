import { createPenyorg } from '../../../character/penyorg'
import type { StudioAsset } from '../types'

export const penyorgAsset: StudioAsset = {
  id: 'penyorg',
  name: 'Penyorg',
  series: 'Seri Ikan &nbsp;/&nbsp; 004',
  subtitle: 'Studio Karakter',
  mark: `
    <circle cx="24" cy="24" r="24" fill="currentColor"/>
    <path fill="#2f8f86" d="M14 12h20c3 0 5 2 5 5v8c0 6-5 11-15 11S9 31 9 25v-8c0-3 2-5 5-5z"/>
    <path fill="#e9e0c6" d="M15 13h18c2 0 3 1 3 3v3H12v-3c0-2 1-3 3-3z"/>
    <path fill="#1f6066" d="M12 22h24v3c0 5-4 9-12 9s-12-4-12-9z"/>
    <path fill="none" stroke="#5ff0e0" stroke-width="1.8" d="M12 21h24M20 13v8m8-8v8"/>
    <path fill="#93d6a4" d="M9 30c-4 1-6 4-6 7h8c1-3 1-5 1-7z"/>
    <path fill="#93d6a4" d="M37 13c3-3 8-4 11-2 0 4-2 7-6 8z"/>
    <circle cx="42" cy="14" r="3.4" fill="#5ff0e0" stroke="#c9a24a" stroke-width="1.8"/>
    <circle cx="42" cy="14" r="1.2" fill="#16242c"/>`,
  create() {
    const model = createPenyorg()
    return {
      root: model.root,
      pose: model.pose,
      style: ({ colors, wire }) => model.style({
        shell: colors.shell,
        plate: colors.plate,
        skin: colors.skin,
        accent: colors.accent,
        wire,
      }),
    }
  },
  poses: [
    { id: 'still', label: 'Diam', icon: '<ellipse cx="12" cy="15" rx="8" ry="5"/><path d="M4 13c-2 1-3 3-3 5h3M20 13c2 1 3 3 3 5h-3"/><circle cx="16" cy="10" r="2.4"/><circle cx="17" cy="10" r="0.9"/>' },
    { id: 'swim', label: 'Renang', icon: '<ellipse cx="12" cy="14" rx="7" ry="4.5"/><path d="M5 11 1 6l1 6-1 6 4-5m11-2 4-5-1 5 1 5-4-4"/><circle cx="17" cy="9" r="2.2"/>' },
    { id: 'dash', label: 'Laju', icon: '<ellipse cx="13" cy="14" rx="7" ry="4"/><path d="M6 10 2 4l1 5-1 6 4-4m13-1 5-6-1 6 1 5-5-4"/><path d="M1 12h3M1 17h3"/><circle cx="18" cy="9" r="2"/>' },
    { id: 'greet', label: 'Sapa', icon: '<ellipse cx="11" cy="15" rx="7" ry="5"/><path d="M18 12c3-2 4-6 2-9"/><circle cx="21" cy="9" r="2.4"/><path d="M5 13c-2 2-3 4-2 6"/>' },
  ],
  colors: [
    { id: 'shell', label: 'Cangkang', default: '#4b9e96' },
    { id: 'plate', label: 'Panel', default: '#e8dfc5' },
    { id: 'skin', label: 'Kulit', default: '#8fd4a4' },
    { id: 'accent', label: 'Cahaya', default: '#5ef2e6' },
  ],
  views: [
    { id: 'hero', label: '3/4', yaw: 0.9, elevation: 0.16, icon: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>' },
    { id: 'front', label: 'Depan', yaw: 0, elevation: 0.07 },
    { id: 'side', label: 'Samping', yaw: Math.PI / 2, elevation: 0.07 },
    { id: 'back', label: 'Belakang', yaw: Math.PI, elevation: 0.07 },
  ],
  shadow: 'pool',
  fit: { target: [0, 1.0, 0.05], span: 3.5, aspectSpan: 4.4 },
  filename: 'penyorg',
  stillPose: 'still',
  initialPose: 'swim',
}
