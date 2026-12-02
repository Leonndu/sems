# Database migrations

Gunakan schema awal hanya sekali pada database baru. Untuk database production yang sudah ada, jalankan migration secara berurutan setelah backup:

1. `db_energy_counter_migration.sql`
2. `db_measured_at_migration.sql`
3. `db_security_and_tariff_migration.sql`
4. `add_anomaly_protection.sql`

Jalankan seluruh schema dan migration dengan satu command:

```bash
npm run migrate
```

Runner otomatis membuat database, menjalankan `000_initial_schema.sql`, lalu migration berikutnya secara berurutan. Tabel `schema_migrations` mencegah migration yang sudah berhasil dijalankan diulang.
