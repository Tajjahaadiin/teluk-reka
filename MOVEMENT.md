# Gerak Little Aquanaut — Adventure

Referensi: [Animost, 3D Character Movement: Tools, Techniques, and Animation Essentials](https://animost.com/tutorials/3d-character-movement/). Artikel membedakan fase kaki menapak dan melewati kaki penopang dalam siklus jalan, serta persiapan, lepas landas, dan reaksi saat mendarat dalam lompatan. Daftar aksi latihan berasal dari brief pemain, bukan daftar fitur yang diwajibkan artikel.

## Penerapan dan uji rasa gerak

- Di `src/adventure/main.ts`, gunakan perpindahan nyata setelah koreksi tabrakan untuk menggerakkan langkah. Di `src/adventure/motions.ts`, padukan ayunan tangan, perpindahan berat badan dan tinggi langkah. Bandingkan jalan dan lari dari samping; amati apakah telapak bergeser saat menapak.
- Orbit adalah mode awal. Tekan C untuk Ikuti. Uji maju, belok, lalu mundur saat membidik. Kamera seharusnya tidak terus berputar ketika pemain mundur.
- Uji Shift + Space dan S + Space di bidang datar. Periksa apakah pose awal, putaran, dan pemulihan terbaca tanpa helm menembus lantai.
- Esc → Latihan gerak → Lanjutkan memutar satu aksi. Latihan hanya memeriksa pose; pukulan tidak menguji kerusakan, menggantung tidak menguji deteksi tepian, dan menyelam tidak menguji fisika air.
