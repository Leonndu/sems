-- Non-destructive migration. Backup first; safe to rerun.
USE db_monitoring_listrik;
SET @has_total_energy := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'power_readings' AND COLUMN_NAME = 'total_energy');
SET @sql := IF(@has_total_energy = 0, 'ALTER TABLE power_readings ADD COLUMN total_energy DECIMAL(14,6) NULL DEFAULT NULL AFTER energy', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
CREATE TABLE IF NOT EXISTS energy_counters (
  load_id INT UNSIGNED NOT NULL, device_id VARCHAR(100) NOT NULL,
  last_energy DECIMAL(14,6) NOT NULL DEFAULT 0, total_energy DECIMAL(14,6) NOT NULL DEFAULT 0,
  baseline_valid TINYINT(1) NULL DEFAULT NULL,
  daily_energy DECIMAL(14,6) NOT NULL DEFAULT 0, unallocated_energy DECIMAL(14,6) NOT NULL DEFAULT 0, energy_date DATE NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (load_id), KEY idx_energy_counters_device (device_id),
  CONSTRAINT fk_energy_counters_load FOREIGN KEY (load_id) REFERENCES loads(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
SET @has_unallocated_energy := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'energy_counters' AND COLUMN_NAME = 'unallocated_energy');
SET @sql := IF(@has_unallocated_energy = 0, 'ALTER TABLE energy_counters ADD COLUMN unallocated_energy DECIMAL(14,6) NOT NULL DEFAULT 0 AFTER daily_energy', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @has_baseline_valid := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'energy_counters' AND COLUMN_NAME = 'baseline_valid');
SET @sql := IF(@has_baseline_valid = 0, 'ALTER TABLE energy_counters ADD COLUMN baseline_valid TINYINT(1) NULL DEFAULT NULL AFTER last_energy', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
