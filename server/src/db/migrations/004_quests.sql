CREATE TABLE IF NOT EXISTS quests (
  id               BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  campaign_id      BIGINT UNSIGNED NOT NULL,
  chapter_id       BIGINT UNSIGNED NULL,
  title            VARCHAR(150) NOT NULL,
  description      TEXT NULL,
  story_background TEXT NULL,
  image_url        VARCHAR(500) NULL,
  category         ENUM('main','side','personal','bounty','mystery') NOT NULL DEFAULT 'side',
  difficulty       ENUM('trivial','easy','moderate','hard','deadly') NOT NULL DEFAULT 'moderate',
  requirements     TEXT NULL,
  deadline_at      DATETIME NULL,
  availability     ENUM('hidden','board','assigned_only') NOT NULL DEFAULT 'board',
  status           ENUM('draft','available','active','completed','failed','expired') NOT NULL DEFAULT 'draft',
  published_at     DATETIME NULL,
  closed_at        DATETIME NULL,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
  FOREIGN KEY (chapter_id)  REFERENCES chapters(id) ON DELETE SET NULL,
  KEY idx_quest_board (campaign_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS quest_objectives (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  quest_id    BIGINT UNSIGNED NOT NULL,
  description VARCHAR(500) NOT NULL,
  position    SMALLINT UNSIGNED NOT NULL,
  is_optional TINYINT(1) NOT NULL DEFAULT 0,
  FOREIGN KEY (quest_id) REFERENCES quests(id) ON DELETE CASCADE,
  UNIQUE KEY uq_obj_pos (quest_id, position)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS quest_rewards (
  id       BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  quest_id BIGINT UNSIGNED NOT NULL,
  type     ENUM('xp','gold','item','text') NOT NULL,
  amount   INT UNSIGNED NULL,
  label    VARCHAR(150) NULL,
  FOREIGN KEY (quest_id) REFERENCES quests(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS quest_assignments (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  quest_id    BIGINT UNSIGNED NOT NULL,
  member_id   BIGINT UNSIGNED NOT NULL,
  status      ENUM('assigned','accepted','completed','failed') NOT NULL DEFAULT 'assigned',
  assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_assign (quest_id, member_id),
  FOREIGN KEY (quest_id)  REFERENCES quests(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES campaign_members(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS objective_progress (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  objective_id  BIGINT UNSIGNED NOT NULL,
  assignment_id BIGINT UNSIGNED NOT NULL,
  completed_at  DATETIME NULL,
  marked_by     BIGINT UNSIGNED NULL,
  UNIQUE KEY uq_progress (objective_id, assignment_id),
  FOREIGN KEY (objective_id)  REFERENCES quest_objectives(id) ON DELETE CASCADE,
  FOREIGN KEY (assignment_id) REFERENCES quest_assignments(id) ON DELETE CASCADE,
  FOREIGN KEY (marked_by)     REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS quest_status_history (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  quest_id    BIGINT UNSIGNED NOT NULL,
  from_status VARCHAR(20) NULL,
  to_status   VARCHAR(20) NOT NULL,
  changed_by  BIGINT UNSIGNED NULL,
  changed_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (quest_id)   REFERENCES quests(id) ON DELETE CASCADE,
  FOREIGN KEY (changed_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
