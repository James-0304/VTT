# QuestBoard: Database Design

**Engine:** MySQL 8.0, InnoDB, `utf8mb4_0900_ai_ci`
**Conventions:** `snake_case`, plural table names, `BIGINT UNSIGNED` surrogate keys, all timestamps in UTC (`DATETIME`), soft delete only where history matters (`deleted_at`). Enums are used for small closed sets; open sets (systems, genres) are lookup tables.

---

## 1. Entity overview

```mermaid
erDiagram
  users ||--o| profiles : has
  users ||--o{ campaigns : owns
  users ||--o{ characters : creates
  users ||--o{ notifications : receives
  campaigns ||--o{ chapters : contains
  campaigns ||--o{ campaign_members : has
  campaigns ||--o{ applications : receives
  campaigns ||--o{ invitations : sends
  campaigns ||--o{ quests : posts
  campaigns ||--o{ sessions : schedules
  campaigns ||--o{ scenes : narrates
  campaigns ||--o{ npcs : features
  campaigns ||--o{ announcements : publishes
  campaigns ||--o| game_rooms : hosts
  campaign_members }o--o| characters : plays
  characters ||--o{ character_skills : knows
  characters ||--o{ character_items : carries
  quests ||--o{ quest_objectives : has
  quests ||--o{ quest_assignments : assigned
  quests ||--o{ quest_rewards : grants
  quest_assignments ||--o{ objective_progress : tracks
  sessions ||--o{ session_availability : collects
  sessions ||--o{ session_attendance : records
  sessions ||--o{ chat_messages : contains
  sessions ||--o{ dice_rolls : contains
  game_rooms ||--o{ sessions : runs
  scenes ||--o{ story_events : triggers
  story_events }o--o| quests : links
```

### Table groups

| Group | Tables |
|---|---|
| Identity | `users`, `profiles`, `rpg_systems`, `genres`, `user_systems`, `user_genres`, `password_resets`, `refresh_tokens` |
| Campaigns | `campaigns`, `chapters`, `campaign_members`, `applications`, `invitations`, `favorites` |
| Characters | `characters`, `character_attributes`, `character_skills`, `character_items`, `character_reviews` |
| Quests | `quests`, `quest_objectives`, `quest_rewards`, `quest_assignments`, `objective_progress`, `quest_status_history` |
| Story | `scenes`, `story_events`, `npcs`, `scene_npcs`, `gm_notes` |
| Live play | `game_rooms`, `sessions`, `chat_messages`, `dice_rolls`, `board_tokens` |
| Scheduling | `session_availability`, `session_attendance`, `reminders` |
| Social | `notifications`, `announcements`, `messages`, `posts`, `comments`, `reviews`, `reports` |

---

## 2. Schema (DDL)

Run in order. Foreign keys are declared inline; `ON DELETE` choices are noted in section 3.

### 2.1 Identity

