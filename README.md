# SEMS — Monitoring Listrik

## Mulai di Sini

Bagian di bawah ini berisi setup lokal, migration database, dan deployment VPS.

## Panduan Setup

## Menjalankan Lokal (Development)

### 1. Persiapan Database

Pastikan user MySQL dari `.env` memiliki izin membuat database dan tabel. Schema awal dan seluruh migration dijalankan dengan satu command:

```bash
npm run migrate
```

Untuk membuat data uji satu hari pada 3 Desember 2026:

```bash
npm run seed:demo
```

### 2. Konfigurasi Database Lokal

Konfigurasi lokal maupun production dibaca dari file `.env`.

### 3. Install Dependensi & Jalankan

```bash
npm install
npm start              # menjalankan server dari konfigurasi .env
# atau untuk restart otomatis saat development:
npm run dev
```

Server berjalan di: `http://localhost:3000`
Dashboard: `http://localhost:3000/dashboard`

`npm start` membaca seluruh konfigurasi dari `.env`. Pastikan MySQL aktif dan database sudah dibuat.

### 4. Konfigurasi ESP32

Buka `esp32_demo_sender.ino`, ubah:

```cpp
const char* WIFI_SSID     = "NAMA_WIFI";
const char* WIFI_PASSWORD = "PASSWORD_WIFI";
const char* SERVER_URL    = "http://192.168.1.10:3000"; // ← IP laptop
```

Cari IP laptop: Windows → `ipconfig` | Linux/Mac → `ip a`

---

## Deploy ke VPS (PM2)

Project ini tidak membutuhkan `npm run build`. Dashboard adalah file statis dan backend dijalankan langsung oleh Node.js.

```bash
npm ci
cp .env.example .env
nano .env
npm install -g pm2
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```

Port default production adalah `8080` dan dapat diubah melalui `PORT` di `.env`. Server bind ke `0.0.0.0`, sehingga dapat menerima koneksi dari reverse proxy atau jaringan VPS. Buka `http://IP-VPS:8080/dashboard` untuk pengujian langsung.

Untuk production yang memakai domain, gunakan Nginx sebagai reverse proxy dari port 80/443 ke `127.0.0.1:8080`. Dengan demikian pengguna cukup membuka domain tanpa menulis port.

## Database production

Untuk database production yang sudah berisi data, lakukan backup terlebih dahulu. `npm run migrate` mencatat migration yang sudah berhasil di tabel `schema_migrations` dan tidak mengulanginya.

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

cPanel Phusion Passenger menggunakan `server.js`.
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

Ambang tetap untuk status perangkat, status sensor, dan total daya real-time adalah 120 detik. Nilai ini diatur langsung di `utils/dataQuality.js` agar konfigurasi VPS tidak perlu mengaturnya ulang.

Interval heartbeat mengikuti sketch yang dipakai. Periksa `HEARTBEAT_INTERVAL_MS` pada `esp32_demo_sender.ino` atau `HEARTBEAT_INTERVAL` pada `esp32_pzem_monitoring.ino` sebelum mengubah ambang server.

# sems
