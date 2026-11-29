CREATE TABLE IF NOT EXISTS game_rooms (
  id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  campaign_id      BIGINT UNSIGNED NOT NULL UNIQUE,
  name             VARCHAR(100) NOT NULL,
  password_hash    VARCHAR(255) NULL,
  invite_code      CHAR(12) NULL UNIQUE,
  require_approval TINYINT(1) NOT NULL DEFAULT 0,
  active_scene_id  BIGINT UNSIGNED NULL,
  chat_locked      TINYINT(1) NOT NULL DEFAULT 0,
  FOREIGN KEY (campaign_id)     REFERENCES campaigns(id) ON DELETE CASCADE,
  FOREIGN KEY (active_scene_id) REFERENCES scenes(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS sessions (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  campaign_id BIGINT UNSIGNED NOT NULL,
  room_id     BIGINT UNSIGNED NULL,
  title       VARCHAR(150) NOT NULL,
  description TEXT NULL,
  starts_at   DATETIME NOT NULL,
  ends_at     DATETIME NOT NULL,
  status      ENUM('scheduled','live','paused','ended','cancelled') NOT NULL DEFAULT 'scheduled',
  started_at  DATETIME NULL,
  ended_at    DATETIME NULL,
  summary     TEXT NULL,
  created_by  BIGINT UNSIGNED NOT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
  FOREIGN KEY (room_id)     REFERENCES game_rooms(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by)  REFERENCES users(id),
  KEY idx_session_time (campaign_id, starts_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS chat_messages (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id   BIGINT UNSIGNED NOT NULL,
  user_id      BIGINT UNSIGNED NOT NULL,
  character_id BIGINT UNSIGNED NULL,
  channel      ENUM('ic','ooc','gm_whisper','system') NOT NULL,
  recipient_id BIGINT UNSIGNED NULL,
  body         VARCHAR(2000) NOT NULL,
  is_removed   TINYINT(1) NOT NULL DEFAULT 0,
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (session_id)   REFERENCES sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id)      REFERENCES users(id),
  FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE SET NULL,
  KEY idx_chat_history (session_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS dice_rolls (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id   BIGINT UNSIGNED NOT NULL,
  user_id      BIGINT UNSIGNED NOT NULL,
  character_id BIGINT UNSIGNED NULL,
  formula      VARCHAR(60) NOT NULL,
  label        VARCHAR(80) NULL,
  results      JSON NOT NULL,
  total        INT NOT NULL,
  visibility   ENUM('public','gm_only') NOT NULL DEFAULT 'public',
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id)    REFERENCES users(id),
  KEY idx_roll_history (session_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS custom_dice_formulas (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  campaign_id BIGINT UNSIGNED NOT NULL,
  name        VARCHAR(60) NOT NULL,
  formula     VARCHAR(60) NOT NULL,
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS board_tokens (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  scene_id     BIGINT UNSIGNED NOT NULL,
  character_id BIGINT UNSIGNED NULL,
  npc_id       BIGINT UNSIGNED NULL,
  label        VARCHAR(60) NULL,
  x            DECIMAL(8,2) NOT NULL DEFAULT 0,
  y            DECIMAL(8,2) NOT NULL DEFAULT 0,
  color        CHAR(7) NULL,
  FOREIGN KEY (scene_id)     REFERENCES scenes(id) ON DELETE CASCADE,
  FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE,
  FOREIGN KEY (npc_id)       REFERENCES npcs(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
