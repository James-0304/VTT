export interface ApiMeta {
  page?: number;
  pageSize?: number;
  total?: number;
  unreadCount?: number;
}

export interface ApiEnvelope<T> {
  data: T;
  meta?: ApiMeta;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  fields?: Record<string, string>;
}

export interface LookupItem {
  id: number;
  name: string;
  slug: string;
}

export interface AuthUser {
  id: number;
  email: string;
  username: string;
  displayName?: string;
  display_name?: string;
  avatarUrl?: string | null;
  avatar_url?: string | null;
  platformRole?: 'user' | 'admin';
  platform_role?: 'user' | 'admin';
  timeZone?: string;
  time_zone?: string;
  bio?: string | null;
  experience?: 'newcomer' | 'casual' | 'experienced' | 'veteran';
  playstyle?: string | null;
  gm_experience_notes?: string | null;
  visibility?: 'public' | 'members' | 'private';
  notify_email?: number | boolean;
  notify_in_app?: number | boolean;
  preferredSystems?: LookupItem[];
  preferredGenres?: LookupItem[];
  availability?: Array<{ id?: number; weekday: number; start_time: string; end_time: string }>;
}

export interface Campaign {
  id: number;
  owner_id: number;
  title: string;
  description: string | null;
  story_background: string | null;
  cover_url: string | null;
  system_id: number;
  genre_id: number;
  system_name?: string;
  genre_name?: string;
  owner_username?: string;
  owner_display_name?: string;
  difficulty: 'beginner' | 'standard' | 'hard' | 'deadly';
  max_players: number;
  requirements: string | null;
  preferred_experience: 'any' | 'newcomer' | 'casual' | 'experienced' | 'veteran';
  visibility: 'public' | 'private';
  status: 'draft' | 'recruiting' | 'active' | 'paused' | 'completed' | 'archived';
  recruitment_open: number | boolean;
  is_featured: number | boolean;
  member_count?: number;
  open_slots?: number;
  is_favorite?: number | boolean;
  isOwner?: boolean;
  isMember?: boolean;
  my_role?: string;
  myApplication?: Application | null;
  chapters?: Chapter[];
}

export interface Chapter {
  id: number;
  campaign_id: number;
  title: string;
  summary: string | null;
  position: number;
  status: 'upcoming' | 'active' | 'completed';
}

export interface CampaignMember {
  id: number;
  campaign_id: number;
  user_id: number;
  role: 'player' | 'co_gm' | 'spectator';
  character_id: number | null;
  username: string;
  display_name: string;
  avatar_url: string | null;
  character_name?: string | null;
  character_class?: string | null;
}

export interface Application {
  id: number;
  campaign_id: number;
  user_id: number;
  character_id: number | null;
  message: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'waitlisted' | 'cancelled';
  waitlist_position: number | null;
  decision_note: string | null;
  created_at: string;
  campaign_title?: string;
  system_name?: string;
  username?: string;
  display_name?: string;
  character_name?: string;
  character_class?: string;
  character_level?: number;
}

export interface Invitation {
  id: number;
  campaign_id: number;
  campaign_title?: string;
  system_name?: string;
  invited_by_name?: string;
  status: 'pending' | 'accepted' | 'declined' | 'expired' | 'revoked';
  created_at: string;
}

export interface Character {
  id: number;
  user_id: number;
  system_id: number;
  system_name?: string;
  name: string;
  portrait_url: string | null;
  class_role: string | null;
  background: string | null;
  level: number;
  experience: number;
  is_template: number | boolean;
  isOwner?: boolean;
  attributes?: Array<{ id?: number; attr_key: string; attr_value: number }>;
  skills?: Array<{ id?: number; name: string; kind: 'skill' | 'ability' | 'spell' | 'feature'; rank_value: number | null; description: string | null }>;
  items?: Array<{ id?: number; name: string; quantity: number; description: string | null }>;
  reviews?: Array<{ id: number; campaign_title: string; reviewer_name: string; status: string; comment: string | null; reviewed_at: string | null }>;
}

export type QuestStatus = 'draft' | 'available' | 'active' | 'completed' | 'failed' | 'expired';

export interface QuestObjective {
  id: number;
  quest_id: number;
  description: string;
  position: number;
  is_optional: number | boolean;
  completed?: boolean;
}

export interface QuestReward {
  id: number;
  quest_id: number;
  type: 'xp' | 'gold' | 'item' | 'text';
  amount: number | null;
  label: string | null;
}

export interface QuestAssignment {
  id: number;
  quest_id: number;
  member_id: number;
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  status: string;
}

export interface Quest {
  id: number;
  campaign_id: number;
  chapter_id: number | null;
  chapter_title?: string | null;
  title: string;
  description: string | null;
  story_background: string | null;
  image_url: string | null;
  category: 'main' | 'side' | 'personal' | 'bounty' | 'mystery';
  difficulty: 'trivial' | 'easy' | 'moderate' | 'hard' | 'deadly';
  requirements: string | null;
  deadline_at: string | null;
  availability: 'hidden' | 'board' | 'assigned_only';
  status: QuestStatus;
  objectives: QuestObjective[];
  rewards: QuestReward[];
  assignments: QuestAssignment[];
  progressPercent: number;
}

export interface Scene {
  id: number;
  campaign_id: number;
  chapter_id: number | null;
  title: string;
  description: string | null;
  location_text: string | null;
  environment_text: string | null;
  image_url: string | null;
  status: 'draft' | 'published';
  position: number;
}

export interface Npc {
  id: number;
  campaign_id: number;
  name: string;
  portrait_url: string | null;
  summary: string | null;
  background?: string | null;
  relationships?: string | null;
  is_revealed: number | boolean;
}

export interface StoryEvent {
  id: number;
  campaign_id: number;
  scene_id: number | null;
  quest_id: number | null;
  session_id: number | null;
  title: string;
  description: string | null;
  is_public: number | boolean;
  occurred_at: string | null;
}

export interface GameSession {
  id: number;
  campaign_id: number;
  campaign_title?: string;
  room_id: number | null;
  room_name?: string;
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string;
  status: 'scheduled' | 'live' | 'paused' | 'ended' | 'cancelled';
  summary: string | null;
  is_owner?: number | boolean;
  isOwner?: boolean;
  my_availability?: 'yes' | 'maybe' | 'no' | null;
  activeScene?: Scene | null;
  availability?: Array<{ user_id: number; username: string; display_name: string; response: 'yes' | 'maybe' | 'no'; note: string | null }>;
  attendance?: Array<{ user_id: number; username: string; display_name: string; status: 'present' | 'late' | 'absent' | 'excused' }>;
}

export interface ChatMessage {
  id: number;
  session_id: number;
  user_id: number;
  character_id: number | null;
  channel: 'ic' | 'ooc' | 'gm_whisper' | 'system';
  recipient_id: number | null;
  recipient_username?: string | null;
  recipient_display_name?: string | null;
  body: string;
  is_removed: number | boolean;
  created_at: string;
  username: string;
  display_name: string;
  character_name?: string | null;
}

export interface DiceRoll {
  id: number;
  session_id: number;
  user_id: number;
  character_id: number | null;
  formula: string;
  label: string | null;
  results: number[];
  total: number;
  visibility: 'public' | 'gm_only';
  created_at: string;
  username: string;
  display_name: string;
  character_name?: string | null;
}

export interface NotificationItem {
  id: number;
  type: string;
  title: string;
  body: string | null;
  link_path?: string | null;
  linkPath?: string | null;
  read_at: string | null;
  created_at?: string;
  createdAt?: string;
}
