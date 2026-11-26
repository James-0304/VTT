# QuestBoard: API Reference

Base URL: `/api/v1` · Format: JSON · Auth: `Authorization: Bearer <access token>` unless marked **public**.

## 1. Conventions

**Success**
```json
{ "data": { }, "meta": { "page": 1, "pageSize": 20, "total": 134 } }
```

**Error**
```json
{ "error": { "code": "CAMPAIGN_FULL", "message": "This campaign has no open slots.", "fields": { "characterId": "Choose an approved character." } } }
```

| HTTP | Meaning | Typical codes |
|---|---|---|
| 400 | Validation failed | `VALIDATION_ERROR` |
| 401 | Missing or expired token | `UNAUTHENTICATED`, `TOKEN_EXPIRED` |
| 403 | Authenticated but not allowed | `NOT_CAMPAIGN_OWNER`, `NOT_MEMBER` |
| 404 | Not found, or hidden from this role | `NOT_FOUND` |
| 409 | State conflict | `CAMPAIGN_FULL`, `DUPLICATE_APPLICATION`, `EMAIL_TAKEN` |
| 429 | Rate limited | `RATE_LIMITED` |

Rules: list endpoints paginate with `page` and `pageSize` (max 50). Chat and roll history use cursors (`before=<id>&limit=50`). Hidden resources return `404`, not `403`, when existence itself is private. Dates are ISO 8601 UTC.

## 2. REST endpoints

Role column: **P** = any authenticated user · **M** = campaign member · **O** = campaign owner (GM) · **A** = admin.

### Auth and account

| Method | Path | Role | Purpose |
|---|---|---|---|
| POST | `/auth/register` | public | Create account |
| POST | `/auth/login` | public | Issue access and refresh tokens |
| POST | `/auth/refresh` | public | Rotate refresh token |
| POST | `/auth/logout` | P | Revoke refresh token |
| POST | `/auth/forgot-password` | public | Send reset email |
| POST | `/auth/reset-password` | public | Set new password with token |
| GET | `/me` | P | Current user and profile |
| PATCH | `/me` | P | Edit account (email, time zone, notifications) |
| PATCH | `/me/profile` | P | Edit profile (bio, experience, preferences) |
| PUT | `/me/preferences` | P | Replace preferred systems, genres, availability |
| POST | `/me/avatar` | P | Upload avatar (multipart) |
| DELETE | `/me` | P | Delete account |
| GET | `/users/:id/profile` | P | Public profile or GM profile (respects privacy setting) |

### Lookups

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/systems` | public | RPG systems |
| GET | `/genres` | public | Genres |

### Discovery

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/campaigns` | P | Browse. Query: `q`, `systemId`, `genreId`, `difficulty`, `minSlots`, `sort=popular\|recent`, `featured=true`, `page` |
| GET | `/campaigns/:id` | P | Detail (private campaigns need membership or invitation) |
| GET | `/campaigns/recommended` | P | Based on stored preferences (Could have) |
| PUT | `/campaigns/:id/favorite` | P | Save to favorites |
| DELETE | `/campaigns/:id/favorite` | P | Remove favorite |
| GET | `/me/favorites` | P | Saved campaigns |

### Campaigns (GM)

| Method | Path | Role | Purpose |
|---|---|---|---|
| POST | `/campaigns` | P | Create (starts as draft; creator becomes owner) |
| PATCH | `/campaigns/:id` | O | Edit details |
| DELETE | `/campaigns/:id` | O | Soft delete |
| POST | `/campaigns/:id/publish` | O | Draft → recruiting/active |
| POST | `/campaigns/:id/archive` | O | Archive |
| PATCH | `/campaigns/:id/status` | O | Change status |
| POST | `/campaigns/:id/cover` | O | Upload cover image |
| PATCH | `/campaigns/:id/recruitment` | O | Open or close recruitment |
| GET | `/me/campaigns` | P | Campaigns I joined (`?role=member`) or own (`?role=owner`), filter `status` |
| GET/POST | `/campaigns/:id/chapters` | M / O | List / create chapters |
| PATCH/DELETE | `/campaigns/:id/chapters/:chapterId` | O | Edit / delete chapter |
| PUT | `/campaigns/:id/chapters/order` | O | Reorder chapters |
| GET | `/campaigns/:id/members` | M | Member list |
| DELETE | `/campaigns/:id/members/:userId` | O | Remove player |
| POST | `/campaigns/:id/leave` | M | Leave campaign |
| PATCH | `/campaigns/:id/members/:userId` | O | Role and permissions |
| GET | `/campaigns/:id/progress` | O | Chapters, milestones, timeline |

### Applications and invitations

