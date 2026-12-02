-- Non-destructive migration. Run after db_energy_counter_migration.sql and backup.
USE db_monitoring_listrik;
SET @has_reset_request_id := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pzem_commands' AND COLUMN_NAME = 'reset_request_id');
SET @sql := IF(@has_reset_request_id = 0, 'ALTER TABLE pzem_commands ADD COLUMN reset_request_id BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER reset_request', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
CREATE TABLE IF NOT EXISTS tariff_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, tariff_plan VARCHAR(32) NOT NULL,
  customer_group VARCHAR(32) NULL, tariff_per_kwh DECIMAL(12,4) NOT NULL,
  effective_from DATETIME NOT NULL, effective_until DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id), KEY idx_tariff_period (effective_from, effective_until)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
SET @has_customer_group := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tariff_history' AND COLUMN_NAME = 'customer_group');
SET @sql := IF(@has_customer_group = 0, 'ALTER TABLE tariff_history ADD COLUMN customer_group VARCHAR(32) NULL AFTER tariff_plan', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
CREATE TABLE IF NOT EXISTS pzem_reset_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, request_id BIGINT UNSIGNED NOT NULL, requested_at DATETIME NOT NULL,
  applied_at DATETIME NULL, requested_by VARCHAR(128) NOT NULL,
  meter_before_json JSON NULL, meter_after_json JSON NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'requested',
  PRIMARY KEY (id), KEY idx_reset_requested_at (requested_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
INSERT INTO pzem_commands (id, reset_request, reset_request_id) VALUES (1, 0, 0) ON DUPLICATE KEY UPDATE id = id;
SET @has_event_request_id := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pzem_reset_events' AND COLUMN_NAME = 'request_id');
SET @sql := IF(@has_event_request_id = 0, 'ALTER TABLE pzem_reset_events ADD COLUMN request_id BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
