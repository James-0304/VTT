CREATE TABLE IF NOT EXISTS quests (
  id               BIGSERIAL PRIMARY KEY,
  campaign_id      BIGINT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  chapter_id       BIGINT NULL REFERENCES chapters(id) ON DELETE SET NULL,
  title            VARCHAR(150) NOT NULL,
  description      TEXT NULL,
  story_background TEXT NULL,
  image_url        VARCHAR(500) NULL,
  category         TEXT NOT NULL DEFAULT 'side' CHECK (category IN ('main','side','personal','bounty','mystery')),
  difficulty       TEXT NOT NULL DEFAULT 'moderate' CHECK (difficulty IN ('trivial','easy','moderate','hard','deadly')),
  requirements     TEXT NULL,
  deadline_at      TIMESTAMPTZ NULL,
  availability     TEXT NOT NULL DEFAULT 'board' CHECK (availability IN ('hidden','board','assigned_only')),
  status           TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','available','active','completed','failed','expired')),
  published_at     TIMESTAMPTZ NULL,
  closed_at        TIMESTAMPTZ NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_quest_board ON quests (campaign_id, status);

CREATE OR REPLACE TRIGGER trg_quests_updated_at
  BEFORE UPDATE ON quests
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS quest_objectives (
  id          BIGSERIAL PRIMARY KEY,
  quest_id    BIGINT NOT NULL REFERENCES quests(id) ON DELETE CASCADE,
  description VARCHAR(500) NOT NULL,
  position    SMALLINT NOT NULL,
  is_optional BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT uq_obj_pos UNIQUE (quest_id, position)
);

CREATE TABLE IF NOT EXISTS quest_rewards (
  id       BIGSERIAL PRIMARY KEY,
  quest_id BIGINT NOT NULL REFERENCES quests(id) ON DELETE CASCADE,
  type     TEXT NOT NULL CHECK (type IN ('xp','gold','item','text')),
  amount   INTEGER NULL,
  label    VARCHAR(150) NULL
);

CREATE TABLE IF NOT EXISTS quest_assignments (
  id          BIGSERIAL PRIMARY KEY,
  quest_id    BIGINT NOT NULL REFERENCES quests(id) ON DELETE CASCADE,
  member_id   BIGINT NOT NULL REFERENCES campaign_members(id) ON DELETE CASCADE,
  status      TEXT NOT NULL DEFAULT 'assigned' CHECK (status IN ('assigned','accepted','completed','failed')),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_assign UNIQUE (quest_id, member_id)
);

CREATE TABLE IF NOT EXISTS objective_progress (
  id            BIGSERIAL PRIMARY KEY,
  objective_id  BIGINT NOT NULL REFERENCES quest_objectives(id) ON DELETE CASCADE,
  assignment_id BIGINT NOT NULL REFERENCES quest_assignments(id) ON DELETE CASCADE,
  completed_at  TIMESTAMPTZ NULL,
  marked_by     BIGINT NULL REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT uq_progress UNIQUE (objective_id, assignment_id)
);

CREATE TABLE IF NOT EXISTS quest_status_history (
  id          BIGSERIAL PRIMARY KEY,
  quest_id    BIGINT NOT NULL REFERENCES quests(id) ON DELETE CASCADE,
  from_status VARCHAR(20) NULL,
  to_status   VARCHAR(20) NOT NULL,
  changed_by  BIGINT NULL REFERENCES users(id) ON DELETE SET NULL,
  changed_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