```sql
CREATE TABLE users (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email         VARCHAR(255) NOT NULL,
  username      VARCHAR(40)  NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  platform_role ENUM('user','admin') NOT NULL DEFAULT 'user',
  status        ENUM('active','suspended','deleted') NOT NULL DEFAULT 'active',
  time_zone     VARCHAR(64) NOT NULL DEFAULT 'UTC',
  email_verified_at DATETIME NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at    DATETIME NULL,
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_username (username)
);

CREATE TABLE profiles (
  user_id        BIGINT UNSIGNED PRIMARY KEY,
  display_name   VARCHAR(80) NOT NULL,
  avatar_url     VARCHAR(500) NULL,
  bio            TEXT NULL,                       -- gaming biography
  experience     ENUM('newcomer','casual','experienced','veteran') NOT NULL DEFAULT 'newcomer',
  playstyle      VARCHAR(120) NULL,
  gm_experience_notes TEXT NULL,
  visibility     ENUM('public','members','private') NOT NULL DEFAULT 'public',
  notify_email   TINYINT(1) NOT NULL DEFAULT 1,
  notify_in_app  TINYINT(1) NOT NULL DEFAULT 1,
  CONSTRAINT fk_profiles_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE rpg_systems (
  id   SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE,               -- D&D 5e, Pathfinder 2e, Call of Cthulhu...
  slug VARCHAR(80) NOT NULL UNIQUE
);

CREATE TABLE genres (
  id   SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(60) NOT NULL UNIQUE,
  slug VARCHAR(60) NOT NULL UNIQUE
);

CREATE TABLE user_systems (
  user_id   BIGINT UNSIGNED NOT NULL,
  system_id SMALLINT UNSIGNED NOT NULL,
  PRIMARY KEY (user_id, system_id),
  FOREIGN KEY (user_id)   REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (system_id) REFERENCES rpg_systems(id) ON DELETE CASCADE
);

CREATE TABLE user_genres (
  user_id  BIGINT UNSIGNED NOT NULL,
  genre_id SMALLINT UNSIGNED NOT NULL,
  PRIMARY KEY (user_id, genre_id),
  FOREIGN KEY (user_id)  REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (genre_id) REFERENCES genres(id) ON DELETE CASCADE
);

CREATE TABLE user_availability (               -- recurring weekly availability
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    BIGINT UNSIGNED NOT NULL,
  weekday    TINYINT UNSIGNED NOT NULL,          -- 0=Sun..6=Sat
  start_time TIME NOT NULL,
  end_time   TIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE password_resets (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    BIGINT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL,                  -- SHA-256 of the emailed token
  expires_at DATETIME NOT NULL,
  used_at    DATETIME NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  KEY idx_pr_token (token_hash)
);

CREATE TABLE refresh_tokens (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    BIGINT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  revoked_at DATETIME NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  KEY idx_rt_token (token_hash)
);
```

### 2.2 Campaigns and membership

```sql
CREATE TABLE campaigns (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  owner_id      BIGINT UNSIGNED NOT NULL,
  title         VARCHAR(150) NOT NULL,
  description   TEXT NULL,
  story_background TEXT NULL,
  cover_url     VARCHAR(500) NULL,
  system_id     SMALLINT UNSIGNED NOT NULL,
  genre_id      SMALLINT UNSIGNED NOT NULL,
  difficulty    ENUM('beginner','standard','hard','deadly') NOT NULL DEFAULT 'standard',
  max_players   TINYINT UNSIGNED NOT NULL DEFAULT 5,
  requirements  TEXT NULL,
  preferred_experience ENUM('any','newcomer','casual','experienced','veteran') NOT NULL DEFAULT 'any',
  visibility    ENUM('public','private') NOT NULL DEFAULT 'public',
  status        ENUM('draft','recruiting','active','paused','completed','archived') NOT NULL DEFAULT 'draft',
  recruitment_open TINYINT(1) NOT NULL DEFAULT 0,
  is_featured   TINYINT(1) NOT NULL DEFAULT 0,
  published_at  DATETIME NULL,
  completed_at  DATETIME NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at    DATETIME NULL,
  FOREIGN KEY (owner_id)  REFERENCES users(id),
  FOREIGN KEY (system_id) REFERENCES rpg_systems(id),
  FOREIGN KEY (genre_id)  REFERENCES genres(id),
  KEY idx_campaign_discovery (status, visibility, recruitment_open, system_id, genre_id),
  KEY idx_campaign_owner (owner_id, status),
  FULLTEXT KEY ft_campaign_search (title, description)
);

CREATE TABLE chapters (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  campaign_id BIGINT UNSIGNED NOT NULL,
  title       VARCHAR(150) NOT NULL,
  summary     TEXT NULL,
  position    SMALLINT UNSIGNED NOT NULL,
  status      ENUM('upcoming','active','completed') NOT NULL DEFAULT 'upcoming',
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
  UNIQUE KEY uq_chapter_pos (campaign_id, position)
);

CREATE TABLE campaign_members (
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
  -- character FK added after characters table exists
);

CREATE TABLE applications (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  campaign_id  BIGINT UNSIGNED NOT NULL,
  user_id      BIGINT UNSIGNED NOT NULL,
  character_id BIGINT UNSIGNED NULL,
  message      TEXT NULL,
  status       ENUM('pending','approved','rejected','waitlisted','cancelled') NOT NULL DEFAULT 'pending',
  waitlist_position SMALLINT UNSIGNED NULL,
  decision_note VARCHAR(500) NULL,
  decided_at   DATETIME NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  open_key     TINYINT GENERATED ALWAYS AS (IF(status IN ('pending','waitlisted'),1,NULL)) STORED,
  UNIQUE KEY uq_one_open_application (campaign_id, user_id, open_key),
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id)     REFERENCES users(id) ON DELETE CASCADE,
  KEY idx_app_status (campaign_id, status)
);

CREATE TABLE invitations (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  campaign_id BIGINT UNSIGNED NOT NULL,
  invitee_id  BIGINT UNSIGNED NOT NULL,
  invited_by  BIGINT UNSIGNED NOT NULL,
  status      ENUM('pending','accepted','declined','expired','revoked') NOT NULL DEFAULT 'pending',
  expires_at  DATETIME NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  responded_at DATETIME NULL,
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
  FOREIGN KEY (invitee_id)  REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (invited_by)  REFERENCES users(id)
);

CREATE TABLE favorites (
  user_id     BIGINT UNSIGNED NOT NULL,
  campaign_id BIGINT UNSIGNED NOT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, campaign_id),
  FOREIGN KEY (user_id)     REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
);
```

