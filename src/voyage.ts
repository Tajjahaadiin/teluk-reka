import { decodeLog, home, logKey, ready, signals, within } from './expedition'
import type { Point } from './sceneNavigation'
import './voyage.css'
import { legs, pilot } from './pilot'

export function mountVoyage(pause:(v:boolean)=>void, changed:()=>void, go:(p:Point)=>void) {
  let log = decodeLog(null), persistent = true
  try { log = decodeLog(localStorage.getItem(logKey)) } catch { persistent = false }
  let stamps = 0, atHome = false
  const button = document.createElement('button')
  button.id = 'mission'
  button.innerHTML = '<strong></strong><span></span>'
  const toast = document.createElement('div')
  toast.id = 'radio-message'
  toast.setAttribute('role','status')
  const journal = document.createElement('dialog')
  journal.id = 'radio-log'
  journal.setAttribute('aria-labelledby','radio-title')
  document.body.append(button, toast, journal)
  function save() {
    try { localStorage.setItem(logKey, JSON.stringify(log)) } catch { persistent = false }
    changed()
  }
  let timer = 0
  function announce(text:string) {
    toast.textContent = text
    clearTimeout(timer)
    timer = window.setTimeout(()=>toast.textContent='', 7000)
  }
  function render() {
    const free = signals.find(s=>!log.ids.includes(s.id))
    button.querySelector('strong')!.textContent = `${log.finished?'✓ Penjaga Teluk':'Sinyal Pulang'} · ${log.ids.length}/4`
    button.querySelector('span')!.textContent = log.finished ? 'Baca jurnal' : free ? `Cari kapsul · ${free.name}` : stamps<3 ? `Lengkapi stempel · ${stamps}/3` : atHome ? 'Kirim sinyal ke kapal →' : 'Kembali ke Kapten →'
  }
  let step = 0
  function guide() {
    const leg = legs[step]
    const arrived = !leg
    journal.innerHTML = `<button class="dismiss" aria-label="Tutup radio">×</button>
      <small>RADIO KAPAL · ${step}/${legs.length} LINTASAN</small>
      <h2 id="radio-title" tabindex="-1">${leg?.title ?? 'Kapal tiba dengan selamat!'}</h2>
      <svg viewBox="0 0 340 78" aria-hidden="true" style="width:100%">
        <rect width="340" height="78" rx="16" fill="#126478"/>
        <path d="M35 44H305" stroke="#bfeae1" stroke-width="3" stroke-dasharray="5 6"/>
        ${[0,1,2,3].map(i=>`<circle cx="${35+90*i}" cy="44" r="6" fill="${i<=step?'#ffcf60':'white'}"/>`).join('')}
        <g transform="translate(${35+90*step} 44)"><path d="M-22 -2H23L13 10H-13Z" fill="#ff875f"/><path d="M-3 -31V-6H16Z M-6 -24V-6H-19Z" fill="white"/></g>
      </svg>
      <p>${leg?.prompt ?? 'Kapten · Pelampung terpasang. Jalur aman, seluruh awak kembali ke dermaga.'}</p>
      ${arrived?'<button id="back-log">Buka jurnal Penjaga Teluk</button>':leg.options.map(v=>`<button class="record" data-value="${v}">${leg.label} ${v}${leg.unit}</button>`).join('')}
      <p role="status"></p>`
    journal.querySelector<HTMLButtonElement>('.dismiss')!.onclick=()=>journal.close()
    const back=journal.querySelector<HTMLButtonElement>('#back-log')
    if(back) back.onclick=open
    journal.querySelectorAll<HTMLButtonElement>('[data-value]').forEach(b=>b.onclick=()=>{
      const result=pilot(step,Number(b.dataset.value))
      if(!result.ok){journal.querySelector('[role=status]')!.textContent=result.message;return}
      step++
      if(step===legs.length){log.finished=true;save()}
      guide()
    })
    journal.querySelector<HTMLElement>('h2')!.focus()
  }
  function open() {
    pause(true)
    if(!journal.open) journal.showModal()
    const finale = ready(log.ids,stamps)
    journal.innerHTML = `<button class="dismiss" aria-label="Tutup jurnal">×</button><small>RADIO TELUK · ${log.ids.length}/4 REKAMAN</small>
      <h2 id="radio-title">${log.finished?'Kapal tiba dengan selamat!':'Sinyal Pulang'}</h2>
      <p>${log.finished?'Kapten · Lampu suar terlihat, pelampung sudah terpasang, dan kapal melintasi karang saat air pasang. Terima kasih, Penjaga Teluk!':'Badai membuat kapal riset kehilangan jalur pulang. Dekati empat kapsul bercahaya, raih tiga stempel eksperimen, lalu kirim sinyal dari dermaga Kapten.'}</p>
      ${signals.map(s=>`<button class="record" data-id="${s.id}"><b>${log.ids.includes(s.id)?'✓':'◇'} ${s.name} →</b><span>${log.ids.includes(s.id)?s.entry:'Ikuti rute ke kapsul'}</span></button>`).join('')}
      ${finale?`<button id="transmit">${atHome?(log.finished?'Ulangi panduan kapal':'Pandu kapal pulang'):'Berjalan ke Kapten'} →</button>`:''}
      <p>${stamps}/3 stempel · ${persistent?'Jurnal tersimpan di perangkat':'Tersimpan sementara'}</p>`
    journal.querySelector<HTMLButtonElement>('.dismiss')!.onclick = ()=>journal.close()
    journal.querySelectorAll<HTMLButtonElement>('.record').forEach((b,i)=>b.onclick=()=>{journal.close(); go(signals[i].target)})
    const transmit = journal.querySelector<HTMLButtonElement>('#transmit')
    if (transmit) transmit.onclick = ()=>{
      if (!atHome) { journal.close(); go(home); return }
      if(step===legs.length) step=0
      guide()
    }
    ;(transmit ?? journal.querySelector<HTMLButtonElement>('.dismiss'))?.focus()
  }
  journal.onclose = ()=>{pause(false);document.getElementById('world')?.focus()}
  button.onclick = open
  return {
    get ids(){return log.ids},
    reset(){step=0;log=decodeLog(null);toast.textContent='';save()},
    sync(count:number){ stamps=count; if(stamps<3) log.finished=false; render() },
    hide(){button.hidden=true;toast.hidden=true},
    move(p:Point){
      const close = within(p,home,2.25)
      if(close!==atHome){ atHome=close;render() }
      const found = signals.find(s=>!log.ids.includes(s.id)&&within(p,s.target))
      if(!found)return
      log.ids.push(found.id)
      save()
      announce(found.entry)
    },
  }
}
