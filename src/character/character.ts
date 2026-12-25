import { Group, Mesh } from 'three'
import { createBody } from './body'
import { createHelmet } from './helmet'

export function createAquanaut() {
  const root = new Group()
  root.name = 'Aquanaut'
  const body = createBody()
  const head = createHelmet()
  root.add(body, head)
  const joints = ['ArmL', 'ArmR', 'LegL', 'LegR'].map(name => body.getObjectByName(name)!)
  const rest = joints.map(j => j.rotation.clone())
  function style(size: number, width: number, helmet: string, suit: string, wire: boolean) {
    head.scale.setScalar(size)
    body.scale.x = width
    root.traverse(obj => {
      if (!(obj instanceof Mesh)) return
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material]
      for (const mat of materials) {
        if (mat.name === 'Helmet') mat.color.set(helmet)
        if (mat.name === 'Suit') mat.color.set(suit)
        mat.wireframe = wire
      }
    })
  }
  function pose(mode: string, time: number) {
    const stride = mode === 'run' ? .66 : mode === 'walk' ? .4 : 0
    const phase = time * (mode === 'run' ? 11 : 7)
    const swing = Math.sin(phase) * stride
    const breath = mode === 'still' ? 0 : Math.sin(time * 2.6)
    root.position.y = Math.abs(swing) * .11
    head.position.y = 1.40 + .77 * head.scale.y + breath * .014
    head.rotation.set(stride * .12, breath * .06, mode === 'wave' ? -.12 : swing * .07)
    joints.forEach((joint, index) => {
      joint.rotation.copy(rest[index])
      joint.rotation.x += (index === 0 || index === 3 ? 1 : -1) * swing
      if (index < 2) joint.rotation.z += Math.sign(joint.position.x) * breath * .03
    })
    if (mode === 'wave') {
      const arm = joints.find(joint => joint.position.x < 0)!
      arm.rotation.z += Math.sign(arm.position.x) * (.62 + Math.sin(time * 7) * .25)
      arm.rotation.x -= .35
    }
  }
  pose('still', 0)
  return { root, style, pose }
}