| Method | Path | Role | Purpose |
|---|---|---|---|
| POST | `/campaigns/:id/applications` | P | Apply (`message`, `characterId`) |
| DELETE | `/applications/:id` | P | Cancel own pending application |
| GET | `/me/applications` | P | My applications and status |
| GET | `/campaigns/:id/applications` | O | Applicants (`status` filter) |
| POST | `/applications/:id/approve` | O | Approve (capacity-checked) |
| POST | `/applications/:id/reject` | O | Reject with optional note |
| GET | `/campaigns/:id/waitlist` | O | Waiting list |
| POST | `/campaigns/:id/invitations` | O | Invite a user |
| GET | `/campaigns/:id/invitations` | O | Invitation statuses |
| GET | `/me/invitations` | P | Invitations to me |
| POST | `/invitations/:id/accept` | P | Accept |
| POST | `/invitations/:id/decline` | P | Decline |

### Characters

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET/POST | `/me/characters` | P | List / create |
| GET/PATCH/DELETE | `/characters/:id` | owner or campaign GM | Read / edit / delete (edit and delete: character owner only) |
| POST | `/characters/:id/portrait` | P | Upload portrait |
| POST | `/characters/:id/duplicate` | P | Duplicate as template |
| PUT | `/characters/:id/attributes` | P | Replace attributes |
| PUT | `/characters/:id/skills` | P | Replace skills and abilities |
| PUT | `/characters/:id/items` | P | Replace inventory |
| POST | `/characters/:id/xp` | O | Award XP (level recalculated) |
| GET | `/campaigns/:id/characters` | O | All campaign characters |
| POST | `/campaigns/:id/characters/:characterId/review` | O | `approved`, `rejected`, or `revision_requested` with comment |

### Quests

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/campaigns/:id/quests` | M | Quest Board. Players receive only published quests visible to them; `status` filter |
| GET | `/quests/:id` | M | Quest detail with objectives and my progress |
| POST | `/campaigns/:id/quests` | O | Create (draft) |
| PATCH | `/quests/:id` | O | Edit |
| DELETE | `/quests/:id` | O | Delete |
| POST | `/quests/:id/image` | O | Upload image |
| POST | `/quests/:id/publish` | O | Publish and notify assignees |
| PATCH | `/quests/:id/status` | O | `active`, `completed`, `failed` (writes history) |
| PUT | `/quests/:id/objectives` | O | Replace ordered objectives |
| PUT | `/quests/:id/rewards` | O | Replace rewards |
| PUT | `/quests/:id/assignments` | O | Assign: `{ "scope": "party" }` or `{ "scope": "members", "memberIds": [..] }` |
| PATCH | `/quests/:id/objectives/:objectiveId/progress` | O | Mark objective complete for a member or all |
| GET | `/quests/:id/history` | O | Status history |
| GET | `/campaigns/:id/quests/records` | M | Completed and failed records |

### Story, scenes, NPCs (GM)

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET/POST | `/campaigns/:id/scenes` | O (list also M for published) | Scenes |
| PATCH/DELETE | `/scenes/:id` | O | Edit / delete |
| POST | `/scenes/:id/image` | O | Upload scene image |
| POST | `/scenes/:id/publish` | O | Publish to players |
| GET/POST | `/campaigns/:id/npcs` | O (M sees revealed summaries) | NPCs |
| PATCH/DELETE | `/npcs/:id` | O | Edit / delete |
| GET/POST | `/campaigns/:id/events` | M / O | Story events (public only for M) |
| PATCH | `/events/:id` | O | Edit; link to quest |
| GET/POST | `/campaigns/:id/notes` | O | Private GM notes |
| PATCH/DELETE | `/notes/:id` | O | Edit / delete |

### Rooms and sessions

| Method | Path | Role | Purpose |
|---|---|---|---|
| POST | `/campaigns/:id/room` | O | Create room |
| PATCH | `/campaigns/:id/room` | O | Edit name, password, approval, permissions |
| DELETE | `/campaigns/:id/room` | O | Delete room |
| POST | `/campaigns/:id/room/invite-link` | O | Generate invite code |
| POST | `/rooms/join` | P | Join with invite code and optional password |
| GET | `/campaigns/:id/sessions` | M | Upcoming and past sessions; `from`, `to` for calendar |
| POST | `/campaigns/:id/sessions` | O | Create session |
| GET | `/sessions/:id` | M | Detail with participants |
| PATCH | `/sessions/:id` | O | Edit / reschedule (resets confirmations) |
| DELETE | `/sessions/:id` | O | Cancel |
| POST | `/sessions/:id/start` | O | Go live |
| POST | `/sessions/:id/pause` / `resume` / `end` | O | Control |
| PUT | `/sessions/:id/availability` | M | `yes`, `maybe`, `no` |
| PUT | `/sessions/:id/attendance` | O | Record attendance for members |
| PUT | `/sessions/:id/summary` | O | Save summary |
| GET | `/sessions/:id/chat` | M | Chat history (cursor) |
| GET | `/sessions/:id/rolls` | M | Roll history (GM-only rolls omitted for players) |
| GET | `/me/schedule` | P | My sessions across campaigns |

### Communication and community

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/me/notifications` | P | History (`unread=true`) |
| PATCH | `/me/notifications/:id/read` | P | Mark read |
| POST | `/me/notifications/read-all` | P | Mark all read |
| GET/POST | `/campaigns/:id/announcements` | M / O | List / create |
| PATCH/DELETE | `/announcements/:id` | O | Edit / delete |
| POST | `/campaigns/:id/messages` | O | Message all or selected members (`recipientIds`) |
| GET/POST | `/posts` | P | Community posts (Could have) |
| PATCH/DELETE | `/posts/:id` | author | Edit / delete own |
| POST | `/posts/:id/comments` | P | Comment or reply (`parentId`) |
| POST | `/campaigns/:id/reviews` | M | Review a completed campaign |
| POST | `/reports` | P | Report user, post, comment, message, or campaign |
| GET | `/campaigns/:id/reports` | O | Reports in my campaign |
| GET/PATCH | `/admin/reports` | A | Moderation queue (v1.1) |

