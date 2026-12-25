const ACTIONS = [
  ['power360', 'Putar 360'],
  ['alert', 'Siaga'],
  ['angry', 'Marah'],
  ['arise', 'Bangkit'],
  ['attack', 'Serang'],
  ['backflip', 'Salto belakang'],
  ['crawl', 'Merangkak'],
  ['dive', 'Menyelam'],
  ['punch', 'Pukul'],
  ['combo', 'Kombinasi'],
  ['rage', 'Mengamuk'],
  ['rageAttack', 'Serangan amuk'],
  ['fall', 'Jatuh'],
  ['roll', 'Berguling'],
  ['leftRoll', 'Guling kiri'],
  ['rightRoll', 'Guling kanan'],
  ['hang', 'Menggantung'],
] as const

export function mountTraining(play: (name: string) => void): void {
  const pause = document.getElementById('pause')
  if (!pause || pause.querySelector('#training')) return
  const label = document.createElement('label')
  label.className = 'training'
  label.htmlFor = 'training'
  const text = document.createElement('span')
  text.textContent = 'Latihan gerak'
  const select = document.createElement('select')
  select.id = 'training'
  select.name = 'training'
  select.setAttribute('aria-label', 'Latihan gerak')
  const idle = document.createElement('option')
  idle.value = ''
  idle.textContent = 'Tidak ada'
  select.append(idle)
  for (const [name, title] of ACTIONS) {
    const option = document.createElement('option')
    option.value = name
    option.textContent = title
    select.append(option)
  }
  select.value = ''
  const card = pause.querySelector('.pause-card') ?? pause
  label.append(text, select)
  const resume = document.getElementById('resume')
  if (resume) resume.before(label)
  else card.append(label)

  let pending = ''
  select.addEventListener('change', () => { pending = select.value })
  const resumeButton = document.getElementById('resume')
  resumeButton?.addEventListener('click', () => {
    if (!pending) return
    play(pending)
    pending = ''
    select.value = ''
  })
}