### 2.3 Characters

```sql
CREATE TABLE characters (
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
);

ALTER TABLE campaign_members
  ADD CONSTRAINT fk_member_character FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE SET NULL;
ALTER TABLE applications
  ADD CONSTRAINT fk_app_character FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE SET NULL;

CREATE TABLE character_attributes (          -- flexible per system: STR, DEX, Sanity...
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  character_id BIGINT UNSIGNED NOT NULL,
  attr_key     VARCHAR(40) NOT NULL,
  attr_value   INT NOT NULL,
  UNIQUE KEY uq_attr (character_id, attr_key),
  FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
);

CREATE TABLE character_skills (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  character_id BIGINT UNSIGNED NOT NULL,
  name         VARCHAR(80) NOT NULL,
  kind         ENUM('skill','ability','spell','feature') NOT NULL DEFAULT 'skill',
  rank_value   INT NULL,
  description  TEXT NULL,
  FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
);

CREATE TABLE character_items (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  character_id BIGINT UNSIGNED NOT NULL,
  name         VARCHAR(100) NOT NULL,
  quantity     INT UNSIGNED NOT NULL DEFAULT 1,
  description  TEXT NULL,
  FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
);

CREATE TABLE character_reviews (             -- GM approval workflow per campaign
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
);
```

### 2.4 Quest Board

