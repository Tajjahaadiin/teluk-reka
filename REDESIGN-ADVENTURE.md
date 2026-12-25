# Teluk Reka: Arus Balik — rancangan adventure v0.1

Status: usulan desain, belum diimplementasikan. Desktop lebih dahulu. Rencana ini mengganti arah kampanye di GAMEPLAY.md, bukan menghapus eksperimen atau progres lama.

## Janji permainan

Kamu adalah Little Aquanaut, penyelamat kecil yang melawan badai dengan peralatan selam. Pulihkan jalur pulang kapal riset sebelum gelombang berikutnya. Urgensi berasal dari kejadian di depan pemain, bukan hitung mundur global. Tidak ada musuh yang harus dibunuh. Biota adalah petunjuk arah, penghuni yang perlu dilindungi, dan tanda bahwa habitat pulih.

Pertahankan bentuk figur enamel, teluk tropis dan empat sektor. Ganti suasana seragam dengan kontras lokal: sisi aman berwarna hangat, sisi terganggu kebiruan dengan buih miring, kain tertarik angin, dan garis bahaya berarsir. Setelah pulih, awan membuka, perahu bergerak dan penghuni kembali bekerja. Jangan membuat seluruh dunia gelap demi ketegangan.

**Siklus inti:** lihat kejadian → baca pola → pilih posisi → hindari atau tangkis → gunakan alat saat terbuka → lihat perubahan → temukan rute baru. Hadiah utama adalah kemampuan dan akses, bukan angka. Ilmu dipakai ketika bertindak; nama konsep muncul sesudah pemain mengalaminya.

## Lima menit pembuka: Tali yang Hampir Putus

| Waktu sasaran | Aksi pemain | Arahan dunia dan respons |
|---|---|---|
| 0–20 dtk | Bergerak dari dermaga dan dekati ujung tali | Kapten menahan gulungan, pelampung menarik tali, satu kait berkilau. Tidak ada menu pembuka. |
| 20–60 dtk | E mengambil alat Arus dari dudukan kait | Kapten menunjuk bagian dermaga yang akan tersapu. Gelombang pertama hanya mendorong. |
| 1–2 mnt | Menghindar ke sisi kering atau berlindung di balik peti | Jejak busa memberi arah dan waktu. Setelah sapuan, simpul menyala; tembak untuk melepas lilitan. |
| 2–3 mnt | Ikuti pelampung ke jembatan barat | Ilmuwan melambai lalu berlari ke tepian. Pemain yang mendahuluinya tidak dipaksa kembali. |
| 3–5 mnt | Stabilkan pelampung utara dan selatan di Laguna | Satu ancaman diatasi dengan posisi, satunya dengan waktu pulsa. Air reda, lampu hijau, ikan muncul, jalan pintas ke bukit terbuka. |

Urutan di atas adalah sasaran ritme, bukan cutscene atau tenggat. Jika jarak antarlokasi menghabiskan waktu, pindahkan pertemuan pertama ke mulut jembatan. Di prototipe cukup sampai satu pelampung pulih.

## Gerak dan kamera

| Input desktop | Perilaku yang diusulkan |
|---|---|
| WASD | Gerak delapan arah relatif kamera; A/D bergeser, bukan memutar tubuh. Karakter menghadap arah gerak kecuali saat membidik. |
| Mouse | Putar kamera bebas; klik untuk menangkap kursor, Esc melepas. Sediakan drag sebagai alternatif. |
| Shift | Sprint, otomatis berhenti saat mengarahkan alat. Tidak memakai stamina berjalan. |
| Space | Lompat pendek, naik otomatis di bibir rendah yang ditandai. |
| Ctrl / tombol samping mouse | Mengelak sesuai arah gerak, mundur bila diam. Satu kali per 0,9 dtk. Bisa dipetakan ulang. |
| Klik kanan / Q | Bidik dari bahu / pindah sisi bahu. Bidik boleh ditahan atau toggle. |
| Klik kiri | Pulsa alat; tanpa bidikan gunakan bantuan sasaran terbatas di depan. Jangan memicu klik-untuk-berjalan. |
| E | Satu aksi sesuai sasaran: bicara, ambil, pasang, putar. Tidak otomatis membuka percakapan. |
| F | Pindai; munculkan jejak arus dan objek yang relevan selama 3 detik. |
| 1–3 / roda mouse | Pilih modul yang sudah diperoleh. Sembunyikan sebelum punya modul kedua. |
| M / J / Esc | Peta / jurnal / tutup lapisan teratas atau jeda. Kembalikan fokus tanpa menembakkan alat. |

Gunakan kamera ikuti dengan rotasi bebas, transisi bahu saat membidik, koreksi dinding sebelum kamera menembusnya. Kamera tetap untuk tinjauan peta; pemilih kamera C dipindah ke pengaturan. Pertahankan kontrol keyboard penuh, sensitivitas, pembalikan Y, bantuan bidik dan reduced motion. Tanpa pointer lock permainan tetap berfungsi.

