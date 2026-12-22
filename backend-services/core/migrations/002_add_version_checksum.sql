-- Records the SHA-256 of each micro app package, so that the mobile app can
-- verify what it downloads. Existing versions have none until uploaded again.
USE `superapp-database`;

ALTER TABLE `micro_app_version`
  ADD COLUMN `checksum` CHAR(64) DEFAULT NULL COMMENT 'SHA-256 of the micro app package, in lowercase hex' AFTER `download_url`;
