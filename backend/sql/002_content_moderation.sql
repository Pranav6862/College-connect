-- Additive/idempotent: existing content, memberships, reports and files are retained.
ALTER TABLE posts ADD COLUMN IF NOT EXISTS moderation_hidden BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS moderation_hidden BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE IF NOT EXISTS moderation_actions (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    report_id BIGINT NOT NULL REFERENCES content_reports(id),
    actor_id BIGINT NOT NULL REFERENCES users(id),
    action TEXT NOT NULL CHECK(action IN ('hide','restore')),
    reason TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS moderation_actions_report_idx ON moderation_actions(report_id);
