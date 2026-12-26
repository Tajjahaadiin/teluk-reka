# Duel melawan 14 bos

Halaman utama (`index.html`) menjalankan duel dari `src/survival/`. Dokumen ini untuk siapa saja yang ingin mengubahnya. Mode petualangan yang lama tetap dijelaskan di `GAMEPLAY.md` dan `MOVEMENT.md`.

## Tombol

| Tombol | Aksi |
| --- | --- |
| WASD, Shift | Jalan, lari |
| Spasi | Berguling ke arah jalan, tanpa arah menjadi langkah mundur; ditahan berarti lanjut berlari |
| Ctrl, X, tombol samping tetikus, atau ketuk WASD dua kali | Berguling juga; S dua kali menjadi salto |
| C | Lompat |
| Klik kiri atau F | Serangan ringan; tahan untuk rangkaian tiga jurus |
| R, atau Shift + klik kiri saat diam | Serangan berat; tahan untuk mengisi tenaga |
| Serang sambil lari / di udara | Serangan terjang / serangan terjun |
| Klik kanan | Perisai; ketuk tepat sebelum terkena untuk menangkis |
| V, E | Putar 360°, minum ramuan |
| T atau klik tengah | Kunci pandangan ke bos |
| 1, 2, 3 | Ganti senjata |
| Q, K | Ganti bahu, ganti mode kamera |
| N, L, M | Peta, loker, suara |
| Esc | Jeda dan lanjut |

Di menu jeda, Spasi bisa dikembalikan menjadi tombol lompat. Ctrl dan X tetap berguling.

## Aturan bertarung

- Setiap jurus punya ancang-ancang, saat kena, dan pemulihan. Pukulan baru masuk ketika senjatanya sampai, dan tenaga dibayar di awal. Semua waktunya ada di tabel `MOVES` di `heroActions.ts`.
- Tombol yang ditekan sampai 0,32 detik terlalu cepat tetap dihitung. Berguling bisa memotong pemulihan, tetapi tidak memotong ancang-ancang.
- Berguling menempuh sekitar 4,4 meter dalam 0,62 detik dan kebal selama 0,42 detik pertamanya. Jarak dan lamanya ada di `DODGES` di `arenaMotor.ts` dan `DODGE_TIME` di `heroActions.ts`; kedua angka lamanya harus sama, dan ada uji yang menjaganya.
- Pukulan kecil membuat pahlawan tersentak. Pukulan 22% nyawa atau lebih menjatuhkannya. Serangan berat yang sudah dilepas tidak goyah oleh pukulan kecil.
- Ramuan baru menyembuhkan setelah 0,55 detik. Kalau terkena sebelum itu, ramuannya tidak terpakai.
- Bos yang goyah dan berada dalam jangkauan menerima serangan kritis.
- Kerusakan, jangkauan, dan biaya tenaga tiap jenis serangan ada di `ATTACK_PROFILES` di `engine.ts`.

## Isi kode

| Tempat | Isi |
| --- | --- |
| `engine.ts` | Aturan duel dan kecerdasan bos, tanpa gambar |
| `heroActions.ts`, `arenaMotor.ts` | Urutan jurus dan gerak kaki, tanpa gambar |
| `../adventure/duelPoses.ts` | Pose tiap jurus |
| `arenaRig.ts`, `cameraFx.ts`, `scenes.ts` | Kamera saat duel, guncangan, adegan pembuka dan penutup |
| `stage/` | Arena, langit, laut, cahaya, dan pengolahan gambar akhir. Warna 14 wilayah ada di `moods.ts` |
| `effects/`, `vfx.ts` | Jejak senjata, benturan, peringatan di lantai, partikel |
| `gear/`, `wearables.ts` | Busana, jubah, senjata, dan foto barang di loker |
| `hud.ts`, `hud/`, `duel.css`, `style.css` | Tampilan di layar dan menu |
| `sound/`, `sfx.ts` | Suara dan musik |
| `main.ts` | Menyambungkan semuanya |

Tidak ada berkas gambar, model, atau rekaman suara. Tekstur dibuat kartu grafis saat halaman dibuka, dan suara dihitung di `sound/foundry.ts` selama layar muat. Huruf Cormorant SC dan Spectral disimpan di `fonts/` bersama lisensi OFL-nya.

## Menambah atau mengubah gerak

- Pose ditulis di `../adventure/duelPoses.ts` sebagai daftar waktu dan pose. Pukulan selalu mendarat pada 0,4 bagian dari gerakannya (`HIT_AT`).
- `flowing()` di `../adventure/motions.ts` menyambung pose tanpa berhenti di setiap pose. Pakai ini untuk gerak yang mengalir seperti berguling (`ROLL_KEYS`), dan `keyed()` untuk pukulan yang memang harus menghentak.
- `touch: 1` menjaga titik terendah badan tetap menempel tanah, juga saat badannya terbalik.

## Menjaga kecepatan

- Rumput, batu, partikel, dan bekas di tanah masing-masing digambar sekali untuk semuanya. Tambahkan ke kumpulan yang sudah ada, jangan membuat objek baru per buah.
- Saat pertama kali dibuka, waktu terlama habis untuk mengenalkan shader ke kartu grafis, dan yang mahal adalah jumlah bahan yang terkena cahaya. Karena itu tanah, batu, logam, dan rumput memakai satu bahan di `stage/land.ts`, dan tekstur batu, pasir, air, serta derau dilukis satu shader di `stage/bake.ts`. Pakai yang sudah ada sebelum membuat bahan baru.
- Bagian baru dari arena dimasukkan dengan `add()` di `stage/arenaScene.ts`. Shadernya lalu dibangun selagi bagian berikutnya dibuat, lewat antrean di `stage/painter.ts`.
- Yang baru terlihat saat duel, seperti efek serangan dan senjata, dipanaskan sedikit demi sedikit di balik judul oleh `prepareDuel()` di `main.ts`. Efek yang berada di bawah `vfx.root` ikut dengan sendirinya. Yang lain harus ditambahkan di sana, kalau tidak permainan tersendat saat efek itu pertama kali muncul.
- Pemain bisa memilih mutu gambar di menu jeda: tinggi, sedang, atau ringan. Kalau komputernya tidak kuat, ketajaman gambar turun sendiri.

## Pengujian

- `npm test`. `duel.test.mjs` memeriksa gerak, waktu jurus, adegan, dan tombol. `sound.test.mjs` memeriksa kerasnya suara, sambungan, dan nada. `survival.test.mjs` memeriksa aturan duel.
- `npm run build` memeriksa tipe lalu membangun situs.
- Setelah mengubah efek atau tampilan, mainkan minimal wilayah 1, 12, dan 14: satu yang terang, satu yang penuh efek, dan satu yang gelap.
