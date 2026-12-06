CREATE TABLE IF NOT EXISTS campaigns (
  id                   BIGSERIAL PRIMARY KEY,
  owner_id             BIGINT NOT NULL REFERENCES users(id),
  title                VARCHAR(150) NOT NULL,
  description          TEXT NULL,
  story_background     TEXT NULL,
  cover_url            VARCHAR(500) NULL,
  system_id            SMALLINT NOT NULL REFERENCES rpg_systems(id),
  genre_id             SMALLINT NOT NULL REFERENCES genres(id),
  difficulty           TEXT NOT NULL DEFAULT 'standard' CHECK (difficulty IN ('beginner','standard','hard','deadly')),
  max_players          SMALLINT NOT NULL DEFAULT 5,
  requirements         TEXT NULL,
  preferred_experience TEXT NOT NULL DEFAULT 'any' CHECK (preferred_experience IN ('any','newcomer','casual','experienced','veteran')),
  visibility           TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public','private')),
  status               TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','recruiting','active','paused','completed','archived')),
  recruitment_open     BOOLEAN NOT NULL DEFAULT FALSE,
  is_featured          BOOLEAN NOT NULL DEFAULT FALSE,
  published_at         TIMESTAMPTZ NULL,
  completed_at         TIMESTAMPTZ NULL,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at           TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_campaign_discovery ON campaigns (status, visibility, recruitment_open, system_id, genre_id);
CREATE INDEX IF NOT EXISTS idx_campaign_owner ON campaigns (owner_id, status);
CREATE INDEX IF NOT EXISTS idx_campaign_search ON campaigns USING GIN (to_tsvector('english', COALESCE(title, '') || ' ' || COALESCE(description, '')));

CREATE OR REPLACE TRIGGER trg_campaigns_updated_at
  BEFORE UPDATE ON campaigns
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS chapters (
  id          BIGSERIAL PRIMARY KEY,
  campaign_id BIGINT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  title       VARCHAR(150) NOT NULL,
  summary     TEXT NULL,
  position    SMALLINT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming','active','completed')),
  CONSTRAINT uq_chapter_pos UNIQUE (campaign_id, position)
);

CREATE TABLE IF NOT EXISTS campaign_members (
  id           BIGSERIAL PRIMARY KEY,
  campaign_id  BIGINT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  user_id      BIGINT NOT NULL REFERENCES users(id),
  role         TEXT NOT NULL DEFAULT 'player' CHECK (role IN ('player','co_gm','spectator')),
  character_id BIGINT NULL,
  status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','left','removed')),
  joined_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  left_at      TIMESTAMPTZ NULL,
  CONSTRAINT uq_member UNIQUE (campaign_id, user_id)
);

CREATE TABLE IF NOT EXISTS applications (
  id                BIGSERIAL PRIMARY KEY,
  campaign_id       BIGINT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  user_id           BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  character_id      BIGINT NULL,
  message           TEXT NULL,
  status            TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','waitlisted','cancelled')),
  waitlist_position SMALLINT NULL,
  decision_note     VARCHAR(500) NULL,
  decided_at        TIMESTAMPTZ NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_one_open_application
  ON applications (campaign_id, user_id)
  WHERE status IN ('pending', 'waitlisted');
CREATE INDEX IF NOT EXISTS idx_app_status ON applications (campaign_id, status);

CREATE TABLE IF NOT EXISTS invitations (
  id           BIGSERIAL PRIMARY KEY,
  campaign_id  BIGINT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  invitee_id   BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invited_by   BIGINT NOT NULL REFERENCES users(id),
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined','expired','revoked')),
  expires_at   TIMESTAMPTZ NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  responded_at TIMESTAMPTZ NULL
);

CREATE TABLE IF NOT EXISTS favorites (
  user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  campaign_id BIGINT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, campaign_id)
);
