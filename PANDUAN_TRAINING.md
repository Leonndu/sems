c# Panduan Training Pengguna SEMS

Materi ini dirancang untuk sesi praktik sekitar 45 menit. Tujuan training bukan mengajarkan perakitan listrik, melainkan memastikan pengguna bisa membaca dashboard, mengendalikan relay dengan hati-hati, dan mengetahui kapan perlu meminta bantuan admin/teknisi.

## Tujuan Sesi

Setelah sesi, peserta diharapkan mampu:

1. Menjelaskan arti status koneksi dan status relay.
2. Menemukan data utama pada Panel Utama.
3. Membuka dan menyimpan Pengaturan tarif/batas.
4. Menyalakan atau mematikan satu relay yang benar.
5. Membuka Riwayat dan Rekap, lalu menjelaskan data yang ditampilkan.
6. Menjelaskan risiko Reset PZEM dan kapan harus meminta persetujuan.

## Persiapan Fasilitator

- Pastikan dashboard dapat dibuka dan server/database/ESP32 memberikan data yang sesuai untuk sesi.
- Siapkan akun/perangkat browser peserta bila pengaturan per peserta diperlukan. Pengaturan tarif disimpan di browser, tidak dibagikan otomatis ke perangkat lain.
- Untuk latihan kendali, gunakan sistem demo atau satu beban uji yang aman. Jangan memakai aksi massal pada beban nyata tanpa izin dan pemeriksaan keselamatan.
- **Jangan menjalankan Reset PZEM sebagai latihan biasa.** Tombol itu menghapus data pembacaan tersimpan dan meminta reset pencacah perangkat.
- Siapkan alamat dashboard, daftar nama relay yang benar di lokasi, dan kontak admin/teknisi.

## Agenda 45 Menit

| Waktu | Kegiatan |
| --- | --- |
| 0-5 menit | Tujuan sistem, aturan keselamatan, dan bedanya status koneksi dengan status lampu. |
| 5-12 menit | Tur Panel Utama: biaya, daya, status HEMAT/WASPADA/BOROS, bahasa, dan tema. |
| 12-20 menit | Praktik membuka Settings, memilih tarif yang benar, mengatur batas, menyimpan, dan melihat konfirmasi. |
| 20-30 menit | Praktik mengendalikan satu relay uji, membaca status, durasi, dan detail sensor. Perlihatkan Aksi Relay tanpa menjalankan ke beban nyata. |
| 30-37 menit | Praktik membaca grafik Monitoring, Riwayat 24 jam, dan memilih bulan/tahun di Rekap. |
| 37-42 menit | Simulasi troubleshooting: koneksi terputus, grafik kosong, atau perintah relay gagal. |
| 42-45 menit | Cek pemahaman, tanya jawab, dan pengingat Reset PZEM. |

Durasi dapat disesuaikan. Beri lebih banyak waktu untuk praktik langsung, bukan penjelasan istilah teknis.

## Latihan Peserta

### Latihan 1: Kenali status

Minta peserta menemukan:

- Status **Terhubung/Tidak Terhubung** di bagian atas.
- Status **MENYALA/MATI** pada kartu relay.
- Nilai biaya, daya, dan status konsumsi di Panel Utama.

**Lulus bila:** peserta dapat menjelaskan bahwa status koneksi perangkat tidak sama dengan status lampu.

### Latihan 2: Atur Settings

Pada perangkat latihan, minta peserta membuka ⚙️, memilih golongan tarif yang diberikan fasilitator, mengubah salah satu batas, lalu menekan **Simpan Settings**.

**Lulus bila:** dialog menutup, toast sukses muncul, dan tanggal/jam update tampil otomatis. Ingatkan bahwa pengaturan tersimpan di browser tersebut.

### Latihan 3: Kendali relay aman

Dengan satu beban uji yang disetujui, minta peserta menyalakan dan mematikan satu relay berdasarkan nama yang disebut fasilitator. Minta mereka menunggu status berubah dan mengamati label durasi.

**Lulus bila:** peserta memilih relay yang benar, memeriksa hasil perintah, dan tidak menganggap tombol berhasil bila dashboard menampilkan kegagalan.

### Latihan 4: Temukan data historis

Minta peserta membuka Riwayat, berpindah antara resolusi waktu, lalu membuka Rekap dan memilih bulan/tahun.

**Lulus bila:** peserta dapat menyebutkan bahwa Riwayat merangkum 24 jam terakhir, sedangkan Rekap menampilkan periode bulanan.

## Cek Pemahaman

1. Apa beda **Tidak Terhubung** dan relay **MATI**?
2. Mengapa pilihan tarif perlu diperiksa sebelum membaca angka rupiah?
3. Apakah pengaturan tarif dari browser fasilitator otomatis berlaku di browser peserta?
4. Apa dampak tombol Reset PZEM?
5. Apa langkah pertama saat relay tidak merespons?

**Jawaban yang diharapkan:** koneksi menjelaskan heartbeat perangkat, sedangkan relay menjelaskan status beban; tarif memengaruhi estimasi biaya; pengaturan tersimpan per browser; reset menghapus riwayat pembacaan dan mereset pencacah; periksa nama/status relay, koneksi perangkat/server, lalu minta bantuan admin/teknisi bila belum pulih.

## Checklist Peserta

- [ ] Dapat membuka dashboard dan berpindah halaman.
- [ ] Dapat membedakan status koneksi dari status relay.
- [ ] Dapat mengubah Settings dan mengenali konfirmasi berhasil.
- [ ] Dapat mengendalikan satu relay yang telah ditentukan dengan aman.
- [ ] Dapat membuka Riwayat dan Rekap.
- [ ] Memahami bahwa Reset PZEM menghapus data lama.
- [ ] Mengetahui siapa yang harus dihubungi untuk gangguan perangkat atau jaringan.

## Penutup untuk Fasilitator

Minta peserta mengulang alur satu kali tanpa bantuan. Catat hal yang belum dipahami, nama/nomor relay yang digunakan di lokasi, serta kontak dukungan. Jangan memberikan akses kendali kepada pengguna yang belum memahami risiko beban dan prosedur keselamatan lokasi.

## Pembaruan untuk trainer

Jelaskan bahwa **DATA TERAKHIR SUDAH LAMA** bukan berarti lampu mati; artinya pembacaan sensor terakhir terlalu lama untuk dianggap realtime. Pada Jadwal, checkbox berarti ulangi setiap hari. Jika tidak dicentang, jadwal berjalan satu kali pada tanggal yang dipilih. Pilihan tindakan dapat berupa Matikan lampu atau Nyalakan lampu.
