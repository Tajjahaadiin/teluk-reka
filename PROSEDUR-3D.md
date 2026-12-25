# Membuat karakter dan dunia 3D lewat kode — eksperimen Teluk Reka

Panduan mandiri untuk coding agent. Tidak perlu Blender, model unduhan, repo asli, atau riwayat percakapan. Tujuannya mereproduksi **proses** dan membandingkan hasil visual, bukan menghasilkan piksel identik. Angka di bawah adalah titik awal yang bisa diubah. Prioritas: browser desktop.

## Mulai di sini: prompt untuk model lain

```text
Baca PROSEDUR-3D.md sampai selesai. Kerjakan di folder eksperimen terpisah.
Mode: KARAKTER SAJA. Seed: 42. Viewport: 1280 × 720. Bahasa: Indonesia.
Buat model 3D orisinal lewat TypeScript, bukan gambar datar yang ditempel ke layar.
Implementasikan tahap 1–3. Jalankan proyek, ambil render depan, 3/4, samping
serta belakang. Bandingkan dengan kriteria di panduan, perbaiki satu kekurangan
terbesar, tampilkan hasil sebelum/sesudah, lalu tunggu persetujuan saya.
Jika browser atau WebGL tidak tersedia, laporkan keterbatasan; jangan mengarang
hasil. Berikan perintah menjalankan, daftar file, dan bukti uji. Jangan deploy.
```

Untuk melanjutkan setelah persetujuan, kirim: **“Mode DUNIA. Pertahankan karakter yang disetujui. Kerjakan tahap 4–8, mulai dari satu permukaan dan satu kamera. Jangan menambah fitur di luar panduan.”** Untuk eksperimen cepat, hentikan sesudah tahap 4.

## Diagram alur produksi

```mermaid
flowchart TD
  A[Brief dan ukuran acuan] --> B[Studio netral]
  B --> C[Siluet dan sendi]
  C --> D[Material, detail, animasi]
  D --> E{Disetujui dari empat sudut?}
  E -- Tidak --> C
  E -- Ya --> F[Ground dan kamera follow]
  F --> G[Kontur pulau dan laguna]
  G --> H[Air, dermaga, satu landmark]
  H --> I{Bisa dicapai tanpa menembus objek?}
  I -- Tidak --> G
  I -- Ya --> J[Landmark lain, vegetasi, atmosfer]
  J --> K[Empat kamera dan HUD]
  K --> L[Uji visual, rute dan performa]
  L --> M{Target tercapai?}
  M -- Tidak --> N[Ubah satu variabel dan ukur ulang]
  N --> L
  M -- Ya --> O[Arsipkan versi dan hasil]
```

Tanpa renderer Mermaid: studio → karakter → persetujuan → ground → kamera → pulau → air → dermaga → satu tujuan → seluruh dunia → verifikasi. Jika gagal, kembali ke tahap yang menghasilkan masalah.

## 1. Siapkan eksperimen

**Jika menggunakan repo Teluk Reka:** gunakan Node 22.22.2, jalankan `npm ci` lalu `npm run dev`. Buka `/character-studio.html` dan `/` pada alamat Vite. `npm test` menjalankan tes proyek. Jangan mengganti konfigurasi proyek dengan instruksi folder kosong.

**Jika hanya membawa file ini:** dari direktori induk, jalankan perintah berikut sekali. Contoh menggunakan shell Bash.

```bash
mkdir eksperimen-3d && cd eksperimen-3d
npm init -y
npm pkg set type=module scripts.dev=vite 'scripts.build=tsc --noEmit && vite build' scripts.preview='vite preview' 'scripts.test=node --experimental-strip-types --test tests/*.test.mjs'
npm install --save-exact three@0.188.0
npm install -D --save-exact @types/three@0.188.0 typescript@5.9.3 vite@7.3.8
mkdir -p src/character src/studio tests
```

Buat `tsconfig.json` berikut. Simpan `package-lock.json` untuk pengulangan.

```json
{
  "compilerOptions": {
    "target": "ES2022", "module": "ESNext", "moduleResolution": "Bundler",
    "strict": true, "noEmit": true, "allowImportingTsExtensions": true,
    "lib": ["ES2022", "DOM", "DOM.Iterable"], "skipLibCheck": true
  },
  "include": ["src"]
}
```

Buat `index.html` dengan `<canvas id="view"></canvas><script type="module" src="/src/studio/main.ts"></script>`. Tambahkan CSS agar `body` tanpa margin dan kanvas memenuhi viewport. Buat `src/studio/main.ts` pada tahap berikut. Saat dunia siap, pindahkan halaman studio ke `character-studio.html`, gunakan `index.html` untuk `src/main.ts`, lalu daftarkan kedua HTML dalam `vite.config.ts`:

