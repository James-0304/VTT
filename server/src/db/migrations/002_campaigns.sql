CREATE TABLE IF NOT EXISTS campaigns (
  id                   BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  owner_id             BIGINT UNSIGNED NOT NULL,
  title                VARCHAR(150) NOT NULL,
  description          TEXT NULL,
  story_background     TEXT NULL,
  cover_url            VARCHAR(500) NULL,
  system_id            SMALLINT UNSIGNED NOT NULL,
  genre_id             SMALLINT UNSIGNED NOT NULL,
  difficulty           ENUM('beginner','standard','hard','deadly') NOT NULL DEFAULT 'standard',
  max_players          TINYINT UNSIGNED NOT NULL DEFAULT 5,
  requirements         TEXT NULL,
  preferred_experience ENUM('any','newcomer','casual','experienced','veteran') NOT NULL DEFAULT 'any',
  visibility           ENUM('public','private') NOT NULL DEFAULT 'public',
  status               ENUM('draft','recruiting','active','paused','completed','archived') NOT NULL DEFAULT 'draft',
  recruitment_open     TINYINT(1) NOT NULL DEFAULT 0,
  is_featured          TINYINT(1) NOT NULL DEFAULT 0,
  published_at         DATETIME NULL,
  completed_at         DATETIME NULL,
  created_at           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at           DATETIME NULL,
  FOREIGN KEY (owner_id)  REFERENCES users(id),
  FOREIGN KEY (system_id) REFERENCES rpg_systems(id),
  FOREIGN KEY (genre_id)  REFERENCES genres(id),
  KEY idx_campaign_discovery (status, visibility, recruitment_open, system_id, genre_id),
  KEY idx_campaign_owner (owner_id, status),
  FULLTEXT KEY ft_campaign_search (title, description)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS chapters (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  campaign_id BIGINT UNSIGNED NOT NULL,
  title       VARCHAR(150) NOT NULL,
  summary     TEXT NULL,
  position    SMALLINT UNSIGNED NOT NULL,
  status      ENUM('upcoming','active','completed') NOT NULL DEFAULT 'upcoming',
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
  UNIQUE KEY uq_chapter_pos (campaign_id, position)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS campaign_members (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  campaign_id  BIGINT UNSIGNED NOT NULL,
  user_id      BIGINT UNSIGNED NOT NULL,
  role         ENUM('player','co_gm','spectator') NOT NULL DEFAULT 'player',
  character_id BIGINT UNSIGNED NULL,
  status       ENUM('active','left','removed') NOT NULL DEFAULT 'active',
  joined_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  left_at      DATETIME NULL,
  UNIQUE KEY uq_member (campaign_id, user_id),
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id)     REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS applications (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  campaign_id       BIGINT UNSIGNED NOT NULL,
  user_id           BIGINT UNSIGNED NOT NULL,
  character_id      BIGINT UNSIGNED NULL,
  message           TEXT NULL,
  status            ENUM('pending','approved','rejected','waitlisted','cancelled') NOT NULL DEFAULT 'pending',
  waitlist_position SMALLINT UNSIGNED NULL,
  decision_note     VARCHAR(500) NULL,
  decided_at        DATETIME NULL,
  created_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  open_key          TINYINT GENERATED ALWAYS AS (IF(status IN ('pending','waitlisted'),1,NULL)) STORED,
  UNIQUE KEY uq_one_open_application (campaign_id, user_id, open_key),
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id)     REFERENCES users(id) ON DELETE CASCADE,
  KEY idx_app_status (campaign_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS invitations (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  campaign_id  BIGINT UNSIGNED NOT NULL,
  invitee_id   BIGINT UNSIGNED NOT NULL,
  invited_by   BIGINT UNSIGNED NOT NULL,
  status       ENUM('pending','accepted','declined','expired','revoked') NOT NULL DEFAULT 'pending',
  expires_at   DATETIME NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  responded_at DATETIME NULL,
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
  FOREIGN KEY (invitee_id)  REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (invited_by)  REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS favorites (
  user_id     BIGINT UNSIGNED NOT NULL,
  campaign_id BIGINT UNSIGNED NOT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, campaign_id),
  FOREIGN KEY (user_id)     REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