```sql
CREATE TABLE quests (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  campaign_id  BIGINT UNSIGNED NOT NULL,
  chapter_id   BIGINT UNSIGNED NULL,
  title        VARCHAR(150) NOT NULL,
  description  TEXT NULL,
  story_background TEXT NULL,
  image_url    VARCHAR(500) NULL,
  category     ENUM('main','side','personal','bounty','mystery') NOT NULL DEFAULT 'side',
  difficulty   ENUM('trivial','easy','moderate','hard','deadly') NOT NULL DEFAULT 'moderate',
  requirements TEXT NULL,
  deadline_at  DATETIME NULL,
  availability ENUM('hidden','board','assigned_only') NOT NULL DEFAULT 'board',
  status       ENUM('draft','available','active','completed','failed','expired') NOT NULL DEFAULT 'draft',
  published_at DATETIME NULL,
  closed_at    DATETIME NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
  FOREIGN KEY (chapter_id)  REFERENCES chapters(id) ON DELETE SET NULL,
  KEY idx_quest_board (campaign_id, status)
);

CREATE TABLE quest_objectives (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  quest_id    BIGINT UNSIGNED NOT NULL,
  description VARCHAR(500) NOT NULL,
  position    SMALLINT UNSIGNED NOT NULL,
  is_optional TINYINT(1) NOT NULL DEFAULT 0,
  FOREIGN KEY (quest_id) REFERENCES quests(id) ON DELETE CASCADE,
  UNIQUE KEY uq_obj_pos (quest_id, position)
);

CREATE TABLE quest_rewards (
  id        BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  quest_id  BIGINT UNSIGNED NOT NULL,
  type      ENUM('xp','gold','item','text') NOT NULL,
  amount    INT UNSIGNED NULL,
  label     VARCHAR(150) NULL,
  FOREIGN KEY (quest_id) REFERENCES quests(id) ON DELETE CASCADE
);

CREATE TABLE quest_assignments (
  id        BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  quest_id  BIGINT UNSIGNED NOT NULL,
  member_id BIGINT UNSIGNED NOT NULL,           -- campaign_members.id
  status    ENUM('assigned','accepted','completed','failed') NOT NULL DEFAULT 'assigned',
  assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_assign (quest_id, member_id),
  FOREIGN KEY (quest_id)  REFERENCES quests(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES campaign_members(id) ON DELETE CASCADE
);

CREATE TABLE objective_progress (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  objective_id  BIGINT UNSIGNED NOT NULL,
  assignment_id BIGINT UNSIGNED NOT NULL,
  completed_at  DATETIME NULL,
  marked_by     BIGINT UNSIGNED NULL,
  UNIQUE KEY uq_progress (objective_id, assignment_id),
  FOREIGN KEY (objective_id)  REFERENCES quest_objectives(id) ON DELETE CASCADE,
  FOREIGN KEY (assignment_id) REFERENCES quest_assignments(id) ON DELETE CASCADE,
  FOREIGN KEY (marked_by)     REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE quest_status_history (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  quest_id   BIGINT UNSIGNED NOT NULL,
  from_status VARCHAR(20) NULL,
  to_status  VARCHAR(20) NOT NULL,
  changed_by BIGINT UNSIGNED NULL,
  changed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (quest_id) REFERENCES quests(id) ON DELETE CASCADE,
  FOREIGN KEY (changed_by) REFERENCES users(id) ON DELETE SET NULL
);
```

### 2.5 Story, scenes, NPCs

```sql
CREATE TABLE scenes (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  campaign_id   BIGINT UNSIGNED NOT NULL,
  chapter_id    BIGINT UNSIGNED NULL,
  title         VARCHAR(150) NOT NULL,
  description   TEXT NULL,                       -- what the GM reads to players
  location_text TEXT NULL,
  environment_text TEXT NULL,
  image_url     VARCHAR(500) NULL,
  status        ENUM('draft','published') NOT NULL DEFAULT 'draft',
  position      SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
  FOREIGN KEY (chapter_id)  REFERENCES chapters(id) ON DELETE SET NULL
);

CREATE TABLE npcs (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  campaign_id   BIGINT UNSIGNED NOT NULL,
  name          VARCHAR(100) NOT NULL,
  portrait_url  VARCHAR(500) NULL,
  summary       TEXT NULL,                       -- shown to players
  background    TEXT NULL,                       -- GM only
  relationships TEXT NULL,                       -- GM only
  is_revealed   TINYINT(1) NOT NULL DEFAULT 0,
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
);

CREATE TABLE scene_npcs (
  scene_id BIGINT UNSIGNED NOT NULL,
  npc_id   BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (scene_id, npc_id),
  FOREIGN KEY (scene_id) REFERENCES scenes(id) ON DELETE CASCADE,
  FOREIGN KEY (npc_id)   REFERENCES npcs(id) ON DELETE CASCADE
);

CREATE TABLE story_events (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  campaign_id BIGINT UNSIGNED NOT NULL,
  scene_id    BIGINT UNSIGNED NULL,
  quest_id    BIGINT UNSIGNED NULL,
  session_id  BIGINT UNSIGNED NULL,
  title       VARCHAR(150) NOT NULL,
  description TEXT NULL,
  is_public   TINYINT(1) NOT NULL DEFAULT 1,
  occurred_at DATETIME NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
  FOREIGN KEY (scene_id)    REFERENCES scenes(id) ON DELETE SET NULL,
  FOREIGN KEY (quest_id)    REFERENCES quests(id) ON DELETE SET NULL
);

CREATE TABLE gm_notes (                          -- never returned to non-GM roles
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  campaign_id BIGINT UNSIGNED NOT NULL,
  author_id   BIGINT UNSIGNED NOT NULL,
  title       VARCHAR(150) NULL,
  body        TEXT NOT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
  FOREIGN KEY (author_id)   REFERENCES users(id)
);
```