Urutan perilaku: gerak → ancang-ancang → aksi → pemulihan. Izinkan mengelak untuk membatalkan bidikan. Respons kaki, badan condong saat belok, pose menahan dorongan, selang menyusul gerakan. Masukan lompat disimpan sekitar 120 ms; izinkan lompat hingga 100 ms sesudah meninggalkan tepi. Nilai awal untuk uji, bukan angka final. Lompat memerlukan permukaan pendaratan dan tes lintasan; jangan menjadikan gerak vertikal kosmetik yang bisa menembus pagar. Air dalam memulangkan pemain ke pijakan aman; berenang bebas dan menyelam bukan cakupan pertama.

## Bertarung melawan lingkungan

**Alat Arus** terpasang di pergelangan. Dalam satu pertemuan, pemain harus memilih antara menghindar untuk mencari posisi aman atau menghadapi arus untuk membuka kesempatan lebih cepat. Tidak ada serangan yang menargetkan satwa.

1. **Peringatan** 1,4 dtk: air tertarik, garis busa bergerigi dan panah lantai menunjukkan arah sapuan. Bahaya dari luar layar mendapat tanda tepi.
2. **Sapuan** 0,6 dtk: lintasan yang ditandai tersapu. Menghindar, keluar jalur, atau berlindung aman. Pulsa berlawanan arah saat puncak mencapai lingkar bidik memecah gelombang lokal; toleransi awal ±250 ms. Tangkisan adalah bonus, bukan satu-satunya cara menang.
3. **Kesempatan** 3 dtk: pengunci pelampung terbuka. Bidik dan tembak satu pulsa. Tangkisan berhasil langsung membuka pengunci lebih lama. Tembakan terlalu dini memantul dengan penanda pelindung, bukan mengurangi progres.
4. **Hasil:** pengunci berubah bentuk, lampu menyala stabil, zona bahaya menyusut permanen. Bila gagal, pola berulang dengan petunjuk yang lebih jelas. Jangan mengulang dialog.

Tiga segmen integritas kostum. Satu sapuan memberi paling banyak satu kerusakan dan dorongan terbatas. Pada nol, kembali ke pos aman terakhir dengan alat dan target yang sudah pulih tetap tersimpan. Dalam mode santai, peringatan lebih panjang dan dorongan tanpa kerusakan. Hentikan bahaya saat dialog penuh atau peta terbuka. Jangan memunculkan bahaya tepat saat pemain kembali dari jeda.

### Variasi sektor

| Sektor | Ancaman dan tindakan khas | Konsekuensi terlihat |
|---|---|---|
| Dermaga Reka | Sapuan air, berlindung di balik peti, bebaskan tali | Kapten melepas tali dan membuka jalur jembatan |
| Laguna Koral | Baca fase gelombang dan tangkis dengan pulsa | Pelampung stabil, habitat pulih, dapat modul prisma |
| Bukit Suar | Sorot kabut dengan prisma, sejajarkan pantulan di sela hembusan | Berkas suar membuka jalur pandang ke galangan, dapat modul tambat |
| Galangan Timur | Peti berayun; kaitkan kabel dan pindahkan titik beban agar derek seimbang | Jalur pelayaran bebas dan kapal memasuki teluk |
| Finale: Mata Arus | Gunakan suar untuk mencari jalur, pecah ombak, tambatkan kapal | Kapal sungguh merapat, NPC berkumpul, teluk tetap bisa dijelajahi |

Jalur cerita pertama berpemandu; eksplorasi keempat pulau tetap terbuka. Jika alat belum didapat, tunjukkan sumber alat pada objek, bukan tembok tak terlihat. Kapsul menjadi rekaman opsional yang memberi petunjuk jalan pintas. Tiga eksperimen lama, tiket dan finale radio tetap di **Mode Lab**; tidak ada kewajiban mengerjakan kuis setelah aksi yang sama.

## UI dan keterbacaan

Bahasa visual: instrumen selam analog, kuningan tipis, kaca laut dan aksen koral. Hilangkan bar kontrol permanen, logo besar, panel ganda peta dan daftar stempel dari layar bermain. Satu peta dengan tab jurnal. Jangan tampilkan bilah nyawa musuh untuk ombak.

```text
 ◇ ◇ ◇                 B  ── ◈ 42 m ──  U           [M] Peta
                    Stabilkan pelampung utara

                          ◈
                      [E] Kaitkan

                 (karakter)                      Pulsa ◔
```

