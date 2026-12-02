# Konfigurasi keamanan SEMS

Perubahan ini tidak mengubah pin, nama relay, atau konfigurasi PZEM. Sebelum server dijalankan, isi environment variable berikut:

```text
DB_HOST=localhost
DB_USER=<user-database>
DB_PASSWORD=<password-database>
DB_NAME=db_monitoring_listrik
SEMS_API_TOKEN=<token-random-minimal-32-karakter>
SEMS_ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
SEMS_STALE_SECONDS=120
```

`SEMS_STALE_SECONDS` mengatur batas bersama untuk status sensor/perangkat dan tampilan daya real-time. Nilai bawaan adalah 120 detik.

Pada `POST /api/power-readings`, `energy` dari ESP32 diperlakukan sebagai counter kumulatif PZEM. Server menyimpan baseline per beban di `energy_counters`, menghitung delta secara transaksional, lalu menyimpan energi kumulatif hari ini pada `power_readings.energy` dan total berkelanjutan pada `power_readings.total_energy`. Nilai counter yang menurun dianggap reset; nilai baru setelah reset dihitung sekali.

Endpoint mutasi berikut meminta `Authorization: Bearer <SEMS_API_TOKEN>` atau header `X-API-Key`:

- `POST/PUT /api/relay/control`
- `POST /api/relay/bulk`
- `POST /api/loads/heartbeat`
- `POST /api/power-readings`
- `POST/PATCH /api/pzem/reset`

ESP32 perlu menambahkan header token pada setiap request ke endpoint tersebut sebelum firmware dipasang. Token tidak boleh dikomit ke repository atau ditulis ke log.

Untuk database yang sudah ada, lakukan backup dan periksa schema terlebih dahulu. Jalankan migration dengan urutan berikut sebelum deploy kode baru:

1. `db_energy_counter_migration.sql` — menambahkan `total_energy` dan membuat `energy_counters`.
2. `db_security_and_tariff_migration.sql` — membuat `tariff_history` dan `pzem_reset_events`.

Keduanya menggunakan operasi non-destruktif dan tidak menghapus data, tetapi tetap perlu backup karena perubahan schema bergantung pada versi MySQL dan foreign key yang sudah ada. Baris energi lama tetap dipakai sebagai baseline saat perangkat mengirim data berikutnya.

Reset PZEM hanya meminta firmware mereset counter fisik dan mencatat acknowledgment. Histori pembacaan serta `energy_counters.total_energy` tetap tersimpan. Firmware membatasi percobaan reset per event dan menerapkan cooldown ketika salah satu PZEM gagal.

Dashboard browser belum memiliki mekanisme sesi/token yang aman. Untuk production, gunakan reverse proxy/session auth atau mekanisme provisioning token khusus dashboard sebelum mengaktifkan `SEMS_API_TOKEN`; jangan menaruh token production permanen di JavaScript publik.

Untuk development lokal dengan MySQL lokal, gunakan `npm run dev`. `server.local.js` mengisi koneksi `localhost/root/db_monitoring_listrik` hanya sebagai konfigurasi development dan mengizinkan endpoint mutasi tanpa token hanya pada proses development lokal. Jangan gunakan mode ini untuk production.