### 2.6 Rooms, sessions, chat, dice

```sql
CREATE TABLE game_rooms (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  campaign_id   BIGINT UNSIGNED NOT NULL UNIQUE,
  name          VARCHAR(100) NOT NULL,
  password_hash VARCHAR(255) NULL,
  invite_code   CHAR(12) NULL UNIQUE,
  require_approval TINYINT(1) NOT NULL DEFAULT 0,
  active_scene_id BIGINT UNSIGNED NULL,
  chat_locked   TINYINT(1) NOT NULL DEFAULT 0,
  FOREIGN KEY (campaign_id)    REFERENCES campaigns(id) ON DELETE CASCADE,
  FOREIGN KEY (active_scene_id) REFERENCES scenes(id) ON DELETE SET NULL
);

CREATE TABLE sessions (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  campaign_id  BIGINT UNSIGNED NOT NULL,
  room_id      BIGINT UNSIGNED NULL,
  title        VARCHAR(150) NOT NULL,
  description  TEXT NULL,
  starts_at    DATETIME NOT NULL,                -- UTC
  ends_at      DATETIME NOT NULL,                -- UTC
  status       ENUM('scheduled','live','paused','ended','cancelled') NOT NULL DEFAULT 'scheduled',
  started_at   DATETIME NULL,
  ended_at     DATETIME NULL,
  summary      TEXT NULL,
  created_by   BIGINT UNSIGNED NOT NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
  FOREIGN KEY (room_id)     REFERENCES game_rooms(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by)  REFERENCES users(id),
  KEY idx_session_time (campaign_id, starts_at)
);

CREATE TABLE chat_messages (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id BIGINT UNSIGNED NOT NULL,
  user_id    BIGINT UNSIGNED NOT NULL,
  character_id BIGINT UNSIGNED NULL,             -- speaker for in-character posts
  channel    ENUM('ic','ooc','gm_whisper','system') NOT NULL,
  recipient_id BIGINT UNSIGNED NULL,             -- whisper target
  body       VARCHAR(2000) NOT NULL,
  is_removed TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id)    REFERENCES users(id),
  FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE SET NULL,
  KEY idx_chat_history (session_id, id)
);

CREATE TABLE dice_rolls (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id BIGINT UNSIGNED NOT NULL,
  user_id    BIGINT UNSIGNED NOT NULL,
  character_id BIGINT UNSIGNED NULL,
  formula    VARCHAR(60) NOT NULL,               -- "2d20kh1+5"
  label      VARCHAR(80) NULL,                   -- "Stealth check"
  results    JSON NOT NULL,                      -- [14, 6]
  total      INT NOT NULL,
  visibility ENUM('public','gm_only') NOT NULL DEFAULT 'public',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id)    REFERENCES users(id),
  KEY idx_roll_history (session_id, id)
);

CREATE TABLE custom_dice_formulas (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  campaign_id BIGINT UNSIGNED NOT NULL,
  name       VARCHAR(60) NOT NULL,
  formula    VARCHAR(60) NOT NULL,
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
);

CREATE TABLE board_tokens (                      -- optional Konva scene board (Could have)
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  scene_id   BIGINT UNSIGNED NOT NULL,
  character_id BIGINT UNSIGNED NULL,
  npc_id     BIGINT UNSIGNED NULL,
  label      VARCHAR(60) NULL,
  x          DECIMAL(8,2) NOT NULL DEFAULT 0,
  y          DECIMAL(8,2) NOT NULL DEFAULT 0,
  color      CHAR(7) NULL,
  FOREIGN KEY (scene_id)     REFERENCES scenes(id) ON DELETE CASCADE,
  FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE,
  FOREIGN KEY (npc_id)       REFERENCES npcs(id) ON DELETE CASCADE
);
```