- **Eksplorasi:** tujuan pendek memudar setelah dibaca. Kompas hanya memberi satu arah yang dipilih. Integritas hilang saat aman dan penuh.
- **Objek jauh:** siluet, gerak, satu kilau sesekali. Hanya tujuan terlacak boleh punya panah tepi layar. Jika terhalang, arahkan ke belokan yang bisa ditempuh, bukan menembus tebing.
- **Jarak menengah (±8 m):** hologram kecil dengan bentuk berbeda: balon percakapan untuk NPC, berlian berlubang untuk alat, segitiga berarsir untuk bahaya. Partikel mengalir ke objek hanya saat pemindaian.
- **Dekat (±2 m):** satu garis tepi dan kata kerja spesifik, misalnya `[E] Tahan katup`. Pilih berdasarkan garis pandang, arah pandang dan jarak. Pertahankan target selama 200 ms agar label tidak berkedip. Objek tertutup tidak bisa diaktifkan.
- **Saat bahaya:** sembunyikan prompt nonpenting, tampilkan lintasan di permukaan dan indikator kesiapan alat di bidikan. Konfirmasi berhasil lewat perubahan bentuk, ikon centang dan reaksi fisik, bukan warna saja. Versi reduced motion tanpa getaran, kilatan atau panah memantul.

## NPC sebagai rekan

Setiap NPC punya pekerjaan, pemicu memperhatikan, respons bahaya, aksi bantuan, dan kegiatan sesudah misi. Kepala mengikuti pemain sebelum badan berputar; beri jeda tatapan dan arahkan tangan ke objek. Panggil sekali, bukan setiap kali melintasi radius. Percakapan pendek muncul dekat pembicara dengan nama dan teks terbaca; gunakan dialog penuh hanya untuk pilihan. Kamera tetap menunjukkan objek. Pemain bisa berjalan pergi, melewati atau membaca ulang.

- **Kapten** menahan gulungan, memberi contoh berlindung, kemudian menambatkan kapal.
- **Ilmuwan** mengukur air, tersentak saat tali menegang, menandai puncak gelombang dan membantu menarik tali. Contoh: “Lihat busa putih itu? Begitu melewati cincin, tembak!” Setelah berhasil: “Talinya sudah kendur. Lihat, ikannya kembali.” Jika pemain lebih dulu memperbaiki, langsung akui hasilnya.
- **Droid** bergerak ke posisi pantul dan memproyeksikan arah, tidak mengikuti pemain terus-menerus.
- **Teknisi** mengamankan area ayunan dan memindahkan beban saat diberi aba-aba.

## Rencana produksi dan gerbang keputusan

| Tahap | Hasil yang harus bisa dimainkan | Syarat sebelum lanjut |
|---|---|---|
| P0 — ruang uji | Salinan arena dermaga dan jembatan dengan kontrol, kamera, tabrakan, objek latihan | Berlari, melompat, menghindar, membidik, keluar menu tanpa salah aksi atau menembus pagar |
| P1 — keterbacaan | Satu NPC, satu alat, satu prompt, UI eksplorasi dan pemindaian | Pemain baru tahu benda pertama yang perlu disentuh tanpa membuka peta |
| P2 — Laguna | Satu sapuan, perlindungan, tangkisan, satu pelampung, respons Ilmuwan dan checkpoint | Dua strategi kemenangan berhasil, gagal bisa pulih, reload tidak mengulang hasil |
| P3 — pembukaan lengkap | Dermaga hingga Laguna, dua pelampung dan transisi cuaca | Lima pemain baru diuji; perbaiki bagian yang membingungkan sebelum ekspansi |
| P4 — ekspansi | Bukit, Galangan, finale kapal, Mode Lab, migrasi dan pemolesan | Satu perjalanan penuh dengan rendering aktif, penyimpanan dan aksesibilitas teruji |

Pisahkan rute prototipe dan penyimpanan adventure dari data lama. Jangan menghapus dunia sebelumnya untuk menguji rancangan baru. Gunakan kembali model, terrain, LOD, rumus sains, atlas dan aset biota. Pisahkan input, simulasi, presentasi dan data progres; NPC, bahaya serta HUD harus membaca status misi yang sama. Larang navigasi otomatis selama serangan; di area aman sediakan sebagai bantuan opsional. Tunda inventaris kompleks, crafting, pertarungan makhluk hidup, dunia tambahan dan multiplayer.

**Uji keputusan:** target 4/5 pemain berinteraksi dalam 20 detik tanpa arahan, 4/5 menghindari sapuan kedua, 4/5 dapat menjelaskan penyebab air reda tanpa membaca jurnal. Catat waktu, salah input, titik kehilangan arah dan kenyamanan kamera. Ukur frame time p50/p95 dan draw calls di desktop yang sama saat tenang, sapuan dan pemulihan; sasaran ≤80 calls termasuk efek dan pembaruan bayangan, bukan jaminan FPS. Batasi partikel, gunakan ulang efek, ukur ulang bila melampaui anggaran. Ini kriteria desain, bukan hasil uji.