```ts
import { defineConfig } from 'vite'
export default defineConfig({ build: { rollupOptions: {
  input: ['index.html', 'character-studio.html']
} } })
```

## 2. Studio dan bentuk dasar

1. Buat `src/studio/stage.ts`: scene, kamera perspektif 28°, renderer antialias, latar aqua pucat, cahaya utama dari kiri atas, cahaya pengisi lebih redup, pantulan lingkungan studio, dan bayangan kontak lembut. Sesuaikan rasio kamera dengan **ukuran kanvas**, bukan seluruh jendela bila ada panel samping.
2. Buat lantai sementara pada `y=0`. Gunakan `+Y` ke atas, `+Z` arah muka model, `+X` kanan layar saat dilihat dari depan. Satuan lokal model berbeda dari satuan dunia. Kamera depan berada di `+Z` menghadap pusat badan. Sisakan ruang untuk topi dan sol, tanpa tertutup tombol.
3. Buat `src/character/body.ts` dan `helmet.ts`. Masing-masing mengembalikan satu grup lokal. `src/character/character.ts` menyatukan keduanya. Mulai dari bentuk abu-abu tanpa aksesori. Cek siluet kecil sebelum menambah detail.

| Komponen | Ukuran / penempatan lokal | Cara membentuk |
|---|---|---|
| Helm | pusat `(0,2.17,0)`, radius `0.91`, puncak tutup `y≈3.25` | Cangkang bulat, cincin visor menghadap +Z, tutup bertingkat |
| Wajah | diameter sekitar `1.2` | Cakram cembung gelap, dua mata oval mint, senyum dari kurva pendek |
| Badan | pinggul `y≈0.78`, kerah `y≈1.40` | Profil diputar mengelilingi sumbu Y, sabuk dan meteran dada |
| Tangan | pivot pada bahu | Sarung tangan di kiri layar terangkat; tangan kanan layar membawa pelampung |
| Kaki | pivot di pinggul, sol `y=0` | Dua sepatu membulat, sol navy terpisah |
| Aksesori | melekat ke induk yang bergerak | Selang melalui kurva tabung, baut melingkar, pelampung dari segmen torus |

Jika memakai gambar sendiri, ukur tinggi dalam piksel dari sol ke tutup. Konversi dengan `skala = 3.25 / tinggiPiksel`, `x = (px − pusatX) × skala`, `y = (solY − py) × skala`. Kedalaman tidak bisa dipastikan dari satu foto; periksa dari samping dan nyatakan asumsi.

## 3. Material, gerak dan persetujuan karakter

- Gunakan helm koral `#ff623e`, baju teal `#009995`, trim navy `#103448`, krem `#fff0cc`, mata mint `#93ffe2`. Bedakan kilap enamel, kain, dan karet. Awali dengan roughness 0.28, 0.65, dan 0.8. Geser cahaya sebelum menyimpulkan warna model salah.
- Struktur: `root → torso → kepala, ArmL, ArmR`; `root → LegL, LegR`. Tempatkan pivot dahulu, lalu geser mesh relatif ke pivot. Pelampung mengikuti tangan. Simpan transformasi istirahat dan hitung pose dari sana setiap frame agar rotasi tidak menumpuk.
- Gunakan waktu dalam detik. Untuk berjalan, `s = sin(7t) × 0.4` radian; kaki kiri dan kanan berlawanan fase, tangan bergerak berlawanan dengan kaki di sisi yang sama. Saat diam, beri napas ringan dan kedipan. Hentikan gerak otomatis bila pengguna meminta reduced motion.
- Tambahkan orbit, zoom, reset, pilihan pose dan warna. Ambil PNG dari empat sudut pada pose yang sama. Ekspor GLB dari salinan model, bukan seluruh studio. Buka kembali GLB dan cek ukuran, material dan orientasi. Ekspor satu pose tidak otomatis menyertakan klip animasi.
- **Gerbang visual:** mata terbaca, selang tidak melayang, pelampung tidak menembus tubuh, sol menapak, siluet terbaca dari belakang, tak ada permukaan berkedip. Hentikan di sini untuk persetujuan manusia.

## 4. Ground, pemain dan kamera

Buat `src/character/player.ts` sebagai versi permainan. Skala seragam `1.62 / tinggiModelTerukur`; letakkan pivot pemain di titik kontak kaki. Jangan menurunkan kualitas model studio untuk menghemat render dunia. Uji berjalan di bidang polos sebelum membuat pulau.