### 2.7 Scheduling

```sql
CREATE TABLE session_availability (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id BIGINT UNSIGNED NOT NULL,
  user_id    BIGINT UNSIGNED NOT NULL,
  response   ENUM('yes','maybe','no') NOT NULL,
  note       VARCHAR(255) NULL,
  responded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_avail (session_id, user_id),
  FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id)    REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE session_attendance (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id BIGINT UNSIGNED NOT NULL,
  user_id    BIGINT UNSIGNED NOT NULL,
  status     ENUM('present','late','absent','excused') NOT NULL,
  recorded_by BIGINT UNSIGNED NULL,
  UNIQUE KEY uq_attend (session_id, user_id),
  FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id)    REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE reminders (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id BIGINT UNSIGNED NOT NULL,
  remind_at  DATETIME NOT NULL,
  kind       ENUM('24h','1h','custom') NOT NULL,
  sent_at    DATETIME NULL,
  FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
  KEY idx_due (sent_at, remind_at)
);
```

### 2.8 Communication and community

```sql
CREATE TABLE notifications (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    BIGINT UNSIGNED NOT NULL,
  type       VARCHAR(40) NOT NULL,               -- application.approved, quest.assigned, session.reminder ...
  title      VARCHAR(150) NOT NULL,
  body       VARCHAR(500) NULL,
  link_path  VARCHAR(255) NULL,                  -- in-app route
  read_at    DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  KEY idx_notif_user (user_id, read_at, created_at)
);

CREATE TABLE announcements (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  campaign_id BIGINT UNSIGNED NOT NULL,
  author_id   BIGINT UNSIGNED NOT NULL,
  title       VARCHAR(150) NOT NULL,
  body        TEXT NOT NULL,
  status      ENUM('draft','published') NOT NULL DEFAULT 'draft',
  published_at DATETIME NULL,
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
  FOREIGN KEY (author_id)   REFERENCES users(id)
);

CREATE TABLE messages (                          -- private DMs (Could have)
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  sender_id    BIGINT UNSIGNED NOT NULL,
  recipient_id BIGINT UNSIGNED NOT NULL,
  campaign_id  BIGINT UNSIGNED NULL,
  body         TEXT NOT NULL,
  read_at      DATETIME NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (sender_id)    REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE,
  KEY idx_msg_thread (recipient_id, sender_id, created_at)
);

CREATE TABLE posts (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  author_id  BIGINT UNSIGNED NOT NULL,
  campaign_id BIGINT UNSIGNED NULL,              -- NULL = public community
  title      VARCHAR(150) NOT NULL,
  body       TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  edited_at  DATETIME NULL,
  deleted_at DATETIME NULL,
  FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE
);

CREATE TABLE comments (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  post_id    BIGINT UNSIGNED NOT NULL,
  parent_id  BIGINT UNSIGNED NULL,
  author_id  BIGINT UNSIGNED NOT NULL,
  body       TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  edited_at  DATETIME NULL,
  deleted_at DATETIME NULL,
  FOREIGN KEY (post_id)   REFERENCES posts(id) ON DELETE CASCADE,
  FOREIGN KEY (parent_id) REFERENCES comments(id) ON DELETE CASCADE,
  FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE reviews (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  campaign_id BIGINT UNSIGNED NOT NULL,
  reviewer_id BIGINT UNSIGNED NOT NULL,
  gm_id       BIGINT UNSIGNED NOT NULL,
  rating      TINYINT UNSIGNED NOT NULL,         -- 1..5, enforced by CHECK
  body        TEXT NULL,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_review (campaign_id, reviewer_id),
  CONSTRAINT chk_rating CHECK (rating BETWEEN 1 AND 5),
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
  FOREIGN KEY (reviewer_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (gm_id)       REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE reports (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  reporter_id  BIGINT UNSIGNED NOT NULL,
  campaign_id  BIGINT UNSIGNED NULL,
  target_type  ENUM('user','post','comment','chat_message','campaign') NOT NULL,
  target_id    BIGINT UNSIGNED NOT NULL,
  reason       VARCHAR(500) NOT NULL,
  status       ENUM('open','reviewing','resolved','dismissed') NOT NULL DEFAULT 'open',
  handled_by   BIGINT UNSIGNED NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at  DATETIME NULL,
  FOREIGN KEY (reporter_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (handled_by)  REFERENCES users(id) ON DELETE SET NULL,
  KEY idx_report_open (status, created_at)
);
```

