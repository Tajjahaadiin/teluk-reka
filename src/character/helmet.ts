import * as THREE from 'three'

export function createHelmet(): THREE.Group {
  const helmet = new THREE.Group()
  helmet.name = 'Helm Penyelam'
  helmet.position.y = 2.17

  const finish = (name: string, color: number, roughness = 0.32) =>
    new THREE.MeshStandardMaterial({ name, color, roughness })
  const coral = finish('Helmet', 0xff623e, 0.26)
  const gold = finish('Kuningan', 0xffbd60)
  const brass = finish('Baut', 0xffdfa1, 0.24)
  const rubber = finish('Karet', 0x17192b, 0.46)
  const teal = finish('Toska', 0x25b9b5)
  const face = finish('Wajah', 0x24202d, 0.96)
  const mint = finish('Mint', 0xb2fff1, 0.55)
  mint.emissive.setHex(0x548c84)

  function add(name: string, geometry: THREE.BufferGeometry, material: THREE.Material, parent = helmet) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = name
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  // Profiles are measured radially from the local +Z axis, back to front.
  function turn(name: string, material: THREE.Material, profile: [number, number][], parent = helmet) {
    const points = profile.map(([r, z]) => new THREE.Vector2(r, z))
    add(name, new THREE.LatheGeometry(points, 96), material, parent).rotation.x = Math.PI / 2
  }

  // End the sphere under the bezel so the face can sit inside the shell.
  const shell = new THREE.SphereGeometry(0.91, 96, 64, 0, 2 * Math.PI, 0.86, Math.PI - 0.86)
  add('Cangkang', shell, coral).rotation.x = Math.PI / 2
  turn('Bingkai', gold, [
    [0.73, 0.49], [0.756, 0.53], [0.766, 0.57], [0.766, 0.64],
    [0.758, 0.67], [0.735, 0.692], [0.71, 0.7], [0.644, 0.7],
    [0.622, 0.692], [0.605, 0.67], [0.605, 0.62],
  ])
  turn('Segel', rubber, [
    [0.618, 0.636], [0.618, 0.69], [0.61, 0.715], [0.591, 0.733],
    [0.567, 0.737], [0.547, 0.726], [0.536, 0.705], [0.536, 0.67],
  ])
  turn('Wajah', face, [
    [0.55, 0.675], [0.525, 0.695], [0.47, 0.715], [0.39, 0.73],
    [0.3, 0.74], [0.18, 0.747], [0, 0.75],
  ])
  const bolt = new THREE.CylinderGeometry(0.029, 0.033, 0.027, 6)
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6
    const screw = add('Baut', bolt, brass)
    screw.rotation.x = Math.PI / 2
    screw.position.set(0.68 * Math.cos(a), 0.68 * Math.sin(a), 0.71)
  }

  for (const side of [-1, 1]) {
    const eye = add('Mata', new THREE.SphereGeometry(1, 32, 20), mint)
    eye.scale.set(0.062, 0.122, 0.028)
    eye.position.set(side * 0.3, 0.012, 0.741)
    eye.rotation.y = side * 0.12

    const ear = new THREE.Group()
    ear.name = side > 0 ? 'Katup kanan' : 'Katup kiri'
    ear.rotation.y = side * Math.PI / 2
    helmet.add(ear)
    turn('Bantalan', rubber, [
      [0, 0.8], [0.32, 0.8], [0.357, 0.82], [0.37, 0.85],
      [0.37, 0.927], [0.36, 0.95], [0.335, 0.966], [0, 0.966],
    ], ear)
    turn('Cincin', gold, [
      [0.275, 0.95], [0.302, 0.97], [0.302, 1.005], [0.29, 1.023], [0.265, 1.03], [0, 1.03],
    ], ear)
    turn('Tutup', teal, [
      [0.19, 1.02], [0.209, 1.034], [0.207, 1.06], [0.186, 1.08], [0.14, 1.09], [0, 1.095],
    ], ear)
  }
  const smile = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.084, -0.09, 0.754), new THREE.Vector3(0, -0.19, 0.754),
    new THREE.Vector3(0.084, -0.09, 0.754),
  )
  add('Senyum', new THREE.TubeGeometry(smile, 24, 0.023, 12), mint)

  const crown = new THREE.Group()
  crown.rotation.x = -Math.PI / 2
  helmet.add(crown)
  turn('Dudukan', gold, [
    [0.28, 0.84], [0.301, 0.858], [0.301, 0.889], [0.28, 0.91], [0.25, 0.917], [0, 0.917],
  ], crown)
  turn('Batang', rubber, [[0.145, 0.91], [0.145, 1.015], [0, 1.015]], crown)
  turn('Kenop', teal, [
    [0, 0.993], [0.185, 0.993], [0.219, 1.006], [0.23, 1.033],
    [0.218, 1.057], [0.18, 1.072], [0, 1.08],
  ], crown)

  const hose = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.97, 0, -0.12), new THREE.Vector3(1.045, -0.24, -0.23),
    new THREE.Vector3(1.035, -0.51, -0.31), new THREE.Vector3(0.91, -0.71, -0.37),
    new THREE.Vector3(0.62, -0.91, -0.39), new THREE.Vector3(0.43, -1.02, -0.31),
  ])
  add('Selang', new THREE.TubeGeometry(hose, 48, 0.076, 20), rubber)
  return helmet
}
