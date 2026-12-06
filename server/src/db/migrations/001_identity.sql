CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE IF NOT EXISTS users (
  id                BIGSERIAL PRIMARY KEY,
  email             VARCHAR(255) NOT NULL,
  username          VARCHAR(40)  NOT NULL,
  password_hash     VARCHAR(255) NOT NULL,
  platform_role     TEXT NOT NULL DEFAULT 'user' CHECK (platform_role IN ('user','admin')),
  status            TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','deleted')),
  time_zone         VARCHAR(64) NOT NULL DEFAULT 'UTC',
  email_verified_at TIMESTAMPTZ NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at        TIMESTAMPTZ NULL,
  CONSTRAINT uq_users_email UNIQUE (email),
  CONSTRAINT uq_users_username UNIQUE (username)
);

CREATE OR REPLACE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS profiles (
  user_id             BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  display_name        VARCHAR(80) NOT NULL,
  avatar_url          VARCHAR(500) NULL,
  bio                 TEXT NULL,
  experience          TEXT NOT NULL DEFAULT 'newcomer' CHECK (experience IN ('newcomer','casual','experienced','veteran')),
  playstyle           VARCHAR(120) NULL,
  gm_experience_notes TEXT NULL,
  visibility          TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public','members','private')),
  notify_email        BOOLEAN NOT NULL DEFAULT TRUE,
  notify_in_app       BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS rpg_systems (
  id   SMALLSERIAL PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE,
  slug VARCHAR(80) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS genres (
  id   SMALLSERIAL PRIMARY KEY,
  name VARCHAR(60) NOT NULL UNIQUE,
  slug VARCHAR(60) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS user_systems (
  user_id   BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  system_id SMALLINT NOT NULL REFERENCES rpg_systems(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, system_id)
);

CREATE TABLE IF NOT EXISTS user_genres (
  user_id  BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  genre_id SMALLINT NOT NULL REFERENCES genres(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, genre_id)
);

CREATE TABLE IF NOT EXISTS user_availability (
  id         BIGSERIAL PRIMARY KEY,
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  weekday    SMALLINT NOT NULL,
  start_time TIME NOT NULL,
  end_time   TIME NOT NULL
);

CREATE TABLE IF NOT EXISTS password_resets (
  id         BIGSERIAL PRIMARY KEY,
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ NULL
);
CREATE INDEX IF NOT EXISTS idx_pr_token ON password_resets (token_hash);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id         BIGSERIAL PRIMARY KEY,
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ NULL
);
CREATE INDEX IF NOT EXISTS idx_rt_token ON refresh_tokens (token_hash);
