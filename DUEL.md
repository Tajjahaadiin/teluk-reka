# Duel melawan 20 bos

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
| 1 sampai 6 | Ganti senjata: tinju, tombak, blaster, Sabit Kembar, Pedang Palung, Palu Jangkar |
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

## Senjata

| Senjata | Sifat |
| --- | --- |
| Sabit Kembar | Sepasang sabit, satu di tiap tangan. Paling cepat, jangkauannya pendek |
| Pedang Palung | Pedang besar bercabang. Ayunannya lebar dan lambat, jangkauannya paling jauh dari semua senjata tangan |
| Palu Jangkar | Paling lambat dan paling berat, membuat bos paling cepat goyah |

Angka tiap senjata ada di `WEAPONS` di `types.ts`, waktu jurusnya di `MOVES` di `heroActions.ts`, posenya di `../adventure/duelPoses.ts`. Senjata berat dipanggul di bahu saat berdiri dan berlari; seberapa jauh dipanggul diatur `CARRY` di `main.ts`.

## Penguasa palung

Wilayah 15 sampai 20 terbuka sesudah wilayah 14 direbut. Simpanan lama tetap berlaku.

| Wilayah | Bos | Serangan khas | Jawabannya |
| --- | --- | --- | --- |
| 15 | Hiorg, hiu martil | Menyelam ke bawah pasir dan melompat keluar di bawah pahlawan; dua gigitan cepat dan satu yang ditunda | Terus bergerak, berguling saat lingkarannya muncul, jangan berguling terlalu cepat pada gigitan ketiga |
| 16 | Uborg, ubur-ubur | Petir yang mengejar; sengatan melingkar | Jangan berdiri diam; berlindung tepat di bawah tudungnya, lalu keluar lagi di fase kedua |
| 17 | Lentorg, ikan lentera | Lentera pengejar; rahang yang menyedot | Lentera bisa ditebas; lari menjauh atau ke samping dari rahangnya |
| 18 | Kudorg, kesatria kuda laut | Sabetan, sabetan, tusukan; barisan karang dari tanah | Berguling menembus sabetan; berdiri di antara barisan karang atau melompatinya |
| 19 | Nagorg, naga samudra | Dinding air yang melebar; semburan napas yang menyapu | Melompati atau berguling menembus airnya; ikuti arah semburan ke sisi yang aman |
| 20 | Samorg, penyelam pertama | Sepuluh jurus yang bisa disambung, dan nyawa kedua | Lihat di bawah |

### Samorg

Bos terakhir memilih jurusnya sendiri menurut jarak, tidak mengulang dua jurus terakhir, dan bisa langsung menyambung ke jurus berikutnya. Setiap jurus muncul namanya di atas bilah nyawanya.

| Jurus | Yang terjadi | Jawabannya |
| --- | --- | --- |
| Rangkaian Trisula | Tiga sampai lima pukulan dengan jeda yang berbeda-beda | Berguling pada pukulannya, bukan pada ayunannya. Setelah ia mengamuk, dua tangkisan baru menghentikannya |
| Trisula Badai | Dilempar, memanggil petir di tengah lalu di sekelilingnya, kemudian ditarik pulang | Menjauh, lalu mendekat ke trisulanya, lalu keluar dari jalurnya. Minum ramuan dari jauh memancing jurus ini |
| Mercusuar | Dua sorot cahaya berputar | Lompati atau berguling menembusnya |
| Ranjau Laut Dalam | Ranjau meledak satu per satu | Lewati yang sudah meledak, atau pukul supaya terbang ke arahnya |
| Rantai Karam | Jangkar jatuh, lalu rantai di antaranya ditarik tegang | Terus bergerak, jangan berdiri di antara dua jangkar |
| Laut Menutup | Ombak datang dari tepi, lalu dilempar kembali | Lompati atau berguling menembusnya |
| Sikap Balas | Ia menunggu dengan cahaya emas | Jangan menyerang. Tembakan juga dikembalikan |
| Jatuh dari Langit | Bayangannya mengejar lalu ia jatuh | Berguling saat lingkarannya mengunci |
| Bayangan Tenggelam | Ia hilang, bayangannya menerjang bergantian, ia jatuh terakhir | Keluar dari tiap jalur, simpan tenaga untuk yang terakhir |
| Tanpa Permukaan | Laut menenggelamkan pulau tiga kali; gelembung udaranya tiga, dua, lalu satu | Masuk ke gelembung sebelum airnya datang |

Bayangan Tenggelam, hujan petir Uborg, dan karang Kudorg baru muncul sesudah nyawanya tinggal separuh. Tanpa Permukaan hanya dipakai sesudah ia bangkit. Saat nyawa pertamanya habis ia bangkit dengan nyawa baru, dan pahlawan mendapat dua ramuan. Aturannya ada di `kingSkills.ts`, badannya di `../character/samorg.ts`, efeknya di `effects/sunken.ts`.

Aturan kelima bos lainnya ada di `abyssSkills.ts`, satu objek per serangan, tanpa gambar. Badannya ada di `../character/hiorg.ts` dan seterusnya, dengan alat bersama di `../character/deep.ts`. Badan itu bergerak sendiri dengan membaca keadaan bos, jadi arena hanya menaruh dan memutarnya. Efeknya ada di `effects/abyss.ts`.

## Isi kode

| Tempat | Isi |
| --- | --- |
| `engine.ts` | Aturan duel dan kecerdasan bos, tanpa gambar |
| `heroActions.ts`, `arenaMotor.ts` | Urutan jurus dan gerak kaki, tanpa gambar |
| `../adventure/duelPoses.ts` | Pose tiap jurus |
| `arenaRig.ts`, `cameraFx.ts`, `scenes.ts` | Kamera saat duel, guncangan, adegan pembuka dan penutup |
| `stage/` | Arena, langit, laut, cahaya, dan pengolahan gambar akhir. Warna 20 wilayah ada di `moods.ts`; yang ke-21 untuk nyawa kedua Samorg |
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

- `npm test`. `duel.test.mjs` memeriksa gerak, waktu jurus, adegan, dan tombol. `sound.test.mjs` memeriksa kerasnya suara, sambungan, dan nada. `survival.test.mjs` memeriksa aturan duel, dan `abyss.test.mjs` memeriksa kelima bos palung dan ketiga senjata baru, `king.test.mjs` memeriksa Samorg.
- `npm run build` memeriksa tipe lalu membangun situs.
- Setelah mengubah efek atau tampilan, mainkan minimal wilayah 1, 12, 16, 19, dan 20: satu yang terang, dua yang penuh efek, satu yang gelap, dan yang langitnya berganti di tengah duel.
