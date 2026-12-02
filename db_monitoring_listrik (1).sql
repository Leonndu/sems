-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: localhost
-- Waktu pembuatan: 02 Des 2026 pada 13.56
-- Versi server: 10.4.32-MariaDB
-- Versi PHP: 8.1.25

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `db_monitoring_listrik`
--

-- --------------------------------------------------------

--
-- Struktur dari tabel `anomaly_logs`
--

CREATE TABLE `anomaly_logs` (
  `id` int(11) NOT NULL,
  `load_id` int(11) NOT NULL,
  `baseline_watt` decimal(10,2) DEFAULT NULL,
  `triggered_watt` decimal(10,2) DEFAULT NULL,
  `triggered_at` datetime DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Struktur dari tabel `audit_logs`
--

CREATE TABLE `audit_logs` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `actor` varchar(128) NOT NULL DEFAULT 'anonymous',
  `action` varchar(160) NOT NULL,
  `method` varchar(10) NOT NULL,
  `path` varchar(255) NOT NULL,
  `status_code` smallint(5) UNSIGNED NOT NULL,
  `ip_address` varchar(64) DEFAULT NULL,
  `duration_ms` int(10) UNSIGNED DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data untuk tabel `audit_logs`
--

INSERT INTO `audit_logs` (`id`, `actor`, `action`, `method`, `path`, `status_code`, `ip_address`, `duration_ms`, `created_at`) VALUES
(1, 'anonymous', 'PUT /api/notification-settings', 'PUT', '/api/notification-settings', 200, '::1', 8, '2026-10-21 13:17:59'),
(2, 'anonymous', 'PUT /api/notification-settings', 'PUT', '/api/notification-settings', 200, '::1', 10, '2026-10-21 13:22:55'),
(3, 'anonymous', 'PUT /api/notification-settings', 'PUT', '/api/notification-settings', 200, '::1', 4, '2026-10-21 13:28:19'),
(4, 'anonymous', 'PUT /api/notification-settings', 'PUT', '/api/notification-settings', 200, '::1', 3, '2026-10-21 13:32:12'),
(5, 'anonymous', 'PUT /api/notification-settings', 'PUT', '/api/notification-settings', 200, '::1', 2, '2026-10-21 13:32:16'),
(6, 'anonymous', 'POST /api/auth/login', 'POST', '/api/auth/login', 200, '::1', 54, '2026-10-21 13:32:50'),
(7, 'anonymous', 'POST /api/auth/login', 'POST', '/api/auth/login', 401, '::1', 51, '2026-10-21 13:34:11'),
(8, 'anonymous', 'POST /api/auth/login', 'POST', '/api/auth/login', 200, '::1', 49, '2026-10-21 13:34:16'),
(9, 'anonymous', 'PUT /api/notification-settings', 'PUT', '/api/notification-settings', 200, '::1', 2, '2026-10-21 13:34:20'),
(10, 'anonymous', 'PUT /api/notification-settings', 'PUT', '/api/notification-settings', 200, '::1', 3, '2026-10-21 13:34:42'),
(11, 'anonymous', 'POST /api/auth/login', 'POST', '/api/auth/login', 200, '::1', 52, '2026-10-21 13:37:55'),
(12, 'anonymous', 'PUT /api/notification-settings', 'PUT', '/api/notification-settings', 403, '::1', 3, '2026-10-21 13:38:00'),
(13, 'anonymous', 'PUT /api/notification-settings', 'PUT', '/api/notification-settings', 403, '::1', 3, '2026-10-21 13:38:04'),
(14, 'anonymous', 'PUT /api/notification-settings', 'PUT', '/api/notification-settings', 403, '::1', 7, '2026-10-21 13:40:17'),
(15, 'anonymous', 'PUT /api/notification-settings', 'PUT', '/api/notification-settings', 403, '::1', 2, '2026-10-21 13:43:54'),
(16, 'anonymous', 'POST /api/auth/login', 'POST', '/api/auth/login', 200, '::1', 57, '2026-10-21 13:44:11'),
(17, 'anonymous', 'PUT /api/notification-settings', 'PUT', '/api/notification-settings', 200, '::1', 5, '2026-10-21 13:44:12'),
(18, 'anonymous', 'POST /api/auth/login', 'POST', '/api/auth/login', 200, '::1', 52, '2026-10-21 13:45:45'),
(19, 'anonymous', 'POST /api/auth/login', 'POST', '/api/auth/login', 200, '::1', 53, '2026-10-21 13:50:45'),
(20, 'Leon', 'POST /api/relay/control', 'POST', '/api/relay/control', 200, '::1', 27, '2026-10-21 13:50:57'),
(21, 'anonymous', 'POST /api/auth/login', 'POST', '/api/auth/login', 200, '::1', 60, '2026-10-21 14:02:24'),
(22, 'Jehuda', 'PUT /api/notification-settings', 'PUT', '/api/notification-settings', 200, '::1', 36, '2026-10-21 14:02:32'),
(23, 'anonymous', 'POST /api/auth/login', 'POST', '/api/auth/login', 200, '::1', 59, '2026-10-21 14:05:10'),
(24, 'anonymous', 'POST /api/auth/logout', 'POST', '/api/auth/logout', 200, '::1', 4, '2026-10-21 14:05:38'),
(25, 'anonymous', 'POST /api/auth/login', 'POST', '/api/auth/login', 200, '::1', 53, '2026-10-21 14:05:40'),
(26, 'Jehuda', 'PATCH /api/users/2/toggle', 'PATCH', '/api/users/2/toggle', 200, '::1', 24, '2026-10-21 14:06:00'),
(27, 'Jehuda', 'PATCH /api/users/2/toggle', 'PATCH', '/api/users/2/toggle', 200, '::1', 22, '2026-10-21 14:06:01'),
(28, 'Jehuda', 'PATCH /api/users/2/toggle', 'PATCH', '/api/users/2/toggle', 200, '::1', 21, '2026-10-21 14:06:01'),
(29, 'Jehuda', 'PATCH /api/users/2/toggle', 'PATCH', '/api/users/2/toggle', 200, '::1', 21, '2026-10-21 14:06:01'),
(30, 'Jehuda', 'PATCH /api/users/2/toggle', 'PATCH', '/api/users/2/toggle', 200, '::1', 28, '2026-10-21 14:06:01'),
(31, 'Jehuda', 'PATCH /api/users/2/toggle', 'PATCH', '/api/users/2/toggle', 200, '::1', 22, '2026-10-21 14:06:02'),
(32, 'anonymous', 'POST /api/auth/logout', 'POST', '/api/auth/logout', 200, '::1', 1, '2026-10-21 14:06:29'),
(33, 'anonymous', 'POST /api/auth/login', 'POST', '/api/auth/login', 200, '::1', 46, '2026-10-21 14:06:30'),
(34, 'anonymous', 'POST /api/auth/login', 'POST', '/api/auth/login', 200, '::1', 59, '2026-10-21 14:09:39'),
(35, 'anonymous', 'POST /api/auth/login', 'POST', '/api/auth/login', 200, '::1', 55, '2026-10-21 14:21:42'),
(36, 'anonymous', 'POST /api/auth/logout', 'POST', '/api/auth/logout', 200, '::1', 2, '2026-10-21 14:24:25'),
(37, 'anonymous', 'POST /api/auth/login', 'POST', '/api/auth/login', 200, '::1', 60, '2026-10-21 14:24:26'),
(38, 'anonymous', 'POST /api/auth/login', 'POST', '/api/auth/login', 200, '::1', 63, '2026-10-21 14:26:37'),
(39, 'anonymous', 'POST /api/auth/login', 'POST', '/api/auth/login', 200, '::1', 68, '2026-10-21 14:33:04'),
(40, 'anonymous', 'POST /api/auth/login', 'POST', '/api/auth/login', 200, '::1', 53, '2026-10-21 15:19:12'),
(41, 'anonymous', 'POST /api/auth/login', 'POST', '/api/auth/login', 200, '::1', 63, '2026-10-22 05:15:41'),
(42, 'Jehuda', 'PUT /api/notification-settings', 'PUT', '/api/notification-settings', 200, '::1', 29, '2026-10-22 05:24:47'),
(43, 'Jehuda', 'POST /api/relay/bulk', 'POST', '/api/relay/bulk', 200, '::1', 5, '2026-10-22 05:32:04'),
(44, 'Jehuda', 'PATCH /api/users/4/toggle', 'PATCH', '/api/users/4/toggle', 200, '::1', 25, '2026-10-22 05:32:37'),
(45, 'Jehuda', 'PATCH /api/users/2/toggle', 'PATCH', '/api/users/2/toggle', 200, '::1', 22, '2026-10-22 05:32:38'),
(46, 'Jehuda', 'POST /api/users', 'POST', '/api/users', 201, '::1', 53, '2026-10-22 05:32:51'),
(47, 'Jehuda', 'PATCH /api/users/1/toggle', 'PATCH', '/api/users/1/toggle', 200, '::1', 23, '2026-10-22 05:32:57'),
(48, 'Jehuda', 'PATCH /api/users/5/toggle', 'PATCH', '/api/users/5/toggle', 200, '::1', 22, '2026-10-22 05:32:58'),
(49, 'Jehuda', 'PATCH /api/users/5/toggle', 'PATCH', '/api/users/5/toggle', 200, '::1', 21, '2026-10-22 05:32:59'),
(50, 'Jehuda', 'PATCH /api/users/5/toggle', 'PATCH', '/api/users/5/toggle', 200, '::1', 22, '2026-10-22 05:32:59'),
(51, 'Jehuda', 'PATCH /api/users/5/toggle', 'PATCH', '/api/users/5/toggle', 200, '::1', 21, '2026-10-22 05:33:01'),
(52, 'Jehuda', 'PATCH /api/users/1/toggle', 'PATCH', '/api/users/1/toggle', 200, '::1', 22, '2026-10-22 05:33:01'),
(53, 'anonymous', 'POST /api/auth/login', 'POST', '/api/auth/login', 200, '::1', 61, '2026-10-22 05:37:46'),
(54, 'anonymous', 'POST /api/auth/login', 'POST', '/api/auth/login', 200, '::1', 52, '2026-10-22 05:56:46'),
(55, 'anonymous', 'POST /api/auth/login', 'POST', '/api/auth/login', 200, '::1', 66, '2026-10-22 07:29:32');

-- --------------------------------------------------------

--
-- Struktur dari tabel `energy_counters`
--

CREATE TABLE `energy_counters` (
  `load_id` int(10) UNSIGNED NOT NULL,
  `device_id` varchar(100) DEFAULT NULL,
  `last_energy` decimal(12,6) NOT NULL DEFAULT 0.000000,
  `total_energy` decimal(12,6) NOT NULL DEFAULT 0.000000,
  `daily_energy` decimal(12,6) NOT NULL DEFAULT 0.000000,
  `energy_date` date NOT NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data untuk tabel `energy_counters`
--

INSERT INTO `energy_counters` (`load_id`, `device_id`, `last_energy`, `total_energy`, `daily_energy`, `energy_date`, `updated_at`) VALUES
(1, 'esp32-demo-01', 0.050000, 0.050000, 0.000000, '2026-11-15', '2026-11-15 09:33:36'),
(2, 'esp32-demo-01', 0.050000, 0.050000, 0.000000, '2026-11-15', '2026-11-15 09:33:36'),
(3, 'esp32-demo-01', 0.050000, 0.050000, 0.000000, '2026-11-15', '2026-11-15 09:33:36'),
(4, 'esp32-demo-01', 0.050000, 0.050000, 0.000000, '2026-11-15', '2026-11-15 09:33:36'),
(5, 'esp32-demo-01', 0.050000, 0.050000, 0.000000, '2026-11-15', '2026-11-15 09:33:36');

-- --------------------------------------------------------

--
-- Struktur dari tabel `loads`
--

CREATE TABLE `loads` (
  `id` int(10) UNSIGNED NOT NULL,
  `name` varchar(100) NOT NULL,
  `relay_status` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `last_seen` datetime DEFAULT NULL,
  `last_on_at` datetime DEFAULT NULL,
  `last_off_at` datetime DEFAULT NULL,
  `last_on_duration_sec` int(10) UNSIGNED DEFAULT NULL,
  `anomaly_protection` tinyint(1) NOT NULL DEFAULT 0,
  `baseline_watt` decimal(10,2) DEFAULT NULL,
  `anomaly_threshold_pct` decimal(5,2) NOT NULL DEFAULT 30.00,
  `anomaly_baseline_updated_at` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data untuk tabel `loads`
--

INSERT INTO `loads` (`id`, `name`, `relay_status`, `created_at`, `updated_at`, `last_seen`, `last_on_at`, `last_off_at`, `last_on_duration_sec`, `anomaly_protection`, `baseline_watt`, `anomaly_threshold_pct`, `anomaly_baseline_updated_at`) VALUES
(1, 'In-lite', 1, '2026-10-19 16:17:33', '2026-11-15 09:43:54', '2026-10-25 22:12:28', '2026-11-15 16:37:24', NULL, 389, 0, 20.00, 50.00, '2026-10-25 22:21:31'),
(2, 'Osram', 1, '2026-10-19 16:17:33', '2026-11-15 09:43:54', '2026-10-25 22:12:28', '2026-11-15 16:37:24', NULL, 389, 0, 20.00, 30.00, '2026-10-25 22:21:31'),
(3, 'Philips', 1, '2026-10-19 16:17:33', '2026-11-15 09:43:54', '2026-10-25 22:12:28', '2026-11-15 16:37:24', NULL, 389, 0, NULL, 30.00, NULL),
(4, 'Hannochs', 1, '2026-10-19 16:17:33', '2026-11-15 09:43:54', '2026-10-25 22:12:28', '2026-11-15 16:37:24', NULL, 389, 1, NULL, 50.00, NULL),
(5, 'Nerolight', 1, '2026-10-19 16:17:33', '2026-11-15 09:43:54', '2026-10-25 22:12:28', '2026-11-15 16:37:24', NULL, 389, 1, NULL, 15.00, NULL);

-- --------------------------------------------------------

--
-- Struktur dari tabel `notification_settings`
--

CREATE TABLE `notification_settings` (
  `id` tinyint(3) UNSIGNED NOT NULL,
  `warn_limit` decimal(14,2) NOT NULL DEFAULT 0.00,
  `danger_limit` decimal(14,2) NOT NULL DEFAULT 0.00,
  `tariff_per_kwh` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `notification_phone` varchar(24) NOT NULL DEFAULT '',
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data untuk tabel `notification_settings`
--

INSERT INTO `notification_settings` (`id`, `warn_limit`, `danger_limit`, `tariff_per_kwh`, `notification_phone`, `updated_at`) VALUES
(1, 50000.00, 100000.00, 1444.7000, '', '2026-10-22 05:24:47');

-- --------------------------------------------------------

--
-- Struktur dari tabel `power_readings`
--

CREATE TABLE `power_readings` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `load_id` int(10) UNSIGNED NOT NULL,
  `voltage` decimal(8,2) DEFAULT NULL,
  `current` decimal(10,4) DEFAULT NULL,
  `power` decimal(12,3) DEFAULT NULL,
  `energy` decimal(14,6) DEFAULT NULL,
  `total_energy` decimal(12,6) DEFAULT NULL,
  `frequency` decimal(7,3) DEFAULT NULL,
  `power_factor` decimal(6,4) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data untuk tabel `power_readings`
--

INSERT INTO `power_readings` (`id`, `load_id`, `voltage`, `current`, `power`, `energy`, `total_energy`, `frequency`, `power_factor`, `created_at`) VALUES
(1, 1, 220.00, 0.0450, 10.000, 0.000000, NULL, 50.000, 1.0000, '2026-10-20 02:42:46'),
(2, 2, 220.00, 0.0450, 10.000, 0.000000, NULL, 50.000, 1.0000, '2026-10-20 02:42:46'),
(3, 1, 220.00, 0.0910, 20.000, 0.000000, NULL, 50.000, 1.0000, '2026-10-20 02:43:57'),
(4, 2, 220.00, 0.0910, 20.000, 0.000000, NULL, 50.000, 1.0000, '2026-10-20 02:43:57'),
(5, 1, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-20 02:45:33'),
(6, 2, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-20 02:45:33'),
(7, 1, 220.10, 0.0100, 2.200, 0.001000, NULL, 50.000, 1.0000, '2026-10-21 09:21:42'),
(8, 1, 220.40, 0.0570, 12.600, 0.002000, NULL, 50.000, 0.9600, '2026-10-22 09:38:18'),
(9, 2, 220.90, 0.0910, 20.100, 0.051000, NULL, 50.000, 0.9800, '2026-10-22 09:38:18'),
(10, 3, 219.60, 0.0910, 20.000, 0.185000, NULL, 50.000, 0.9800, '2026-10-22 09:38:18'),
(11, 4, 220.10, 0.0420, 9.200, 0.001000, NULL, 50.000, 0.9400, '2026-10-22 09:38:18'),
(12, 5, 219.80, 0.0310, 6.800, 0.001000, NULL, 50.000, 0.9500, '2026-10-22 09:38:18'),
(13, 1, 220.40, 0.0640, 14.100, NULL, NULL, 50.000, 0.9600, '2026-10-22 11:07:30'),
(14, 1, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-23 10:40:57'),
(15, 2, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-23 10:40:57'),
(16, 1, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-23 10:41:50'),
(17, 2, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-23 10:41:50'),
(18, 3, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-23 10:41:50'),
(19, 4, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-23 10:41:50'),
(20, 5, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-23 10:41:50'),
(21, 1, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-23 10:42:10'),
(22, 2, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-23 10:42:10'),
(23, 3, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-23 10:42:10'),
(24, 4, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-23 10:42:10'),
(25, 5, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-23 10:42:10'),
(26, 1, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-23 10:42:30'),
(27, 2, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-23 10:42:30'),
(28, 3, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-23 10:42:30'),
(29, 4, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-23 10:42:30'),
(30, 5, 220.00, 0.0910, 40.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-23 10:42:30'),
(31, 1, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-23 10:55:37'),
(32, 2, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-23 10:55:37'),
(33, 3, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-23 10:55:37'),
(34, 4, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-23 10:55:37'),
(35, 5, 220.00, 0.0910, 40.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-23 10:55:37'),
(36, 1, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-24 15:28:43'),
(37, 2, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-24 15:28:43'),
(38, 3, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-24 15:28:43'),
(39, 4, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-24 15:28:43'),
(40, 5, 220.00, 0.0910, 40.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-24 15:28:43'),
(41, 1, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-24 15:51:00'),
(42, 2, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-24 15:51:00'),
(43, 3, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-24 15:51:00'),
(44, 4, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-24 15:51:00'),
(45, 5, 220.00, 0.0910, 40.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-24 15:51:00'),
(46, 1, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-24 16:16:10'),
(47, 2, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-24 16:16:10'),
(48, 3, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-24 16:16:10'),
(49, 4, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-24 16:16:10'),
(50, 5, 220.00, 0.0910, 100.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-24 16:16:10'),
(111, 1, 220.00, 0.0910, 10.100, 0.050000, NULL, 50.000, 1.0000, '2026-10-25 15:36:05'),
(112, 2, 220.00, 0.0910, 20.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-25 15:36:05'),
(113, 3, 220.00, 0.0910, 11.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-25 15:36:05'),
(114, 4, 220.00, 0.0910, 11.200, 0.050000, NULL, 50.000, 1.0000, '2026-10-25 15:36:05'),
(115, 5, 220.00, 0.0910, 13.000, 0.050000, NULL, 50.000, 1.0000, '2026-10-25 15:36:05'),
(116, 1, 220.00, 0.3636, 80.000, 0.000000, 0.050000, 50.000, 1.0000, '2026-11-15 09:29:58'),
(117, 2, 220.00, 0.3636, 80.000, 0.000000, 0.050000, 50.000, 1.0000, '2026-11-15 09:29:58'),
(118, 3, 220.00, 0.3636, 80.000, 0.000000, 0.050000, 50.000, 1.0000, '2026-11-15 09:29:58'),
(119, 4, 220.00, 0.3636, 80.000, 0.000000, 0.050000, 50.000, 1.0000, '2026-11-15 09:29:58'),
(120, 5, 220.00, 0.3636, 80.000, 0.000000, 0.050000, 50.000, 1.0000, '2026-11-15 09:29:58'),
(121, 1, 220.00, 0.3636, 80.000, 0.000000, 0.050000, 50.000, 1.0000, '2026-11-15 09:33:36'),
(122, 2, 220.00, 0.3636, 80.000, 0.000000, 0.050000, 50.000, 1.0000, '2026-11-15 09:33:36'),
(123, 3, 220.00, 0.3636, 80.000, 0.000000, 0.050000, 50.000, 1.0000, '2026-11-15 09:33:36'),
(124, 4, 220.00, 0.3636, 80.000, 0.000000, 0.050000, 50.000, 1.0000, '2026-11-15 09:33:36'),
(125, 5, 220.00, 0.3636, 80.000, 0.000000, 0.050000, 50.000, 1.0000, '2026-11-15 09:33:36');

-- --------------------------------------------------------

--
-- Struktur dari tabel `pzem_commands`
--

CREATE TABLE `pzem_commands` (
  `id` int(10) UNSIGNED NOT NULL,
  `reset_request` tinyint(1) NOT NULL DEFAULT 0,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data untuk tabel `pzem_commands`
--

INSERT INTO `pzem_commands` (`id`, `reset_request`, `updated_at`) VALUES
(1, 1, '2026-10-25 15:35:49');

-- --------------------------------------------------------

--
-- Struktur dari tabel `pzem_reset_events`
--

CREATE TABLE `pzem_reset_events` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `requested_at` datetime NOT NULL,
  `applied_at` datetime DEFAULT NULL,
  `requested_by` varchar(128) NOT NULL,
  `meter_before_json` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`meter_before_json`)),
  `meter_after_json` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`meter_after_json`)),
  `status` varchar(24) NOT NULL DEFAULT 'requested'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Struktur dari tabel `relay_schedules`
--

CREATE TABLE `relay_schedules` (
  `load_id` int(10) UNSIGNED NOT NULL,
  `enabled` tinyint(1) NOT NULL DEFAULT 0,
  `action` enum('on','off') NOT NULL DEFAULT 'off',
  `repeat_daily` tinyint(1) NOT NULL DEFAULT 1,
  `run_date` date DEFAULT NULL,
  `time` varchar(5) DEFAULT NULL,
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data untuk tabel `relay_schedules`
--

INSERT INTO `relay_schedules` (`load_id`, `enabled`, `action`, `repeat_daily`, `run_date`, `time`, `updated_at`) VALUES
(1, 0, 'off', 0, '2026-10-17', '22:00', '2026-10-21 13:02:29'),
(4, 0, 'on', 0, '2026-11-15', '22:00', '2026-11-15 15:38:04');

-- --------------------------------------------------------

--
-- Struktur dari tabel `tariff_history`
--

CREATE TABLE `tariff_history` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `tariff_plan` varchar(32) NOT NULL,
  `tariff_per_kwh` decimal(12,4) NOT NULL,
  `effective_from` datetime NOT NULL,
  `effective_until` datetime DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Struktur dari tabel `users`
--

CREATE TABLE `users` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `username` varchar(80) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `role` enum('admin','pengguna') NOT NULL DEFAULT 'pengguna',
  `active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data untuk tabel `users`
--

INSERT INTO `users` (`id`, `username`, `password_hash`, `role`, `active`, `created_at`, `updated_at`) VALUES
(1, 'Jehuda', '8b4636718f285d186e970e4c344998b8:0cc3754bb382aac958ec8b4ecb2e10bebcae891128d848e05c9847660340a3a5f519bbc9d1ec39a65c3ce70ff45dcddd8ebba9a556ea46f746c7ee36584ba6d9', 'admin', 1, '2026-10-21 13:30:27', '2026-10-22 05:33:01'),
(2, 'Tsaabitah', 'f3e54e2b8e78a039f535add677fe3929:245262758f8977019a61e9f77a5d0c4dc061e0b61ca2c53a80b3cd28364b50b89a644e3b480628cbd1e834751ad59b6865082a2b62b7af436fe63345aa2a430d', 'admin', 0, '2026-10-21 13:37:00', '2026-10-22 05:32:38'),
(4, 'Leon', 'a7eabe6dc0aab8b5b01005bab3fe6177:5d38c9b9886f743f905c0913b9d383b940e116b5233e9eaacb94d55074d2f4cd29151a1ea91664b6efac6f2ec9b6ab1390853371283b034da6fa1d788a912bb2', '', 0, '2026-10-21 13:37:40', '2026-10-22 05:32:37'),
(5, 'Ghali', '028ae080252ca1952b9308b40cbab6b6:4c8fb4cbb95732c6739af32cbe6b7ecbf416c21196a418a76bf04eee2f6181b0b2716c90b9c5259015e6cc9c2c3aa4aab1e9095d3d93b56c20c75a667b454665', 'pengguna', 1, '2026-10-22 05:32:51', '2026-10-22 05:33:01');

--
-- Indexes for dumped tables
--

--
-- Indeks untuk tabel `anomaly_logs`
--
ALTER TABLE `anomaly_logs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_load_id` (`load_id`),
  ADD KEY `idx_triggered_at` (`triggered_at`);

--
-- Indeks untuk tabel `audit_logs`
--
ALTER TABLE `audit_logs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_audit_created_at` (`created_at`),
  ADD KEY `idx_audit_actor` (`actor`),
  ADD KEY `idx_audit_path` (`path`);

--
-- Indeks untuk tabel `energy_counters`
--
ALTER TABLE `energy_counters`
  ADD PRIMARY KEY (`load_id`);

--
-- Indeks untuk tabel `loads`
--
ALTER TABLE `loads`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_loads_last_seen` (`last_seen`);

--
-- Indeks untuk tabel `notification_settings`
--
ALTER TABLE `notification_settings`
  ADD PRIMARY KEY (`id`);

--
-- Indeks untuk tabel `power_readings`
--
ALTER TABLE `power_readings`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_power_readings_load_created` (`load_id`,`created_at`),
  ADD KEY `idx_power_readings_created` (`created_at`);

--
-- Indeks untuk tabel `pzem_commands`
--
ALTER TABLE `pzem_commands`
  ADD PRIMARY KEY (`id`);

--
-- Indeks untuk tabel `pzem_reset_events`
--
ALTER TABLE `pzem_reset_events`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_reset_requested_at` (`requested_at`);

--
-- Indeks untuk tabel `relay_schedules`
--
ALTER TABLE `relay_schedules`
  ADD PRIMARY KEY (`load_id`);

--
-- Indeks untuk tabel `tariff_history`
--
ALTER TABLE `tariff_history`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_tariff_period` (`effective_from`,`effective_until`);

--
-- Indeks untuk tabel `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_users_username` (`username`);

--
-- AUTO_INCREMENT untuk tabel yang dibuang
--

--
-- AUTO_INCREMENT untuk tabel `anomaly_logs`
--
ALTER TABLE `anomaly_logs`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT untuk tabel `audit_logs`
--
ALTER TABLE `audit_logs`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=56;

--
-- AUTO_INCREMENT untuk tabel `loads`
--
ALTER TABLE `loads`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=6;

--
-- AUTO_INCREMENT untuk tabel `power_readings`
--
ALTER TABLE `power_readings`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=126;

--
-- AUTO_INCREMENT untuk tabel `pzem_reset_events`
--
ALTER TABLE `pzem_reset_events`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT untuk tabel `tariff_history`
--
ALTER TABLE `tariff_history`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT untuk tabel `users`
--
ALTER TABLE `users`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=6;

--
-- Ketidakleluasaan untuk tabel pelimpahan (Dumped Tables)
--

--
-- Ketidakleluasaan untuk tabel `energy_counters`
--
ALTER TABLE `energy_counters`
  ADD CONSTRAINT `fk_energy_counters_load` FOREIGN KEY (`load_id`) REFERENCES `loads` (`id`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Ketidakleluasaan untuk tabel `power_readings`
--
ALTER TABLE `power_readings`
  ADD CONSTRAINT `fk_power_readings_load` FOREIGN KEY (`load_id`) REFERENCES `loads` (`id`) ON DELETE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
