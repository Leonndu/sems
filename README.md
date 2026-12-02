# SEMS — Monitoring Listrik

## Mulai di Sini

- [Panduan Penggunaan SEMS](PANDUAN_PENGGUNA.md): cara menggunakan dashboard, pengaturan, relay, grafik, dan catatan operasional.
- [Panduan Training Pengguna](PANDUAN_TRAINING.md): agenda praktik, latihan peserta, cek pemahaman, dan checklist fasilitator.

Bagian di bawah ini berisi ringkasan setup lokal dan hosting. Detail penggunaan perangkat dan keselamatan ada di panduan penggunaan.

## Panduan Setup

## Menjalankan Lokal (Development)

### 1. Persiapan Database

Buat database MySQL di lokal, lalu import schema:

```bash
mysql -u root -p < db_monitoring_listrik_full.sql
```

File `db_monitoring_listrik_full.sql` adalah satu-satunya file SQL proyek. File ini membuat database beserta seluruh tabel, kolom, dan data awal relay yang dibutuhkan project.

Untuk database lama yang sudah berisi data, lakukan backup terlebih dahulu. Import file ini pada database kosong atau setelah memastikan struktur database lama kompatibel; script menggunakan `CREATE TABLE IF NOT EXISTS` dan tidak menghapus histori.

### 2. Konfigurasi Database Lokal

`server.local.js` menggunakan default `localhost`, user `root`, password kosong, dan database `db_monitoring_listrik`. Jika konfigurasi MySQL lokal berbeda, atur environment variable `DB_HOST`, `DB_USER`, `DB_PASSWORD`, dan `DB_NAME` sebelum menjalankan server.

### 3. Install Dependensi & Jalankan

```bash
npm install
npm start              # server lokal, sama seperti: node server.local.js
# atau untuk restart otomatis saat development:
npm run dev
```

Server berjalan di: `http://localhost:3000`
Dashboard: `http://localhost:3000/dashboard`

`npm start` memakai konfigurasi development lokal (`localhost`, user MySQL `root`, database `db_monitoring_listrik`). Pastikan MySQL lokal aktif dan database tersebut sudah dibuat. Jika kredensial berbeda, atur `DB_HOST`, `DB_USER`, `DB_PASSWORD`, dan `DB_NAME` sebelum menjalankan server.

### 4. Konfigurasi ESP32

Buka `esp32_demo_sender.ino`, ubah:

```cpp
const char* WIFI_SSID     = "NAMA_WIFI";
const char* WIFI_PASSWORD = "PASSWORD_WIFI";
const char* SERVER_URL    = "http://192.168.1.10:3000"; // ← IP laptop
```

Cari IP laptop: Windows → `ipconfig` | Linux/Mac → `ip a`

---

## Deploy ke Hosting (cPanel + Phusion Passenger)

### 1. Konfigurasi Database cPanel

Atur environment variable pada konfigurasi aplikasi Node.js cPanel/Passenger. Nama menu dapat berbeda antar penyedia hosting:

```
DB_HOST     = localhost
DB_USER     = cpanel_username_dbuser
DB_PASSWORD = password_database
DB_NAME     = cpanel_username_db_monitoring
```

Simpan kredensial di konfigurasi environment hosting, bukan di repository.

### 2. File Entry Point

cPanel Phusion Passenger menggunakan `server.js` (bukan `server.local.js`).
`server.js` sudah dikonfigurasi untuk Passenger (export app, tanpa `listen`), dan tetap mewajibkan environment variable database di atas. Untuk menjalankannya secara manual dengan environment production, gunakan `npm run start:production`.

### 3. Konfigurasi ESP32 untuk Hosting

Ganti `SERVER_URL` di `esp32_demo_sender.ino`:

```cpp
const char* SERVER_URL = "http://monitoring.namadomainku.com";
```

Sketch ESP32 saat ini memakai `WiFiClient` untuk HTTP biasa. Jika server hanya menerima HTTPS, sketch perlu diadaptasi ke klien TLS seperti `WiFiClientSecure` dan dikonfigurasi dengan benar sebelum digunakan.

---

## Logika Status "Terhubung / Tidak Terhubung"

Status koneksi di navbar dashboard ditentukan oleh kolom `last_seen` di tabel `loads`.

- **Terhubung**: setidaknya satu relay melaporkan heartbeat dalam ambang waktu server.
- **Tidak Terhubung**: tidak ada relay yang melaporkan heartbeat dalam ambang tersebut.

Ambang bawaan bersama untuk status perangkat, status sensor, dan total daya real-time adalah 120 detik. Ubah melalui environment variable `SEMS_STALE_SECONDS`:

```text
SEMS_STALE_SECONDS=120
```

Interval heartbeat mengikuti sketch yang dipakai. Periksa `HEARTBEAT_INTERVAL_MS` pada `esp32_demo_sender.ino` atau `HEARTBEAT_INTERVAL` pada `esp32_pzem_monitoring.ino` sebelum mengubah ambang server.

# sems
