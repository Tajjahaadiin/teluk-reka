import { isSolved, markerHeight } from './waves.ts'
import { reflect } from './reflection.ts'
import { balance } from './torque.ts'

export const legs = [
  { title:'Redam ombak', prompt:'Pelampung oleng. Pilih beda fase agar dua gelombang yang sama kuat saling meniadakan.', options:[90,180,360], label:'Beda fase', unit:'°' },
  { title:'Tembus kabut', prompt:'Kapal menunggu di arah 120°. Sinar datang dari arah 30°. Sudut cermin harus tepat di tengah kedua arah.', options:[75,45,90], label:'Cermin', unit:'°' },
  { title:'Turunkan pelampung', prompt:'Di kanan, massa 3 berjarak 2 dari poros. Di kiri, massa 2. Pilih jarak agar hasil kali massa dan jarak sama.', options:[1,2,3], label:'Jarak', unit:' petak' },
]

export function pilot(step:number, value:number) {
  if (!legs[step]?.options.includes(value)) throw new RangeError('Perintah radio tidak tersedia')
  if (step===0) return { ok:isSolved(value), message:`Tinggi di penanda masih ${markerHeight(value).toLocaleString('id-ID')}. Coba geser setengah putaran.` }
  if (step===1) {
    const ray = reflect(value)
    return { ok:ray.success, message:`Cahaya menuju ${ray.direction}°. Putar cermin ${ray.direction<120?'lebih besar':'lebih kecil'} agar mencapai 120°.` }
  }
  const load = balance({mass:2,distance:value})
  return {ok:load.success,message:`Momen kiri ${load.left}, kanan ${load.right}. Geser beban kiri lebih jauh dari poros.`}
}
