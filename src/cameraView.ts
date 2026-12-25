import * as THREE from 'three'
import { stops, type Point, type Station } from './sceneNavigation'

export function skyDome() {
  return new THREE.Mesh(new THREE.SphereGeometry(140, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, toneMapped: false,
    vertexShader: `varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `varying vec3 direction;
      void main() {
        vec3 d = normalize(direction);
        vec3 sky = mix(vec3(.68,.91,.94), vec3(.085,.52,.88), smoothstep(.0,.54,d.y));
        float light = max(dot(d,normalize(vec3(-.75,.32,-.8))),0.);
        gl_FragColor = vec4(sky + vec3(.48,.26,.09)*pow(light,12.),1.);
        #include <colorspace_fragment>
      }`,
  }))
}

const names = { A: 'Mesin Pasang', B: 'Menara Sinyal', C: 'Derek Muatan' }
function badge(id: Station) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#073f4b'
  ctx.strokeStyle = '#fff5d9'
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.roundRect(8, 6, 496, 94, 47)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#ffcb55'
  ctx.beginPath()
  ctx.arc(57, 53, 16, 0, 2 * Math.PI)
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(235, 97)
  ctx.lineTo(277, 97)
  ctx.lineTo(256, 126)
  ctx.fill()
  ctx.fillStyle = '#fff9ea'
  ctx.font = 'bold 51px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(names[id], 279, 70, 387)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, depthWrite: false, toneMapped: false, fog: false }))
  sprite.renderOrder = 100
  return sprite
}

export function stationView(root: THREE.Group, camera: THREE.PerspectiveCamera) {
  // The landmark groups are the three sites in station order. Work in their
  // local frames so a rotated deck doesn't cut away its neighbours.
  root.updateMatrixWorld(true)
  const sites = stops.map(({ id }, i) => {
    const group = root.children[i]
    const inverse = group.matrixWorld.clone().invert()
    const bounds = new THREE.Box3().setFromObject(group)
    const marker = badge(id)
    marker.position.copy(group.position)
    marker.position.y = bounds.max.y + .55
    const block = new THREE.Box3(new THREE.Vector3(-1.84, .14, -1.53), new THREE.Vector3(1.84, bounds.max.y + .1, 1.53))
    return { group, inverse, block, marker, id }
  })
  const sight = new THREE.Line3(), local = new THREE.Line3(), projected = new THREE.Vector3()
  const ray = new THREE.Ray(), hit = new THREE.Vector3()
  function blocked(site: typeof sites[number]) {
    local.copy(sight).applyMatrix4(site.inverse)
    ray.set(local.start, local.delta(hit).normalize())
    return site.block.containsPoint(local.start) ||
      (ray.intersectBox(site.block, hit) !== null && hit.distanceToSquared(local.start) <= local.distanceSq())
  }
  const width = () => THREE.MathUtils.clamp(camera.aspect * 120, 106, 156)
  function update([x, z]: Point, near: Station | null, height: number) {
    sight.start.copy(camera.position)
    for (const site of sites) {
      // Cut away an intervening building instead of pushing a camera into
      // the robot's back when reversing against a wall.
      sight.end.set(x, .48, z)
      site.group.visible = !blocked(site)
    }
    for (const { marker, group, id } of sites) {
      projected.copy(marker.position).applyMatrix4(camera.matrixWorldInverse)
      const depth = -projected.z
      const size = width() * 2 * depth / (height * camera.projectionMatrix.elements[5])
      marker.scale.set(size, size / 4, 1)
      sight.end.copy(marker.position)
      const distance = Math.hypot(group.position.x - x, group.position.z - z)
      marker.visible = group.visible && depth > 1 && distance < 14 && !sites.some(site => site.group.visible && blocked(site))
      marker.material.opacity = Math.min(1, Math.max(0, (14 - distance) / 2))
      marker.material.color.set(near === id ? 0xffd353 : 0xffffff)
    }
  }
  function pick(ray: THREE.Raycaster, ndc: THREE.Vector2, rect: DOMRect) {
    const badgeHit = sites.find(({ marker }) => {
      if (!marker.visible) return false
      projected.copy(marker.position).project(camera)
      return Math.abs(projected.x - ndc.x) * rect.width < width() && Math.abs(projected.y - ndc.y) * rect.height < 44
    })
    if (badgeHit) return badgeHit.id
    const hit = ray.intersectObjects(sites.filter(s => s.group.visible).map(s => s.group))[0]
    if (hit) return sites.find(s => s.group.getObjectById(hit.object.id))?.id
  }
  return { markers: sites.map(s => s.marker), update, pick }
}
