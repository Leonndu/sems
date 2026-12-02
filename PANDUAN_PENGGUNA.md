# Panduan Penggunaan SEMS

SEMS (Smart Energy Monitoring System) membantu pengguna melihat pemakaian listrik, memantau relay, dan membaca ringkasan energi. Panduan ini mencakup penggunaan dashboard serta catatan operasional untuk admin dan teknisi.

## 1. Gambaran Singkat

Sistem terdiri dari:

- **Dashboard web** untuk melihat angka, status relay, grafik, riwayat, dan rekap.
- **Server Node.js** yang menyediakan halaman dashboard dan API.
- **Database MySQL** untuk menyimpan data relay dan pembacaan sensor.
- **ESP32** yang mengirim pembacaan PZEM dan heartbeat ke server. Sketch perangkat nyata juga menerima status relay dari server.
- **Aplikasi Android (Capacitor)** sebagai pembungkus WebView. Konfigurasinya tetap memerlukan alamat server yang dapat dijangkau perangkat.

Ada dua sketch dengan fungsi berbeda. `esp32_demo_sender.ino` mengirim data sensor **dummy** dan heartbeat untuk uji dashboard; sketch ini tidak mengendalikan relay fisik. `esp32_pzem_monitoring.ino` membaca PZEM dan menjalankan relay fisik sesuai status dari server.

## 2. Membuka Dashboard

Pastikan server, database, dan ESP32 sudah berjalan. Buka alamat dashboard yang diberikan admin, biasanya:

- Lokal pada komputer server: `http://localhost:3000/dashboard/`
- Dari komputer lain di jaringan: `http://ALAMAT-IP-SERVER:3000/dashboard/`

Alamat `localhost` hanya menunjuk ke perangkat yang sedang membuka browser. Untuk ponsel atau komputer lain, gunakan alamat server yang dapat dijangkau melalui jaringan.

## 3. Mengenali Bagian Dashboard

Navigasi utama memiliki halaman berikut:

| Halaman | Kegunaan |
| --- | --- |
| **Panel Utama** | Ringkasan biaya hari ini, daya, status konsumsi, dan pengaturan tarif. |
| **Kontrol** | Status dan tombol kendali masing-masing relay. |
| **Monitoring** | Grafik perubahan daya dan biaya secara berkala. |
| **Riwayat** | Grafik energi dan tegangan selama 24 jam terakhir. |
| **Rekap** | Grafik energi dan tegangan bulanan; pilih bulan dan tahun. |

Panel Utama juga menampilkan target biaya bulanan, rekomendasi penghematan berdasarkan pemakaian, dan perbandingan lampu dengan konsumsi tertinggi.

Di bagian atas tersedia jam, status koneksi, pilihan bahasa ID/EN, tema terang/gelap, dan tombol ⚙️ untuk pengaturan.

### Status koneksi

Label **Terhubung** berarti setidaknya satu relay melaporkan perangkatnya aktif. **Tidak Terhubung** berarti tidak ada relay yang melaporkan heartbeat dalam batas waktu server. Nilai bawaan pada kode server saat ini adalah 120 detik; admin dapat mengubahnya. Status ini berbeda dari status lampu **MENYALA/MATI**.

### Ringkasan konsumsi

- **Total Energi / Rp terpakai** menunjukkan estimasi biaya konsumsi hari ini.
- **Daya Aktif** menunjukkan daya saat ini dalam watt.
- Status **HEMAT**, **WASPADA**, atau **BOROS** dibandingkan dengan batas rupiah pada Pengaturan.
- Label dan grafik diperbarui otomatis, tetapi masing-masing data dapat memiliki jeda pembaruan yang berbeda.

## 4. Mengatur Tarif dan Batas Rupiah

1. Tekan tombol ⚙️ di kanan atas.
2. Pilih daya/tarif PLN yang sesuai dengan golongan listrik lokasi.
3. Isi batas **WASPADA** dan **BOROS** dalam rupiah.
4. Tekan **Simpan Settings**. Dialog akan menutup dan pesan berhasil akan muncul.