Pada dunia, posisi horizontal ditulis `[x,z]`. Spawn `[0,5.3]`, arah awal `−Z`. Karena muka mesh menghadap `+Z`, rotasi awal mesh sekitar Y adalah `π`. Gunakan radian.

```text
dt = min(waktuFrameDalamDetik, 0.1)
yaw = atan2(sin(yaw + deltaYaw), cos(yaw + deltaYaw))
pitch = clamp(pitch + deltaPitch, 0.14, 1.29)
forward = (sin(yaw), 0, -cos(yaw))
right   = (cos(yaw), 0,  sin(yaw))
anchor  = posisiKaki + (0, 0.85, 0)
camera  = anchor - forward * d * cos(pitch)
          + (0, d * sin(pitch), 0) + right * offsetBahu
rotasiYModel = π - heading
```

| Mode | Aturan dan uji |
|---|---|
| Ikuti | `d=6.9`, pitch `0.49`, bahu `0`. W/S maju–mundur, A/D putar arah. Uji berbalik tanpa mengubah jarak. |
| Bahu | `d=3.9`, pitch `0.31`, offset `±0.85`, sedikit koreksi yaw ke arah tengah. Q menukar sisi tanpa memindahkan pemain. |
| Tetap | Posisi `(0,16,14)`. Proyeksikan pemain ke koordinat layar −1…1; pan bila `abs(x)>0.59` atau `abs(y)>0.54`. Posisi kamera tidak berubah. |
| Orbit | `d=8`. Drag mouse atau stik kanan mengubah yaw dan pitch tanpa memutar karakter diam. Gerak relatif kamera. Uji putaran penuh dan batas vertikal. |

Gunakan C untuk berpindah mode. Bedakan drag dari klik dengan ambang 6 px. Saat objek menghalangi pandangan, pendekkan jarak atau sembunyikan penghalang sementara; pulihkan setelah lewat. Jangan menerapkan rumus kamera ikuti pada mode tetap.

## 5. Pulau, laguna dan navigasi

Buat `src/terrain.ts` sebagai sumber bersama untuk bentuk visual dan tabrakan. `src/island.ts` membuat mesh; `src/sceneNavigation.ts` menentukan gerak dan rute. Jangan memakai batas persegi untuk laguna melengkung.

1. Mulai dengan daratan selebar sekitar 20 unit dan panjang 15 unit. Gambar garis pantai dari titik kontrol tak simetris, haluskan menjadi kurva tertutup. Tambahkan teluk dan tanjung yang cukup lebar untuk karakter.
2. Bentuk laguna di `[-0.55,0.65]` dengan radius dasar `[2.45,1.6]`; variasikan radius terhadap sudut. Sampel kontur sekali dan gunakan data yang sama untuk rendering dan navigasi.
3. Hitung jarak ke pantai dan laguna. Pertahankan jalan `y=0`, turunkan tepian secara halus hingga menembus air `y=-0.22`. Tempatkan bukit pasir di luar jalur. Campur warna pasir basah, kering dan bayangan dengan vertex colors; gunakan seed tetap untuk detail acak.
4. `walkable(p)` harus berada di daratan aman atau dermaga, di luar laguna, bangunan dan rintangan. Beri jarak aman sebesar radius pemain. Untuk bangunan berotasi, ubah titik ke koordinat lokal sebelum menguji batas.
5. Keyboard: normalisasi gerak diagonal, coba geser per sumbu saat terhalang. Klik: raycast ke permukaan, cari jalur grid bila garis langsung terhalang. Jangan izinkan jalan pintas diagonal melalui sudut. Haluskan hanya jika seluruh segmen tetap aman. Input manual membatalkan rute otomatis.

## 6. Air, dermaga dan landmark

Buat permukaan laut di `src/sea.ts`. Mulai dengan warna kedalaman, lalu tambahkan riak, kilau, dan buih tipis dekat tepian. Gunakan waktu animasi bersama, bukan angka acak baru per frame. Tambahkan dermaga papan di spawn, tiang dan tali di luar jalur. Pastikan titik kaki tidak tenggelam atau mengambang.

Bangun **A saja** dan uji perjalanan pulang-pergi. Setelah berhasil, tambahkan B dan C di `src/landmarks.ts`. Bedakan pusat objek dan titik interaksi agar pemain tidak diarahkan ke dalam bangunan.

| Stan | Pusat X,Z | Yaw | Titik interaksi X,Z | Ciri |
|---|---|---:|---|---|
| A · Mesin Pasang | −6, −1.7 | 0.43 | −5, 0.45 | Kanopi mint, tangki ombak |
| B · Menara Sinyal | 1.8, −5.7 | −0.20 | 1.35, −3.5 | Mercusuar koral dan krem |
| C · Derek Muatan | 7, 1.2 | −0.72 | 5.35, 2.95 | Derek kuning, peti tergantung |

