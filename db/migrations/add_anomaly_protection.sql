ALTER TABLE loads
  ADD COLUMN anomaly_protection TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN baseline_watt DECIMAL(10,2) DEFAULT NULL,
  ADD COLUMN anomaly_threshold_pct DECIMAL(5,2) NOT NULL DEFAULT 30.00,
  ADD COLUMN anomaly_baseline_updated_at DATETIME DEFAULT NULL;

CREATE TABLE IF NOT EXISTS anomaly_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  load_id INT NOT NULL,
  baseline_watt DECIMAL(10,2),
  triggered_watt DECIMAL(10,2),
  triggered_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_load_id (load_id),
  INDEX idx_triggered_at (triggered_at)
);
