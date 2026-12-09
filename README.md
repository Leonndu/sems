# SEMS — Deploy ke VPS

Project ini berjalan langsung dengan Node.js dan PM2. Tidak membutuhkan `npm run build` seperti Next.js.

## 1. Masuk ke folder project

```bash
cd monitoring-listrik-clean
```

## 2. Pastikan Node.js dan MySQL tersedia

Gunakan Node.js modern, minimal Node.js 18 atau lebih baru.

```bash
node -v
npm -v
mysql --version
```

## 3. Buat file `.env`

```bash
cp .env.example .env
nano .env
```

Isi sesuai VPS:

```env
NODE_ENV=production
PORT=8080
HOST=0.0.0.0

DB_HOST=localhost
DB_USER=user_database
DB_PASSWORD=password_database
DB_NAME=db_monitoring_listrik
```

`.env` adalah konfigurasi asli VPS dan jangan di-commit ke Git.

## 4. Install dependency

```bash
npm ci
```

Tidak perlu menjalankan `npm run build`.

## 5. Buat database dan seluruh tabel

User MySQL pada `.env` harus memiliki izin membuat database dan tabel.

```bash
npm run migrate
```

Migration otomatis membuat database, schema awal, seluruh tabel, dan tabel pencatatan `schema_migrations`.

## 6. Tes aplikasi sementara

```bash
npm start
```

Buka:

```text
http://IP-VPS:8080/dashboard
```

Tekan `Ctrl+C` setelah aplikasi berhasil diuji.

## 7. Jalankan dengan PM2

```bash
npm install -g pm2
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```

Cek status dan log:

```bash
pm2 status
pm2 logs monitoring-listrik
```

## 8. Domain dan Nginx (opsional)

Untuk memakai domain dan HTTPS, arahkan Nginx ke port yang sama dengan `.env`, misalnya `127.0.0.1:8080`. Pengguna kemudian membuka:

```text
https://domain-anda.com/dashboard
```

Jika belum memakai Nginx, akses langsung melalui `http://IP-VPS:8080/dashboard`.

## 9. Firmware ESP32

Firmware ada di:

```text
firmware/EcoWatt_ESP32/EcoWatt_ESP32.ino
```

Sebelum upload ke ESP32, ubah WiFi dan URL server di file tersebut:

```cpp
const char* ssid = "NAMA_WIFI";
const char* password = "PASSWORD_WIFI";
#define SERVER_URL_HOSTING "https://domain-anda.com"
```

Firmware di-upload melalui Arduino IDE atau PlatformIO, bukan melalui PM2.

## Perintah penting

```bash
npm run migrate       # membuat/memperbarui database
npm start             # menjalankan manual
pm2 start ecosystem.config.cjs
pm2 restart monitoring-listrik
pm2 logs monitoring-listrik
pm2 save
```

Seeder demo memakai tanggal `2026-12-04` jika tanpa argumen. Tanggal lain dapat diberikan, misalnya `npm run seed:demo -- 2026-12-04`. Jangan menjalankannya di production kecuali memang ingin memasukkan data uji.