---

## 3. Design decisions

| Decision | Reason |
|---|---|
| **No fixed GM/Player role on `users`** | One account does both. Authority comes from `campaigns.owner_id` and `campaign_members.role`. |
| **`applications.open_key` generated column** | A unique index over `(campaign_id, user_id, open_key)` blocks two open applications per user but allows history, since `NULL` values never collide in MySQL unique indexes. |
| **Character attributes as key/value rows** | Different RPG systems use different stats. Avoids a column per stat and a migration per system. Trade-off: no per-system validation in SQL, so the API validates against a system template. |
| **Dice `results` as JSON** | Roll shape varies (keep-highest, exploding). The total is also stored for fast reporting. |
| **Server-side dice** | Clients cannot fake rolls. Roll `visibility` is enforced when emitting and when querying history. |
| **`DATETIME` in UTC, `TIME` zone on user** | Avoids DST bugs. Conversion happens in the Angular layer using `users.time_zone`. |
| **`ON DELETE CASCADE` vs `SET NULL`** | Cascade for owned children (chapters, scenes, objectives). `SET NULL` where history should survive (chat speaker, quest status editor). Campaigns and users use soft delete so cascade rarely fires. |
| **`gm_notes`, hidden NPC fields, draft quests, GM whispers** | Kept in separate tables or columns so role filters in queries are simple and a leak needs a code bug, not a column mix-up. |
| **Chat in MySQL, not Redis** | Thesis scale. Index `(session_id, id)` gives fast history pagination. Revisit if load grows. |

## 4. Index and query notes

- **Discovery:** `idx_campaign_discovery` serves status + visibility + recruitment + system/genre filters. Text search uses `MATCH ... AGAINST` on `ft_campaign_search`.
- **Popularity sort:** compute from `COUNT(favorites)` plus member count; if slow, cache in a `campaigns.popularity_score` column refreshed by a nightly job.
- **Chat/roll history:** keyset pagination (`WHERE id < :cursor ORDER BY id DESC LIMIT 50`), never `OFFSET`.
- **Reminders:** a scheduler runs every minute and selects `WHERE sent_at IS NULL AND remind_at <= UTC_TIMESTAMP()`.
- **Capacity check:** run inside a transaction with `SELECT ... FOR UPDATE` on the campaign row before approving, so two simultaneous approvals cannot exceed `max_players`.

## 5. Seed data

```sql
INSERT INTO rpg_systems (name, slug) VALUES
 ('Dungeons & Dragons 5e','dnd-5e'), ('Pathfinder 2e','pathfinder-2e'),
 ('Call of Cthulhu','call-of-cthulhu'), ('Cyberpunk RED','cyberpunk-red'),
 ('Vampire: The Masquerade','vtm'), ('Shadowrun','shadowrun'), ('Other / homebrew','other');

INSERT INTO genres (name, slug) VALUES
 ('High fantasy','high-fantasy'), ('Dark fantasy','dark-fantasy'), ('Horror','horror'),
 ('Sci-fi','sci-fi'), ('Cyberpunk','cyberpunk'), ('Mystery','mystery'),
 ('Post-apocalyptic','post-apoc'), ('Comedy','comedy');
```

## 6. Migrations and tooling

- Keep DDL as numbered migration files (`001_identity.sql`, `002_campaigns.sql`, …) run with **Knex migrations** (or **db-migrate**).
- Use a pooled client (`mysql2/promise`) with parameterised queries only.
- Daily automated backup on the database host; export a sanitized dump to the repo for the thesis appendix.
