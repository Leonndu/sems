-- Non-destructive migration for existing databases.
USE db_monitoring_listrik;
SET @has_measured_at := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'power_readings' AND COLUMN_NAME = 'measured_at');
SET @sql := IF(@has_measured_at = 0, 'ALTER TABLE power_readings ADD COLUMN measured_at DATETIME NULL AFTER power_factor', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