Tanggal dan jam pembaruan tarif diisi otomatis ketika Settings disimpan. Tarif yang tersedia di dashboard:

| Pilihan daya | Tarif pada dashboard |
| --- | ---: |
| 450 VA | Rp 415/kWh |
| 900 VA | Rp 1.352/kWh |
| 1.300 VA | Rp 1.444,70/kWh |
| 2.200 VA | Rp 1.444,70/kWh |
| 3.500 VA ke atas | Rp 1.699,53/kWh |

Batas awal adalah Rp 50.000 untuk WASPADA dan Rp 100.000 untuk BOROS. Jika batas BOROS lebih kecil daripada batas WASPADA, aplikasi menyimpannya setidaknya sebesar batas WASPADA.

**Catatan:** pengaturan tarif dan batas disimpan di penyimpanan browser perangkat tersebut, bukan di database. Atur ulang pada browser/perangkat lain bila diperlukan. Nilai rupiah merupakan estimasi dashboard berdasarkan tarif yang dipilih, bukan tagihan resmi PLN. Pastikan golongan dan tarif dikonfirmasi sebelum memakai angka untuk pelaporan.

## 5. Mengendalikan Relay

Di bagian **Kontrol**, setiap kartu relay menampilkan nama beban, status, daya, biaya sejak dinyalakan, dan durasi. Nama bawaan pada database adalah In-lite, Osram, Philips, Hannochs, dan Nerolight.

- Tekan **Nyalakan Lampu** atau **Matikan Lampu** pada kartu yang sesuai.
- Saat relay menyala, label durasi berjalan. Saat mati, dashboard menampilkan durasi sesi terakhir.
- Buka **Lihat Detail** untuk informasi sensor seperti tegangan, arus, frekuensi, dan faktor daya.
- Status kontrol diperbarui dari server. Bila permintaan gagal, periksa koneksi server dan ESP32 sebelum mencoba lagi.

Tombol **Aksi Relay** menyediakan:

- **Hidup semua**: menyalakan semua relay.
- **Hidup 3** atau **Hidup 2**: menyalakan jumlah relay tersebut secara acak.
- **Matikan semua**: mematikan semua relay.

Gunakan aksi massal hanya setelah memastikan beban yang terhubung aman untuk dinyalakan atau dimatikan. Untuk pemeriksaan awal, gunakan satu beban uji yang aman.

### Jadwal mati otomatis

Tekan **Jadwal** pada kartu relay, aktifkan jadwal, pilih jam mati, lalu simpan. Jadwal dijalankan oleh server sehingga tetap aktif walau dashboard atau browser ditutup.

## 6. Membaca Grafik, Riwayat, dan Rekap

### Monitoring

Grafik utama menunjukkan perubahan daya total dan biaya kumulatif. Data diperbarui otomatis; grafik dapat tampak terlambat dibanding status relay karena interval pembaruan berbeda.

### Riwayat

Halaman **Riwayat** berisi pemakaian energi dan tegangan selama 24 jam terakhir. Pilih resolusi **Per Jam** atau **Per 30 Menit** untuk mengubah pengelompokan data. Jika tidak ada pembacaan sensor tersimpan, grafik mungkin kosong.

### Rekap

Pada halaman **Rekap**, pilih bulan dan tahun. Grafik menampilkan ringkasan energi dan rata-rata tegangan untuk periode tersebut. Rekap bergantung pada pembacaan yang tersimpan di database.

Pada grafik yang mendukungnya, gunakan roda mouse atau gestur pinch untuk zoom; klik ganda untuk mengembalikan tampilan awal.

### Target dan notifikasi

- Isi **Target Hemat Bulan Ini** pada Settings untuk memantau perkiraan biaya akhir bulan.
- Rekomendasi hemat dan perbandingan lampu muncul bila data penggunaan sudah cukup.
- Notifikasi progres harian muncul saat penggunaan mendekati atau melewati batas. Ringkasan mingguan tampil pada hari Senin bila data tersedia.

