-- =========================================================
-- DİM Marker Qiymətləndirmə Portalı - Verilənlər Bazası
-- Linux üçün Avtomatik İxrac Edilmiş Sxem və İlkin Məlumatlar
-- Yaradılma tarixi: 2026-09-30T03:59:16.269Z
-- =========================================================

CREATE DATABASE IF NOT EXISTS `marker_trial` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `marker_trial`;

-- ---------------------------------------------------------
-- Cədvəl strukturu: `markers14` (İmtahana daxil olan markerlər)
-- ---------------------------------------------------------
DROP TABLE IF EXISTS `markers14`;
CREATE TABLE `markers14` (
  `FIN` varchar(20) NOT NULL,
  `SAA` varchar(100) DEFAULT NULL,
  `SUBJ` int DEFAULT NULL,
  `STATE` int DEFAULT 1,
  PRIMARY KEY (`FIN`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `markers14` (`FIN`, `SAA`, `SUBJ`, `STATE`) VALUES
('0YWZUKP', 'İMAMƏLİYEVA XURAMAN ŞAKİR', 9, 1),
('10LNHEJ', 'ABBASOVA AİDƏ AKİF', 9, 1),
('11HYDAN', 'GÖZƏLOVA MƏHSƏTİ VİLAYƏT', 9, 1),
('18CAKCQ', 'RƏSULOVA SEVİNC MƏMMƏD', 9, 1),
('1BLTK9E', 'ƏLƏKBƏROV MAHİR XANSUVAR', 9, 1),
('1D5WFU0', 'QƏNİYEVA NAHİDƏ RÖVŞƏN', 9, 1),
('1D6SJ5G', 'MÜTƏLLİMOVA AYTƏN ASİM', 9, 1),
('1FG0J9J', 'ZEYNALOVA SƏDAQƏT MUSA', 9, 1),
('1FRUCTK', 'ŞABANOVA XATİRƏ XANMİRZƏ', 9, 1),
('1P3VLYG', 'MURADLI ELDAR VİDADİ', 9, 1),
('1PCBB5C', 'AĞAYEVA SOLMAZ ZAKİR', 9, 1),
('1V393VX', 'ƏHƏDOVA TƏHMİNƏ ŞIXALI', 9, 1),
('20FZ5EF', 'ƏLİYEV ŞAHİN ŞİRALI', 9, 1),
('22EWC82', 'BƏDƏLOVA XƏDİCƏ AZƏR', 9, 1),
('2613EHY', 'MEHDİYEVA KÖNÜL BƏYLƏR', 9, 1),
('28X37JT', 'MƏMMƏDOV AMİD ƏCƏBŞİRİN', 9, 1),
('2BLJ5D6', 'ƏLƏKBƏROV QOŞQAR İBRAHİM', 9, 1),
('2DVWEJU', 'ƏHMƏDOV VALEH VAQİF', 9, 1),
('2GLE95X', 'HƏSƏNOVA NAİLƏ MALİK', 9, 1),
('2J9WRZG', 'HƏSƏNOV ETİBAR GÜLAĞA', 9, 1),
('2JA149R', 'SULTANOVA XƏYALƏ BƏYLƏR', 9, 1),
('2P3EYQL', 'SƏMƏDOVA XATİRƏ NAZİM', 9, 1),
('2PX2WJJ', 'İLYASOVA ZƏRİFƏ VAHİD', 9, 1),
('2XG2X50', 'RZAYEV İNTİQAM ELDAR', 9, 1),
('2XY2CYB', 'ƏLİYEVA XALİDƏ ATAMALI', 9, 1),
('2Y5W7M6', 'SADIQOVA İLAHƏ HİDAYƏT', 9, 1),
('3261HP1', 'MƏMMƏDOVA RAMİNƏ ŞAKİR', 9, 1),
('32CL3CY', 'QASIMOVA RƏHİMƏ İSA', 9, 1),
('353ESBR', 'BƏDƏLOVA ŞƏFƏQ ASİF', 9, 1),
('3GS7LLJ', 'RƏCƏBZADƏ BƏNÖVŞƏ VƏLİ', 9, 1),
('42CRUKP', 'NƏSİBOV EMİL MİLYAR', 9, 1),
('4BQDSR8', 'MƏHƏRRƏMLİ DİLQƏM ƏLƏSGƏR', 9, 1),
('4L3G4SD', 'MƏMMƏDOVA GÜNEL ELŞAD', 9, 1),
('4LQYD9V', 'ABASLI GÜLŞƏN FİRDOVSİ', 9, 1),
('4RGD8TY', 'İSGƏNDƏRLİ AYTAC RAMİN', 9, 1),
('4VG35UD', 'ƏLİYEVA SAMİRƏ XANOĞLAN', 9, 1),
('50547WZ', 'MİRZƏYEV ŞAHBAZ BƏHLUL', 9, 1),
('50PHZDG', 'İSMAYILOVA FƏXRƏNDƏ RAFİQ', 9, 1),
('53P2GBB', 'VƏLİYEVA MƏTANƏT ZAMAN', 9, 1),
('547GB65', 'TAĞIYEVA ƏMİNƏ İLQAR', 9, 1),
('54UZKHV', 'ZEYNALOVA NƏRGİZ YUSİF', 9, 1),
('57DNGKR', 'İSMAYILOVA MEHRİ ZÜLAL', 9, 1),
('5818705', 'MƏMMƏDOV HÜSEYN SƏFƏR', 9, 1),
('58VQP8R', 'QARAYEVA KÖNÜL ŞAMİL', 9, 1),
('5GW7WW8', 'MƏMMƏDOVA ZÖHRƏ İLHAM', 9, 1),
('5H4HJN5', 'AĞAZADƏ SEYDAĞA ƏLİMƏMMƏD', 9, 1),
('5HNB5T2', 'MƏMMƏDOV ELVİN ƏMİRASLAN', 9, 1),
('5KEMKD0', 'MƏHƏRRƏMOVA XƏYALƏ İMAN', 9, 1),
('5KT6ARV', 'MƏMMƏDLİ RAMİN MONSÜM', 9, 1),
('5MXPT5B', 'HƏMZƏTOVA VƏFA RÜSTƏM', 9, 1),
('5PSC1LF', 'MƏMMƏDOVA AYSEL OQTAY', 9, 1),
('5PSVSU5', 'MİRZƏYEVA GÜNEL SƏDAQƏT', 9, 1),
('5PX3EJ6', 'DADAŞOVA LEYLA NƏSRƏDDİN', 9, 1),
('5QF7VFJ', 'MURADOVA ANAXANIM İSMAYIL', 9, 1),
('5R3QH8Q', 'MƏMMƏDOVA VÜSALƏ YUNİS', 9, 1),
('5TTS6ZV', 'ƏKBƏRZADƏ MƏNSUMƏ SƏRDƏR', 9, 1),
('5W1BV98', 'BAXŞIZADƏ ŞƏLALƏ MİRAĞA', 9, 1),
('5WMBBPN', 'XƏLİLOV FAMİL QADİR', 9, 1),
('5YXJG3U', 'ƏBİLOV MURAD ADİŞİRİN', 9, 1),
('60ZY954', 'MƏMMƏDOVA SONAXANIM NATİQ', 9, 1),
('660MM8J', 'OMAROVA NƏRMİNƏ MƏQSƏD', 9, 1),
('68M8CAH', 'MƏCİDLİ ORXAN QABİL', 9, 1),
('68T626Z', 'MƏMMƏDOVA GÜNAY ELŞAD', 9, 1),
('690E3ZW', 'QULİYEVA NİGAR MEHMAN', 9, 1),
('69QRF8H', 'TAĞIYEVA DÜRNİSƏ AKİF', 9, 1),
('6A4NRF5', 'NƏCƏFLİ İSMİYEVA AYTAC SAVALAN', 9, 1),
('6AK75S1', 'AĞAYEV AZƏR ƏLYAR', 9, 1),
('6AVB4M8', 'MƏMMƏDLİ QAMƏDDİN ŞİRASLAN', 9, 1),
('6BMN159', 'QASIMOVA ZEYNƏB ZƏKƏRİYYƏ', 9, 1),
('6BTC2J4', 'AĞAZADƏ CƏBRAYIL İDRİS', 9, 1),
('6JQ6Q0S', 'HƏSƏNOV ARZU KAMANDAR', 9, 1),
('70FJ8RE', 'HƏSƏNOVA SEVİNC FUAD', 9, 1),
('70VJK4D', 'İBRAHİMLİ MƏTİN YADİGAR', 9, 1),
('739MJYG', 'MURADOVA RAHİDƏ BƏXTİYAR', 9, 1),
('79YPM3A', 'ORUCOVA PƏRİŞAN VİDADİ', 9, 1),
('7B76RC4', 'RƏŞİDOV ELŞAD NURƏDDİN', 9, 1),
('7BHAP68', 'BAXŞƏLİYEVA KAMİLƏ YƏHYA', 9, 1),
('7BUP8YM', 'ÜZEYİROVA GÜNEL ƏBİL', 9, 1),
('7LT609J', 'BAĞIRLI MÜLKANƏ RÖVŞƏN', 9, 1);

-- ---------------------------------------------------------
-- Cədvəl strukturu: `exam_sessions` (Tamamlanmış imtahan sessiyaları)
-- ---------------------------------------------------------
DROP TABLE IF EXISTS `exam_sessions`;
CREATE TABLE `exam_sessions` (
  `id` int AUTO_INCREMENT PRIMARY KEY,
  `marker_fin` varchar(20) NOT NULL,
  `marker_saa` varchar(100) NOT NULL,
  `stage` int NOT NULL,
  `part` int NOT NULL,
  `assigned_tasks` json NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'completed',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_marker` (`marker_fin`, `stage`, `part`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------
-- Cədvəl strukturu: `exam_evaluations` (Hər sual üzrə qiymətləndirmələr)
-- ---------------------------------------------------------
DROP TABLE IF EXISTS `exam_evaluations`;
CREATE TABLE `exam_evaluations` (
  `id` int AUTO_INCREMENT PRIMARY KEY,
  `session_id` int DEFAULT NULL,
  `marker_fin` varchar(20) NOT NULL,
  `marker_saa` varchar(100) NOT NULL,
  `stage` int NOT NULL,
  `part` int NOT NULL,
  `task_order` int NOT NULL,
  `aid` varchar(50) DEFAULT NULL,
  `file_name` varchar(100) NOT NULL,
  `exam` varchar(20) DEFAULT NULL,
  `question` varchar(20) DEFAULT NULL,
  `score` varchar(10) DEFAULT NULL,
  `comment` text DEFAULT NULL,
  `initial_comment` text DEFAULT NULL,
  `encoder_note` text DEFAULT NULL,
  `encoder_result` varchar(10) DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_eval_marker` (`marker_fin`, `stage`, `part`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------
-- Cədvəl strukturu: `exam_drafts` (Yadda saxlanılan qaralamalar)
-- ---------------------------------------------------------
DROP TABLE IF EXISTS `exam_drafts`;
CREATE TABLE `exam_drafts` (
  `id` int AUTO_INCREMENT PRIMARY KEY,
  `marker_fin` varchar(20) NOT NULL,
  `stage` int NOT NULL,
  `part` int NOT NULL,
  `draft_data` json NOT NULL,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_marker_stage_part` (`marker_fin`, `stage`, `part`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------
-- Cədvəl strukturu: `exam_resets` (Admin sıfırlama qeydləri)
-- ---------------------------------------------------------
DROP TABLE IF EXISTS `exam_resets`;
CREATE TABLE `exam_resets` (
  `id` int AUTO_INCREMENT PRIMARY KEY,
  `marker_fin` varchar(20) NOT NULL,
  `reset_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_reset_marker` (`marker_fin`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------
-- Cədvəl strukturu: `logs` (Arxivləşdirilmiş qiymətləndirmə loqları)
-- ---------------------------------------------------------
DROP TABLE IF EXISTS `logs`;
CREATE TABLE `logs` (
  `LOG_ID` int NOT NULL AUTO_INCREMENT,
  `MARK` int DEFAULT NULL,
  `COMMENT` varchar(500) DEFAULT NULL,
  `COMMENT_IF` varchar(500) DEFAULT NULL,
  `STATE` varchar(45) DEFAULT NULL,
  PRIMARY KEY (`LOG_ID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------
-- Cədvəl strukturu: `markers` (Əlavə markerlər cədvəli)
-- ---------------------------------------------------------
DROP TABLE IF EXISTS `markers`;
CREATE TABLE `markers` (
  `FIN` varchar(20) NOT NULL,
  `SAA` varchar(100) DEFAULT NULL,
  `SUBJ` varchar(25) DEFAULT NULL,
  `STATE` int DEFAULT NULL,
  `MARKER_CODE` int DEFAULT NULL,
  PRIMARY KEY (`FIN`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `markers` (`FIN`, `SAA`, `SUBJ`, `STATE`, `MARKER_CODE`) VALUES
('AA10001', 'İsmayılov Orxan Yunis', 'Coğrafiya', 1, 101007),
('AA10002', 'Qasımov Aydın Əbil', 'Riyaziyyat', 1, 101008),
('AA10005', 'Rzayev İmaməli Əli', 'İnformatika', 1, 101012);

