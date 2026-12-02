# Data Postman Manual — Jam 05.00 sampai 20.00

## Endpoint

```http
POST http://localhost:3000/api/power-readings
Content-Type: application/json
```

Pada mode development, token API tidak wajib. Jika server meminta token, tambahkan header berikut:

```http
x-api-token: TOKEN_ANDA
```

## Cara penggunaan

Kirim body JSON di bawah satu per satu sesuai urutan jam. Jangan mengubah nilai `energy` menjadi lebih kecil karena nilai tersebut adalah energi kumulatif meter.

Jika `load_id` 1 dan 2 tidak tersedia, ganti dengan ID yang ada di tabel `loads`.

## Body jam 05.00

```json
{
  "device_id": "POSTMAN-MANUAL-001",
  "readings": [
    { "load_id": 1, "voltage": 220.5, "current": 1.20, "power": 264.6, "energy": 0.100, "frequency": 50.0, "power_factor": 0.95 },
    { "load_id": 2, "voltage": 221.0, "current": 0.80, "power": 176.8, "energy": 0.060, "frequency": 50.0, "power_factor": 0.94 }
  ]
}
```

## Body untuk jam berikutnya

Gunakan body yang sama seperti di atas, lalu ganti dua nilai `energy` sesuai tabel berikut. Kirim mulai dari jam 06.00 sampai 20.00 secara berurutan.

| Jam | `load_id` 1 | `load_id` 2 |
|---|---:|---:|
| 06.00 | 0.220 | 0.130 |
| 07.00 | 0.390 | 0.220 |
| 08.00 | 0.580 | 0.320 |
| 09.00 | 0.790 | 0.430 |
| 10.00 | 1.020 | 0.550 |
| 11.00 | 1.270 | 0.680 |
| 12.00 | 1.540 | 0.820 |
| 13.00 | 1.830 | 0.970 |
| 14.00 | 2.140 | 1.130 |
| 15.00 | 2.470 | 1.300 |
| 16.00 | 2.820 | 1.480 |
| 17.00 | 3.190 | 1.670 |
| 18.00 | 3.580 | 1.870 |
| 19.00 | 3.990 | 2.080 |
| 20.00 | 4.420 | 2.300 |

Contoh body untuk jam 20.00:

```json
{
  "device_id": "POSTMAN-MANUAL-001",
  "readings": [
    { "load_id": 1, "voltage": 220.5, "current": 1.20, "power": 264.6, "energy": 4.420, "frequency": 50.0, "power_factor": 0.95 },
    { "load_id": 2, "voltage": 221.0, "current": 0.80, "power": 176.8, "energy": 2.300, "frequency": 50.0, "power_factor": 0.94 }
  ]
}
```

Estimasi biaya hari ini akan dihitung otomatis dari energi yang masuk berdasarkan tarif yang tersimpan di aplikasi.

> Catatan: endpoint saat ini menyimpan waktu saat request diterima. Pengiriman manual ini mengisi total energi hari ini, tetapi tidak mengubah timestamp menjadi jam 05.00–20.00 secara historis.