## 7. Reset PZEM: Baca Sebelum Menekan

Tombol **Reset PZEM** bukan tombol refresh. Saat dijalankan, server menghapus pembacaan untuk hari ini dan meminta ESP32 mereset pencacah energi PZEM. Total akumulasi energi server tetap dipertahankan; pembacaan dari hari sebelumnya tidak dihapus.

Pembacaan hari ini yang dihapus tidak lagi tersedia pada grafik dan rekap harian. Gunakan reset hanya bila memang direncanakan.

## 8. Jika Ada Masalah

| Gejala | Yang dapat diperiksa |
| --- | --- |
| Status **Tidak Terhubung** | Pastikan ESP32 mendapat daya, tersambung ke Wi-Fi yang benar, dan memakai alamat IP/domain server yang dapat dijangkau. Periksa Serial Monitor untuk hasil koneksi dan HTTP. |
| Relay tidak berubah | Pastikan server/database aktif dan relay yang dipilih tersedia. Pada perangkat nyata, periksa komunikasi ESP32 serta rangkaian oleh teknisi. Jangan mengulang perintah massal tanpa memastikan status beban. |
| Angka/grafik kosong | Pastikan ESP32 mengirim data dan database memiliki pembacaan. Sketch demo hanya menghasilkan data dummy; sketch PZEM memerlukan sensor dan library yang benar. |
| Angka rupiah berbeda di perangkat lain | Tarif disimpan per browser. Periksa pilihan tarif dan batas pada perangkat yang sedang digunakan. |
| Data hari ini hilang setelah reset | Reset PZEM menghapus pembacaan hari ini. Data dari hari sebelumnya dan total akumulasi server tetap tersimpan. |
| Halaman tidak bisa dibuka | Pastikan server Node berjalan, alamat dan port benar, serta firewall mengizinkan akses dari perangkat tersebut. Periksa endpoint kesehatan di `/health` bila tersedia. |

## 9. Setup Lokal untuk Admin/Teknisi

### Prasyarat

- Node.js dan npm.
- MySQL yang dapat diakses dari komputer server.
- Arduino IDE bila akan memprogram ESP32.

### Database dan server

1. Buat database `db_monitoring_listrik` di MySQL.
2. Jalankan isi file `db_monitoring_listrik_fix.sql` pada database tersebut. Schema membuat tabel relay, perintah PZEM, pembacaan daya, dan lima relay bawaan.
3. Atur `DB_HOST`, `DB_USER`, `DB_PASSWORD`, dan `DB_NAME` sebagai environment variable, atau sesuaikan konfigurasi lokal di `db/index.js`. Jangan memasukkan kata sandi produksi ke repository.
4. Dari folder project, jalankan:

   ```bash
   npm install
   npm run dev
   ```

5. Buka `http://localhost:3000/dashboard/`. Server lokal dijalankan oleh `server.local.js`; `server.js` adalah entry point untuk Passenger dan tidak menjalankan `listen()` sendiri.

Pada PowerShell, environment variable untuk sesi terminal dapat diatur seperti berikut sebelum `npm run dev`:

```powershell
$env:DB_HOST = "localhost"
$env:DB_USER = "root"
$env:DB_PASSWORD = "ISI_PASSWORD_MYSQL"
$env:DB_NAME = "db_monitoring_listrik"
npm run dev
```

### ESP32 demo

1. Buka `esp32_demo_sender.ino` di Arduino IDE.
2. Isi nama dan kata sandi Wi-Fi.
3. Ganti `SERVER_URL` dengan IP komputer server di jaringan lokal, misalnya `http://192.168.1.10:3000`. Jangan gunakan `localhost` pada ESP32.
4. Hubungkan ESP32 dan komputer ke jaringan yang sama, unggah sketch, lalu buka Serial Monitor pada 115200 baud.

