CREATE TABLE IF NOT EXISTS characters (
  id           BIGSERIAL PRIMARY KEY,
  user_id      BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  system_id    SMALLINT NOT NULL REFERENCES rpg_systems(id),
  name         VARCHAR(100) NOT NULL,
  portrait_url VARCHAR(500) NULL,
  class_role   VARCHAR(80) NULL,
  background   TEXT NULL,
  level        SMALLINT NOT NULL DEFAULT 1,
  experience   INTEGER NOT NULL DEFAULT 0,
  is_template  BOOLEAN NOT NULL DEFAULT FALSE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at   TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_char_user ON characters (user_id, deleted_at);

CREATE OR REPLACE TRIGGER trg_characters_updated_at
  BEFORE UPDATE ON characters
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_member_character') THEN
    ALTER TABLE campaign_members
      ADD CONSTRAINT fk_member_character FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_app_character') THEN
    ALTER TABLE applications
      ADD CONSTRAINT fk_app_character FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS character_attributes (
  id           BIGSERIAL PRIMARY KEY,
  character_id BIGINT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  attr_key     VARCHAR(40) NOT NULL,
  attr_value   INTEGER NOT NULL,
  CONSTRAINT uq_attr UNIQUE (character_id, attr_key)
);

CREATE TABLE IF NOT EXISTS character_skills (
  id           BIGSERIAL PRIMARY KEY,
  character_id BIGINT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  name         VARCHAR(80) NOT NULL,
  kind         TEXT NOT NULL DEFAULT 'skill' CHECK (kind IN ('skill','ability','spell','feature')),
  rank_value   INTEGER NULL,
  description  TEXT NULL
);

CREATE TABLE IF NOT EXISTS character_items (
  id           BIGSERIAL PRIMARY KEY,
  character_id BIGINT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  name         VARCHAR(100) NOT NULL,
  quantity     INTEGER NOT NULL DEFAULT 1,
  description  TEXT NULL
);

CREATE TABLE IF NOT EXISTS character_reviews (
  id           BIGSERIAL PRIMARY KEY,
  campaign_id  BIGINT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  character_id BIGINT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  reviewer_id  BIGINT NOT NULL REFERENCES users(id),
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','revision_requested')),
  comment      TEXT NULL,
  restrictions TEXT NULL,
  reviewed_at  TIMESTAMPTZ NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
