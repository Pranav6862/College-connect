-- Malware scan result for an uploaded evidence file.
--
-- scan_status:
--   skipped  – ClamAV was not configured when the file arrived (local
--              development). Download stays allowed so nothing breaks.
--   clean    – scanned, no threat found.
--   infected – scanned, threat found. Downloads are blocked.
--   error    – scanner was configured but could not answer. Download stays
--              allowed and the failure is logged, because a scanner outage
--              must not take the application down.
--
-- Existing rows default to 'skipped', so current files keep downloading.

ALTER TABLE files ADD COLUMN IF NOT EXISTS scan_status TEXT NOT NULL DEFAULT 'skipped';
ALTER TABLE files ADD COLUMN IF NOT EXISTS scan_detail TEXT;
