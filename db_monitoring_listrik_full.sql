CREATE DATABASE IF NOT EXISTS `db_monitoring_listrik`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `db_monitoring_listrik`;

CREATE TABLE IF NOT EXISTS `loads` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(100) NOT NULL,
  `relay_status` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `last_seen` DATETIME NULL DEFAULT NULL,
  `last_on_at` DATETIME NULL DEFAULT NULL,
  `last_off_at` DATETIME NULL DEFAULT NULL,
  `last_on_duration_sec` INT UNSIGNED NULL DEFAULT NULL,
  `anomaly_protection` TINYINT(1) NOT NULL DEFAULT 0,
  `baseline_watt` DECIMAL(10,2) NULL DEFAULT NULL,
  `anomaly_threshold_pct` DECIMAL(5,2) NOT NULL DEFAULT 30.00,
  `anomaly_baseline_updated_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_loads_last_seen` (`last_seen`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `relay_schedules` (
  `load_id` INT UNSIGNED NOT NULL,
  `enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `action` ENUM('on','off') NOT NULL DEFAULT 'off',
  `repeat_daily` TINYINT(1) NOT NULL DEFAULT 1,
  `run_date` DATE NULL DEFAULT NULL,
  `time` VARCHAR(5) NULL DEFAULT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`load_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `pzem_commands` (
  `id` INT UNSIGNED NOT NULL,
  `reset_request` TINYINT(1) NOT NULL DEFAULT 0,
  `reset_request_id` BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `power_readings` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `load_id` INT UNSIGNED NOT NULL,
  `voltage` DECIMAL(8,2) NULL DEFAULT NULL,
  `current` DECIMAL(10,4) NULL DEFAULT NULL,
  `power` DECIMAL(12,3) NULL DEFAULT NULL,
  `energy` DECIMAL(14,6) NULL DEFAULT NULL,
  `total_energy` DECIMAL(14,6) NULL DEFAULT NULL,
  `frequency` DECIMAL(7,3) NULL DEFAULT NULL,
  `power_factor` DECIMAL(6,4) NULL DEFAULT NULL,
  `measured_at` DATETIME NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_power_readings_load_created` (`load_id`, `created_at`),
  KEY `idx_power_readings_created` (`created_at`),
  CONSTRAINT `fk_power_readings_load`
    FOREIGN KEY (`load_id`) REFERENCES `loads` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `energy_counters` (
  `load_id` INT UNSIGNED NOT NULL,
  `device_id` VARCHAR(100) NOT NULL,
  `last_energy` DECIMAL(14,6) NOT NULL DEFAULT 0,
  `baseline_valid` TINYINT(1) NOT NULL DEFAULT 0,
  `total_energy` DECIMAL(14,6) NOT NULL DEFAULT 0,
  `daily_energy` DECIMAL(14,6) NOT NULL DEFAULT 0,
  `unallocated_energy` DECIMAL(14,6) NOT NULL DEFAULT 0,
  `energy_date` DATE NOT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`load_id`),
  KEY `idx_energy_counters_device` (`device_id`),
  CONSTRAINT `fk_energy_counters_load`
    FOREIGN KEY (`load_id`) REFERENCES `loads` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `anomaly_logs` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `load_id` INT NOT NULL,
  `baseline_watt` DECIMAL(10,2) NULL DEFAULT NULL,
  `triggered_watt` DECIMAL(10,2) NULL DEFAULT NULL,
  `triggered_at` DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_load_id` (`load_id`),
  KEY `idx_triggered_at` (`triggered_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `tariff_history` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tariff_plan` VARCHAR(32) NOT NULL,
  `customer_group` VARCHAR(32) NULL,
  `tariff_per_kwh` DECIMAL(12,4) NOT NULL,
  `effective_from` DATETIME NOT NULL,
  `effective_until` DATETIME NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_tariff_period` (`effective_from`, `effective_until`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `pzem_reset_events` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `requested_at` DATETIME NOT NULL,
  `request_id` BIGINT UNSIGNED NOT NULL,
  `applied_at` DATETIME NULL DEFAULT NULL,
  `requested_by` VARCHAR(128) NOT NULL,
  `meter_before_json` JSON NULL,
  `meter_after_json` JSON NULL,
  `status` VARCHAR(24) NOT NULL DEFAULT 'requested',
  PRIMARY KEY (`id`),
  KEY `idx_reset_requested_at` (`requested_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO `loads` (`id`, `name`, `relay_status`)
VALUES
  (1, 'In-lite', 0),
  (2, 'Osram', 0),
  (3, 'Philips', 0),
  (4, 'Hannochs', 0),
  (5, 'Nerolight', 0)
ON DUPLICATE KEY UPDATE `id` = `id`;

INSERT INTO `pzem_commands` (`id`, `reset_request`)
VALUES (1, 0)
ON DUPLICATE KEY UPDATE `id` = `id`;
