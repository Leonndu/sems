-- Safe to run on new or existing databases.
SET @schema_name := DATABASE();

SET @sql := IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @schema_name AND TABLE_NAME = 'loads' AND COLUMN_NAME = 'anomaly_protection') = 0, 'ALTER TABLE loads ADD COLUMN anomaly_protection TINYINT(1) NOT NULL DEFAULT 0', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql := IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @schema_name AND TABLE_NAME = 'loads' AND COLUMN_NAME = 'baseline_watt') = 0, 'ALTER TABLE loads ADD COLUMN baseline_watt DECIMAL(10,2) DEFAULT NULL', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql := IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @schema_name AND TABLE_NAME = 'loads' AND COLUMN_NAME = 'anomaly_threshold_pct') = 0, 'ALTER TABLE loads ADD COLUMN anomaly_threshold_pct DECIMAL(5,2) NOT NULL DEFAULT 30.00', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @sql := IF((SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @schema_name AND TABLE_NAME = 'loads' AND COLUMN_NAME = 'anomaly_baseline_updated_at') = 0, 'ALTER TABLE loads ADD COLUMN anomaly_baseline_updated_at DATETIME DEFAULT NULL', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

CREATE TABLE IF NOT EXISTS anomaly_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  load_id INT NOT NULL,
  baseline_watt DECIMAL(10,2),
  triggered_watt DECIMAL(10,2),
  triggered_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_anomaly_load_id (load_id),
  INDEX idx_anomaly_triggered_at (triggered_at)
);
