# Teluk Reka — Sinyal Pulang

**Arah:** petualangan sains santai. Pemain menjadi pemandu kapal riset, bukan sekadar pengumpul stempel. Tidak ada nyawa, batas waktu, atau hukuman kehilangan koleksi.

## Alur dan prioritas

1. **Pandu kapal (iterasi pertama).** Pertahankan empat kapsul dan tiga eksperimen yang bisa dikerjakan dalam urutan bebas. Di dekat Kapten, buka radio. Stabilkan gelombang, pantulkan sinyal, lalu turunkan pelampung dengan derek. Setiap keputusan benar memajukan kapal pada jalur di panel. Jika keliru, jelaskan akibatnya dan izinkan mencoba lagi dari tahap tersebut. Pemain lama dapat mengulang tanpa kehilangan gelar. Tahap radio bersifat sementara selama sesi; hanya penyelesaian akhir disimpan.
2. **Laguna sebagai sektor percontohan.** Saat mendekati Ilmuwan, tawarkan percakapan singkat: mengapa pelampung oleng? Tampilkan dua lokasi pengamatan dengan riak berbeda. Pemain memilih satu, memeriksa gelombang di Mesin Pasang dan melihat pelampung stabil setelah berhasil. Kriteria: satu perubahan terlihat dari dunia 3D, tetap terlihat setelah muat ulang, tanpa perlu membuka jurnal. Gunakan status eksperimen yang sudah ada, bukan syarat progres baru.
3. **Dampak di seluruh teluk.** Ulangi pola amati → coba → lihat hasil, tetapi ubah aksinya: di utara pemain membidik penerima suar, di timur pemain menempatkan beban pada derek. Tambahkan respons Droid/Teknisi dan kapal merapat setelah final. Uji semua urutan sektor, termasuk eksperimen yang selesai lewat akses cepat sebelum kapsul ditemukan.
4. **Ekspedisi naturalis opsional.** Kamera observasi untuk mencatat biota di tiga habitat. Beri petunjuk dari perilaku, bukan koordinat persis. Temuan membuka sketsa dan fakta di jurnal; duplikat tidak menambah hitungan. Tidak wajib untuk menuntaskan cerita.
5. **Pascacerita: giliran jaga.** Kapten menawarkan satu dari tiga tugas dengan kondisi baru (arah sinar, beban, fase awal). Hanya buat kombinasi yang terbukti punya solusi. Medali untuk solusi mandiri tanpa petunjuk, bukan untuk kecepatan. Progres utama dan koleksi tidak boleh berubah ketika mengulang.

## Uji sebelum menambah konten

- `npm test` dan `npm run build`. Desktop: `npm run dev`, mainkan dari awal, lalu uji lagi dengan progres tersimpan. Coba jawaban salah, Escape, buka kembali, tamatkan, muat ulang, ulangi, lalu hapus progres.
- Jaga akses keyboard, jalur cepat, reduced motion dan penyimpanan sementara. Jangan menambah draw call 3D untuk panel radio. Ukur kembali biaya render saat menambah efek sektor, sasaran ≤80 per frame di rute yang diuji.
- Lima pemain baru tanpa instruksi: ukur aksi pertama dan pembukaan eksperimen pertama secara terpisah (sasaran ≤20 detik). Setelah bermain, tanya apa yang berubah karena tindakan mereka. Jika pemain hanya menyebut stempel, prioritaskan umpan balik dunia sebelum misi tambahan. Belum ada hasil uji manusia.
