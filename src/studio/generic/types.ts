import type * as THREE from 'three'

export interface StudioPose {
  id: string
  label: string
  /** Inner SVG markup for the pose button. */
  icon: string
}

export interface StudioColor {
  id: string
  label: string
  default: string
}

export interface StudioSlider {
  id: string
  label: string
  min: number
  max: number
  step?: number
  default: number
}

export interface StudioView {
  id: string
  label: string
  yaw: number
  elevation: number
  icon?: string
}

export interface StudioStyle {
  colors: Record<string, string>
  sliders: Record<string, number>
  wire: boolean
}

export interface StudioModel {
  root: THREE.Object3D
  pose(mode: string, time: number): void
  style(options: StudioStyle): void
}

export interface StudioAsset {
  id: string
  /** Title shown in the identity block. */
  name: string
  /** Series line, e.g. "Seri Ikan / 001". */
  series: string
  /** Header suffix, e.g. "Studio Karakter". */
  subtitle: string
  /** Inner SVG markup of the 48×48 brand mark. */
  mark: string
  create(): StudioModel
  poses: StudioPose[]
  colors: StudioColor[]
  sliders?: StudioSlider[]
  views: StudioView[]
  shadow: 'pool' | 'feet'
  /** Camera framing: look-at target, vertical span and minimum aspect span. */
  fit: { target: [number, number, number]; span: number; aspectSpan: number }
  /** Base filename for PNG and GLB exports. */
  filename: string
  /** Pose used when reduced motion is requested. Defaults to "still". */
  stillPose?: string
  /** Pose used on first load. Defaults to the first pose. */
  initialPose?: string
}
