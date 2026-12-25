import type { Point } from './sceneNavigation.ts'

export const signals: {id:string; target:Point; name:string; entry:string}[] = [
  {id:'south',target:[2,18],name:'Dermaga Reka',entry:'Kapten · Badai memutus jalur pulang kapal riset. Rekaman ini berisi koordinat dermaga. Kita perlu tiga rekaman lagi.'},
  {id:'west',target:[-22,2],name:'Laguna Koral',entry:'Ilmuwan · Air dangkal menutupi karang. Gunakan Mesin Pasang untuk memilih waktu melintas tanpa merusak habitat.'},
  {id:'north',target:[0,-21],name:'Bukit Suar',entry:'Droid · Kabut menghapus garis pantai. Arahkan cermin Menara Sinyal agar kapal melihat jalur masuk.'},
  {id:'east',target:[25,-4],name:'Galangan Timur',entry:'Teknisi · Pelampung penanda hanyut. Seimbangkan Derek Muatan agar kami bisa menurunkan penggantinya.'},
]
export const home: Point = [0,21]
export const logKey = 'teluk-reka:radio:v1'
export function decodeLog(raw: string | null) {
  let data
  try { data = JSON.parse(raw || '{}') } catch { data = {} }
  const ids = signals.filter(s=>Array.isArray(data?.ids) && data.ids.includes(s.id)).map(s=>s.id)
  return {ids, finished:ids.length===signals.length && data?.finished===true}
}
export function ready(ids:readonly string[], stamps:number) {
  return stamps===3 && signals.every(s=>ids.includes(s.id))
}
export function within([x,z]:Point, [a,b]:Point, radius=1.35) { return Math.hypot(x-a,z-b)<=radius }