Sketch demo mengirim angka sensor buatan dan heartbeat. Ini berguna untuk mencoba grafik/koneksi; bukan pengganti sensor PZEM dan tidak menguji kendali relay fisik.

### ESP32 dengan PZEM dan relay

Sketch `esp32_pzem_monitoring.ino` menggunakan library Arduino `PZEM004Tv30` dan `ArduinoJson`. Isi kredensial Wi-Fi serta `API_BASE` dengan alamat server yang dapat dijangkau ESP32. Pin dan sambungan sensor/relay mengikuti perangkat yang digunakan; jangan mengubah atau memasang rangkaian berdasarkan panduan teks ini saja.

**Keselamatan:** pemasangan PZEM dan relay dapat melibatkan tegangan listrik berbahaya. Matikan dan amankan sumber listrik sebelum pekerjaan, gunakan diagram rangkaian yang telah diverifikasi, dan serahkan pemasangan/pemeriksaan ke teknisi yang kompeten. Jangan menyentuh terminal listrik saat bertegangan.

### Hosting dan Android

- Hosting cPanel menggunakan `server.js` sebagai entry point Passenger. Atur environment variable database melalui pengaturan aplikasi Node.js hosting dan pastikan URL server ESP32 sesuai domain yang aktif. Gunakan HTTPS yang dikonfigurasi dengan benar sebelum membuka layanan ke internet.
- Kedua sketch ESP32 saat ini memakai `WiFiClient` untuk HTTP biasa. Server HTTPS memerlukan adaptasi TLS yang benar, misalnya memakai `WiFiClientSecure`; mengganti URL menjadi `https://` saja tidak cukup.
- `capacitor.config.json` saat ini menunjuk ke `http://localhost:3000/dashboard/`. Pada ponsel fisik, `localhost` berarti ponsel itu sendiri, bukan laptop/server. Ubah ke alamat server yang dapat dijangkau perangkat sebelum membangun aplikasi Android, lalu sinkronkan konfigurasi Capacitor.
- API proyek saat ini belum menunjukkan lapisan login/otorisasi. Batasi penggunaan ke jaringan tepercaya; jangan mengekspos kendali relay/reset ke internet publik sebelum menambahkan pengamanan akses.

## 10. Referensi File

- `dashboard/index.html`: panel utama dan kontrol.
- `dashboard/history.html`: riwayat 24 jam.
- `dashboard/recap.html`: rekap bulanan.
- `dashboard/app.js`: data, kendali, grafik, dan pengaturan UI.
- `server.local.js`: server development lokal.
- `server.js`: aplikasi Express untuk Passenger.
- `db_monitoring_listrik_fix.sql`: schema dan relay awal.
- `esp32_demo_sender.ino`: pengirim data dummy.
- `esp32_pzem_monitoring.ino`: sketch sensor PZEM dan relay.

## Pembaruan fitur dan istilah

- **ONLINE** berarti pembacaan sensor terbaru.
- **DATA TERAKHIR SUDAH LAMA** berarti data pernah diterima, tetapi terlalu lama untuk dianggap realtime. Waktu di sampingnya adalah jam, menit, detik, tanggal, bulan, dan tahun pembacaan terakhir.
- **DATA BELUM TERSEDIA** berarti belum ada pembacaan sensor yang dapat digunakan.
- **Biaya Hari Ini** adalah perkiraan biaya; **Energi Hari Ini** adalah jumlah kWh yang terukur.

Pada menu **Jadwal**, pilihan **Yang dilakukan** menentukan apakah lampu dinyalakan atau dimatikan. Checkbox **Ulangi jadwal setiap hari** dicentang berarti jadwal berulang setiap hari. Jika tidak dicentang, jadwal hanya berjalan satu kali pada tanggal yang dipilih. Jadwal tetap berjalan saat dashboard ditutup.

Nomor penerima notifikasi WhatsApp dapat diisi dari menu Pengaturan dengan format internasional tanpa tanda `+`, misalnya `6281234567890`. Notifikasi baru aktif setelah batas rupiah, tarif, dan nomor disimpan.
