CREATE TABLE IF NOT EXISTS characters (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id      BIGINT UNSIGNED NOT NULL,
  system_id    SMALLINT UNSIGNED NOT NULL,
  name         VARCHAR(100) NOT NULL,
  portrait_url VARCHAR(500) NULL,
  class_role   VARCHAR(80) NULL,
  background   TEXT NULL,
  level        SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  experience   INT UNSIGNED NOT NULL DEFAULT 0,
  is_template  TINYINT(1) NOT NULL DEFAULT 0,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at   DATETIME NULL,
  FOREIGN KEY (user_id)   REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (system_id) REFERENCES rpg_systems(id),
  KEY idx_char_user (user_id, deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE campaign_members
  ADD CONSTRAINT fk_member_character FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE SET NULL;

ALTER TABLE applications
  ADD CONSTRAINT fk_app_character FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS character_attributes (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  character_id BIGINT UNSIGNED NOT NULL,
  attr_key     VARCHAR(40) NOT NULL,
  attr_value   INT NOT NULL,
  UNIQUE KEY uq_attr (character_id, attr_key),
  FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS character_skills (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  character_id BIGINT UNSIGNED NOT NULL,
  name         VARCHAR(80) NOT NULL,
  kind         ENUM('skill','ability','spell','feature') NOT NULL DEFAULT 'skill',
  rank_value   INT NULL,
  description  TEXT NULL,
  FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS character_items (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  character_id BIGINT UNSIGNED NOT NULL,
  name         VARCHAR(100) NOT NULL,
  quantity     INT UNSIGNED NOT NULL DEFAULT 1,
  description  TEXT NULL,
  FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS character_reviews (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  campaign_id  BIGINT UNSIGNED NOT NULL,
  character_id BIGINT UNSIGNED NOT NULL,
  reviewer_id  BIGINT UNSIGNED NOT NULL,
  status       ENUM('pending','approved','rejected','revision_requested') NOT NULL DEFAULT 'pending',
  comment      TEXT NULL,
  restrictions TEXT NULL,
  reviewed_at  DATETIME NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (campaign_id)  REFERENCES campaigns(id) ON DELETE CASCADE,
  FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE,
  FOREIGN KEY (reviewer_id)  REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