### GM dashboard and reports

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/gm/dashboard` | P (own data) | Counts, pending applications, upcoming sessions, recent activity |
| GET | `/gm/reports/campaigns/:id` | O | Campaign, participation, quest, attendance statistics (JSON) |
| GET | `/gm/reports/campaigns/:id/export?type=pdf\|csv&report=quests` | O | Download |

## 3. Realtime events (Socket.IO)

Connect with `io(API_URL, { auth: { token } })`. Every client emit expects an **acknowledgement** `{ ok: true, data }` or `{ ok: false, error }`.

### Client → server

| Event | Payload | Who | Effect |
|---|---|---|---|
| `room:join` | `{ sessionId, password? }` | M, O | Join `session:{id}`, receive `room:state` |
| `room:sync` | `{ lastChatId, lastRollId }` | M, O | Returns missed items after reconnect |
| `room:leave` | `{ sessionId }` | M, O | Leave |
| `chat:send` | `{ channel: 'ic'\|'ooc', body, characterId? }` | M, O | Persist and broadcast |
| `chat:whisper` | `{ recipientId, body }` | O | GM-only whisper |
| `chat:remove` | `{ messageId }` | O | Remove message |
| `dice:roll` | `{ formula, label?, visibility? }` | M, O | Server rolls; players always `public`; GM may use `gm_only` |
| `scene:publish` | `{ sceneId }` | O | Set active scene and broadcast |
| `session:start` / `pause` / `resume` / `end` | `{ sessionId }` | O | Change state and broadcast |
| `participant:kick` | `{ userId }` | O | Remove from room |
| `board:move` | `{ tokenId, x, y }` | O (M for own token if allowed) | Move token (Could have) |

### Server → client

| Event | Payload | Audience |
|---|---|---|
| `room:state` | `{ session, activeScene, participants, recentChat, recentRolls }` | joiner |
| `presence:update` | `{ userId, status: 'online'\|'offline' }` | room |
| `chat:message` | `{ id, channel, user, character?, body, createdAt }` | room (whispers: sender and recipient only) |
| `chat:removed` | `{ messageId }` | room |
| `dice:result` | `{ id, user, formula, label, results, total, visibility, createdAt }` | room, or GM only when `gm_only` |
| `scene:changed` | `{ scene }` | room |
| `session:state` | `{ status }` | room |
| `participant:kicked` | `{ userId }` | room |
| `notification:new` | `{ id, type, title, body, linkPath }` | the user (`user:{id}` room) |
| `board:update` | `{ tokenId, x, y }` | room |
| `error:event` | `{ code, message }` | sender |

### Dice formula grammar (server-validated)

```
roll    := term (("+" | "-") term)*
term    := dice | integer
dice    := count "d" sides [modifier]
modifier:= "kh" n | "kl" n | "dh" n | "dl" n | "!" 
limits  := count ≤ 100, sides ∈ [2, 1000], total terms ≤ 10
```

Examples: `1d20+5`, `4d6dl1`, `2d20kh1+3`, `d100`. Anything outside the grammar returns `VALIDATION_ERROR`; formulas are never evaluated with `eval`.

## 4. Postman collection layout

```
QuestBoard
  00 Setup            (environments: local, staging, production; token variable)
  01 Auth             register, login, refresh, forgot, reset, logout
  02 Profile
  03 Discovery
  04 Campaigns (GM)
  05 Applications
  06 Characters
  07 Quests
  08 Story
  09 Sessions and rooms
  10 Notifications
  11 Reports
  99 Negative tests   (401, 403, 404, 409, 429 for each module)
```

Every request has tests for status code, response shape, and one business rule (for example, approving past capacity returns `409 CAMPAIGN_FULL`). Run with Newman in CI.
