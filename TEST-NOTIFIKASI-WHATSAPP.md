# Panduan Tes Integrasi Notifikasi WhatsApp

Perintah di bawah tidak menembak fungsi WhatsApp secara langsung. Script menyiapkan kondisi database lalu mengirim pembacaan melalui endpoint `/api/power-readings`, seperti alur ESP32 sebenarnya. Controller kemudian memutuskan apakah notifikasi perlu dikirim.

Pastikan `.env` berisi konfigurasi Meta berikut:

```env
WA_ENABLED=true
WA_ACCESS_TOKEN=token_baru_dari_meta
WA_PHONE_NUMBER_ID=1525070354021408
WA_RECIPIENT_PHONE=6285600721976
WA_GRAPH_VERSION=v25.0
```

Token jangan ditulis di file ini, jangan dikirim lewat chat, dan jangan di-commit ke Git.

## Menjalankan tes

Jalankan perintah dari folder proyek `monitoring-listrik-clean`.

### Tes anomali

```bash
npm run test:whatsapp -- anomaly --load-id 1
```

Daftar `load_id`:

```text
1 = In-lite
2 = Osram
3 = Philips
4 = Hannochs
5 = Nerolight
```

Contoh untuk Philips:

```bash
npm run test:whatsapp -- anomaly --load-id 3
```

Pesan berisi daya normal, daya terukur, batas anomali, waktu, dan keterangan bahwa relay dimatikan otomatis.

### Tes ambang biaya waspada

```bash
npm run test:whatsapp -- threshold --level warn
```

### Tes ambang biaya tinggi

```bash
npm run test:whatsapp -- threshold --level danger
```

### Melihat bantuan

```bash
npm run test:whatsapp -- help
```

## Catatan cooldown

Tes anomali memiliki cooldown 15 menit. Tes ambang biaya dan sensor memiliki cooldown 30 menit. Jika perintah kedua tidak mengirim pesan, tunggu cooldown atau restart proses Node untuk mengosongkan state sementara.

## Menjalankan aplikasi setelah konfigurasi

Setelah `.env` diubah, restart aplikasi agar konfigurasi baru terbaca:

```bash
npm start
```

Jika menggunakan PM2:

```bash
pm2 restart monitoring-listrik --update-env
```

Notifikasi WhatsApp tidak mengirim notifikasi relay maupun status sensor. Kontrol relay dan status sensor tetap ditampilkan melalui dashboard. Tes ini tidak menghapus database; skenario `anomaly` hanya mengubah konfigurasi protection pada load yang dipilih dan `threshold` menambahkan pembacaan uji.

