CREATE TABLE IF NOT EXISTS game_rooms (
  id               BIGSERIAL PRIMARY KEY,
  campaign_id      BIGINT NOT NULL UNIQUE REFERENCES campaigns(id) ON DELETE CASCADE,
  name             VARCHAR(100) NOT NULL,
  password_hash    VARCHAR(255) NULL,
  invite_code      CHAR(12) NULL UNIQUE,
  require_approval BOOLEAN NOT NULL DEFAULT FALSE,
  active_scene_id  BIGINT NULL REFERENCES scenes(id) ON DELETE SET NULL,
  chat_locked      BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS sessions (
  id          BIGSERIAL PRIMARY KEY,
  campaign_id BIGINT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  room_id     BIGINT NULL REFERENCES game_rooms(id) ON DELETE SET NULL,
  title       VARCHAR(150) NOT NULL,
  description TEXT NULL,
  starts_at   TIMESTAMPTZ NOT NULL,
  ends_at     TIMESTAMPTZ NOT NULL,
  status      TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','live','paused','ended','cancelled')),
  started_at  TIMESTAMPTZ NULL,
  ended_at    TIMESTAMPTZ NULL,
  summary     TEXT NULL,
  created_by  BIGINT NOT NULL REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_session_time ON sessions (campaign_id, starts_at);

CREATE TABLE IF NOT EXISTS chat_messages (
  id           BIGSERIAL PRIMARY KEY,
  session_id   BIGINT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  user_id      BIGINT NOT NULL REFERENCES users(id),
  character_id BIGINT NULL REFERENCES characters(id) ON DELETE SET NULL,
  channel      TEXT NOT NULL CHECK (channel IN ('ic','ooc','gm_whisper','system')),
  recipient_id BIGINT NULL,
  body         VARCHAR(2000) NOT NULL,
  is_removed   BOOLEAN NOT NULL DEFAULT FALSE,
  created_at   TIMESTAMPTZ(3) NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_chat_history ON chat_messages (session_id, id);

CREATE TABLE IF NOT EXISTS dice_rolls (
  id           BIGSERIAL PRIMARY KEY,
  session_id   BIGINT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  user_id      BIGINT NOT NULL REFERENCES users(id),
  character_id BIGINT NULL,
  formula      VARCHAR(60) NOT NULL,
  label        VARCHAR(80) NULL,
  results      JSONB NOT NULL,
  total        INTEGER NOT NULL,
  visibility   TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public','gm_only')),
  created_at   TIMESTAMPTZ(3) NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_roll_history ON dice_rolls (session_id, id);

CREATE TABLE IF NOT EXISTS custom_dice_formulas (
  id          BIGSERIAL PRIMARY KEY,
  campaign_id BIGINT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  name        VARCHAR(60) NOT NULL,
  formula     VARCHAR(60) NOT NULL
);

CREATE TABLE IF NOT EXISTS board_tokens (
  id           BIGSERIAL PRIMARY KEY,
  scene_id     BIGINT NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
  character_id BIGINT NULL REFERENCES characters(id) ON DELETE CASCADE,
  npc_id       BIGINT NULL REFERENCES npcs(id) ON DELETE CASCADE,
  label        VARCHAR(60) NULL,
  x            NUMERIC(8,2) NOT NULL DEFAULT 0,
  y            NUMERIC(8,2) NOT NULL DEFAULT 0,
  color        CHAR(7) NULL
);
