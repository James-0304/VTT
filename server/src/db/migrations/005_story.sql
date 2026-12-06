CREATE TABLE IF NOT EXISTS scenes (
  id               BIGSERIAL PRIMARY KEY,
  campaign_id      BIGINT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  chapter_id       BIGINT NULL REFERENCES chapters(id) ON DELETE SET NULL,
  title            VARCHAR(150) NOT NULL,
  description      TEXT NULL,
  location_text    VARCHAR(255) NULL,
  environment_text VARCHAR(255) NULL,
  image_url        VARCHAR(500) NULL,
  status           TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  position         SMALLINT NOT NULL DEFAULT 0,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE TRIGGER trg_scenes_updated_at
  BEFORE UPDATE ON scenes
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS npcs (
  id            BIGSERIAL PRIMARY KEY,
  campaign_id   BIGINT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  name          VARCHAR(100) NOT NULL,
  portrait_url  VARCHAR(500) NULL,
  summary       TEXT NULL,
  background    TEXT NULL,
  relationships TEXT NULL,
  is_revealed   BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS scene_npcs (
  scene_id BIGINT NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
  npc_id   BIGINT NOT NULL REFERENCES npcs(id) ON DELETE CASCADE,
  PRIMARY KEY (scene_id, npc_id)
);

CREATE TABLE IF NOT EXISTS story_events (
  id          BIGSERIAL PRIMARY KEY,
  campaign_id BIGINT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  scene_id    BIGINT NULL REFERENCES scenes(id) ON DELETE SET NULL,
  quest_id    BIGINT NULL REFERENCES quests(id) ON DELETE SET NULL,
  session_id  BIGINT NULL,
  title       VARCHAR(150) NOT NULL,
  description TEXT NULL,
  is_public   BOOLEAN NOT NULL DEFAULT TRUE,
  occurred_at TIMESTAMPTZ NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS gm_notes (
  id          BIGSERIAL PRIMARY KEY,
  campaign_id BIGINT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  author_id   BIGINT NOT NULL REFERENCES users(id),
  title       VARCHAR(150) NULL,
  body        TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE TRIGGER trg_gm_notes_updated_at
  BEFORE UPDATE ON gm_notes
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