Susun kedalaman: detail dermaga di depan, karakter dan aktivitas di tengah, pulau jauh berkabut di belakang. Variasikan tinggi, arah condong, dan kelompok vegetasi. Periksa dari kamera pemain, bukan hanya dari atas. Jangan menutupi tujuan dengan daun atau label.

## 7. Integrasi dan urutan satu frame

Gunakan satu pemilik render loop di `src/scene.ts`. Modul dunia mengembalikan `{ root, update(timeSeconds) }`, pemain `{ root, update(timeSeconds, moving) }`. Kamera di `src/camera.ts`, label dan penanganan penghalang di `src/cameraView.ts`. Pisahkan kontrol HTML dari scene; sediakan daftar tujuan jika WebGL gagal.

```mermaid
flowchart LR
  I[Input atau klik] --> P{Panel terbuka?}
  P -- Ya --> H[Hentikan gerak dan fokuskan panel]
  H -->|Tutup dan pulihkan fokus| I
  P -- Tidak --> N[Hitung langkah atau rute]
  N --> T[Validasi medan dan tabrakan]
  T --> A[Posisi, arah, pose dan dunia]
  A --> C[Kamera dan penghalang]
  C --> L[Label dan aksi terdekat]
  L --> R[Render dan catat metrik]
  R --> I
```

Jika memakai beberapa worker, kunci dulu skala, koordinat, kontrak modul, dan pemilik file. Bagi karakter, medan, laut, landmark, kamera dan HUD. Satu integrator menyatukan hasil. Jangan menganggap laporan worker sebagai bukti render gabungan.

## 8. Uji dan bandingkan model

Jalankan `npm run dev` untuk iterasi. Buat tes `.test.mjs` di `tests/` untuk matematika kamera dan navigasi, impor fungsi murni dari berkas `.ts` dengan ekstensi eksplisit. Jalankan `npm test`, `npm run build`, lalu `npm run preview`. Gunakan alamat yang dicetak Vite. Periksa build produksi di browser WebGL 2.

- [ ] Kamera: W bergerak ke arah hadap, mundur tidak membalik kamera, Q menukar sisi, orbit tidak terbalik, kamera tetap tidak bergeser.
- [ ] Navigasi: dari spawn ke A/B/C, antarstan, lalu kembali. Periksa titik di sepanjang setiap segmen, bukan hanya tujuan akhir. Coba klik air dan berjalan menabrak dinding.
- [ ] Visual: simpan PNG empat sudut karakter dan empat mode kamera. Pakai viewport, seed, pose, waktu dan zoom yang sama. Uji label tidak tertutup HUD, bayangan tidak melayang, objek tidak berkedip.
- [ ] Interaksi: buka panel, pastikan pemain berhenti, tekan Escape, periksa posisi dan fokus. Ulangi tanpa WebGL melalui daftar tujuan.
- [ ] Performa: ukur transfer tanpa cache, draw calls dan triangles setelah render saat diam dan bergerak. Target awal ≤3 MB dan ≤80 calls/frame. Laporkan nilai terburuk yang **teramati** dan kondisi uji. Gabungkan mesh statis per material atau sendi, jangan gabungkan sendi yang bergerak terpisah.
- [ ] Pengguna baru: tanpa petunjuk, minta peserta memulai satu eksperimen. Catat waktu dari layar tampil sampai panel terbuka; sasaran ≤20 detik. Jangan mengganti hasil manusia dengan waktu skrip.

### Format hasil untuk setiap model

```text
Model / versi / tanggal:
Mode, seed, resolusi, browser, perangkat:
Perintah menjalankan dan lokasi hasil:
Tahap terakhir yang benar-benar selesai:
Bukti render dan perubahan sebelum → sesudah:
Tes lulus / gagal / belum diuji:
Transfer awal / draw calls puncak teramati / triangles:
Kekurangan terbesar dan satu perubahan yang akan diuji:
```

Untuk perbandingan adil, kirim hanya file ini dan referensi visual yang sama ke setiap model. Pakai folder bersih, batas waktu dan jumlah revisi yang sama. Nilai hasil tanpa melihat nama model: siluet dan material 30%, keterbacaan dunia 25%, kenyamanan kamera 20%, navigasi 15%, performa 10%. Jika hanya menguji karakter, nilai siluet, material, dan gerak secara terpisah. Simpan hasil pertama sebelum meminta revisi agar dampak iterasi dapat dibandingkan.
