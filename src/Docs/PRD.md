# QuestBoard: Product Requirements Document

**Title:** QuestBoard: A Theatre of the Mind Virtual Tabletop with Integrated QuestBoard for Tabletop Role-Playing Games
**Version:** 1.0 (draft)
**Related docs:** [ARCHITECTURE.md](ARCHITECTURE.md) · [DATABASE.md](DATABASE.md) · [API.md](API.md) · [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) · [ROADMAP.md](ROADMAP.md)

---

## 1. Summary

QuestBoard is a web platform where tabletop RPG players find campaigns, join groups, schedule sessions, manage characters, and play live. Game Masters (GMs) publish and run campaigns, post quests to a shared board, manage their party, and host sessions in a text-first virtual game room with chat, dice, and scene narration.

"Theatre of the mind" means play is driven by narration, not battle maps. The room centres on the GM's scene description, in-character chat, and dice. Konva.js is an optional lightweight layer for tokens and a simple scene board, never the core experience.

## 2. Problem

- Players struggle to find GMs and groups that match their system, genre, schedule, and experience level.
- GMs track applicants, availability, quests, and attendance across chat apps, spreadsheets, and calendars.
- General virtual tabletops are map-first and heavy for groups who play in the imagination.
- Quest tracking is usually a note the GM keeps privately, so players lose sight of what is open, active, done, or failed.

## 3. Goals and non-goals

### Goals
1. One place to discover a campaign, apply, get accepted, and play.
2. A **Quest Board** per campaign that both sides can see and update according to their role.
3. A low-friction live room: scene text, two chat channels, dice, and character sheet access.
4. Scheduling that handles availability, confirmations, reminders, and attendance history.
5. Give GMs campaign, quest, and attendance reporting (PDF and CSV export).

### Non-goals (v1)
- Full battle-map engine, fog of war, dynamic lighting.
- Rules automation for any specific RPG system (sheets are configurable, not rule-enforcing).
- Voice or video calling (players use an external tool).
- Native mobile apps (responsive web only).
- Payments or paid campaigns.

## 4. Users and roles

| Role | Description | Primary jobs |
|---|---|---|
| **Player** | Looks for a game and plays in it | Find a campaign, apply, build a character, attend sessions, track quests |
| **Game Master** | Owns and runs campaigns | Recruit, run sessions, publish scenes and quests, review characters |
| **Admin** (minimal, v1.1) | Platform moderation | Handle reports, remove content, suspend accounts |

One account can act as both. The role is chosen per campaign: a user is the Owner of campaigns they create and a Member of campaigns they join.

## 5. Glossary

The source documents use "quest" in two senses. This PRD fixes the terms:

| Term | Meaning |
|---|---|
| **Campaign** | A game group posted by a GM: system, genre, schedule, capacity, story. This is what the functional-requirements text calls a "posted quest". |
| **Quest** | A task inside a campaign with objectives, difficulty, and rewards. Lives on the Quest Board. |
| **Quest Board** | The in-campaign list of quests by status (available, active, completed, failed). |
| **Session** | One scheduled meeting date/time of a campaign. |
| **Game room** | The live space where a session is played. |
| **Scene** | A GM-published narrative moment shown to players in the room. |

## 6. Scope by priority

Priorities use MoSCoW. The feature IDs map to the lettered groups in the source feature list (P = Player side, G = GM side).

### Must have (MVP)
| ID | Feature | Source groups |
|---|---|---|
| M1 | Registration, login/logout, password recovery, profile with preferences | P-A, G-A |
| M2 | Campaign creation, edit, draft/publish, visibility, capacity, chapters | G-C |
| M3 | Campaign discovery: browse, search, filter (system, genre, difficulty, capacity), detail view | P-B |
| M4 | Apply, cancel, approve/reject, invitations, accept/decline, member list | P-C, G-E, G-F |
| M5 | Character create/edit/delete, attributes, skills, inventory, select for campaign, GM approve/reject | P-D, G-I |
| M6 | Quest Board: GM creates quests with objectives and rewards, assigns to party or players, updates status; players view and track progress | P-F, G-D |
| M7 | Game room: join, participants, scene display, IC and OOC chat, dice roller with history | P-G, G-G, G-J |
| M8 | GM scene management: create, edit, publish, switch active scene | G-H |
| M9 | Session scheduling: create, availability, confirm/decline, reminders, reschedule, cancel | P-H, G-K |
| M10 | In-app notifications | P-I |

### Should have
| ID | Feature |
|---|---|
| S1 | GM dashboard with counts and recent activity (G-B) |
| S2 | Story events linked to quests, NPC profiles, private GM notes (G-H) |
| S3 | Announcements and messages to all or selected members (G-M) |
| S4 | Campaign progress tracking: chapters, milestones, timeline (G-L) |
| S5 | Favorites, featured and recent campaigns, GM profiles (P-B) |
| S6 | Custom dice formulas, private GM rolls, roll visibility (G-J) |
| S7 | Session summaries and previous-session recap (P-G, G-K) |
| S8 | Reports and exports to PDF and CSV (G-N) |
| S9 | Report inappropriate content (to GM; to Admin in v1.1) |

### Could have
| ID | Feature |
|---|---|
| C1 | Community discussions, posts, comments, replies (P-J) |
| C2 | Campaign reviews and GM ratings |
| C3 | Recommended campaigns from stored preferences |
| C4 | Konva scene board with draggable tokens and character markers |
| C5 | Private direct messages |
| C6 | Room password and invitation link |

### Won't have (this version)
Battle-map automation, voice/video, payments, native apps, email-digest personalization.

## 7. User stories and acceptance criteria

Acceptance criteria use Given/When/Then shorthand. Each Must-have group has at least one story to test against.

### Accounts (M1)
- **US-01** As a visitor, I register with email, username, and password. *Done when:* duplicate email or username is rejected with a field-level message, the password is stored hashed, and I land on profile setup after sign-up.
- **US-02** As a user, I recover my password by email. *Done when:* a reset link expires after 30 minutes, works once, and does not reveal whether the email exists.
- **US-03** As a player, I set system preferences, genres, experience level, and availability. *Done when:* values persist and pre-fill campaign filters.

### Discovery and joining (M3, M4)
- **US-04** As a player, I filter campaigns by system, genre, difficulty, and open slots. *Done when:* filters combine, results update without a full page reload, and a campaign with zero slots shows "Full" with a waiting list option.
- **US-05** As a player, I apply to a campaign with a message and a chosen character. *Done when:* the GM is notified, my status shows Pending, and I can cancel while Pending.
- **US-06** As a GM, I approve or reject applicants. *Done when:* approval creates a membership, decrements open slots, and notifies the player. Rejection can include a reason.
- **US-07** As a GM, I close recruitment. *Done when:* the campaign disappears from open results and new applications are blocked, but existing members are unaffected.

### Characters (M5)
- **US-08** As a player, I build a character with class/role, attributes, skills, background, portrait, and inventory. *Done when:* the sheet saves as a draft, can be duplicated as a template, and tracks XP and level.
- **US-09** As a GM, I approve, reject, or request revisions on a character. *Done when:* the player sees the status and the GM's comment, and only Approved characters can enter the game room.

### Quest Board (M6)
- **US-10** As a GM, I create a quest with objectives in a set order, rewards, difficulty, and optional deadline, then assign it to the party or selected players. *Done when:* assigned players get a notification and see it under Active or Available per its availability setting.
- **US-11** As a GM, I mark objectives complete and the quest completed or failed. *Done when:* progress percentage updates, status history is kept, and the quest moves to the matching board column.
- **US-12** As a player, I see only quests that are published and meant for me, with completed and remaining objectives. *Done when:* GM-only draft quests and hidden quests are never returned by the API.

### Game room (M7, M8)
- **US-13** As a GM, I start a session in a room and publish a scene. *Done when:* all connected players see the new scene text and image within one second without refreshing.
- **US-14** As a participant, I post in **In-character** or **Out-of-character** chat. *Done when:* the channels are visually distinct, history loads on join, and the GM can remove a message.
- **US-15** As a participant, I roll dice from a type list (d4 to d100) or a formula. *Done when:* the server generates the result, every allowed viewer sees the same result, and it appears in roll history with the roller and time. GM private rolls are visible only to the GM.
- **US-16** As a player, I open my character sheet during play without leaving the room.

### Scheduling (M9)
- **US-17** As a GM, I create a session with title, date, start, end, and campaign. *Done when:* members are notified and can respond Confirm, Decline, or Maybe.
- **US-18** As a member, I get a reminder before each session. *Done when:* reminders fire 24 hours and 1 hour before start, in my time zone.
- **US-19** As a GM, I reschedule or cancel. *Done when:* everyone is notified, previous confirmations reset on reschedule, and attendance is recorded after the session.

## 8. Functional requirements (by module)

Numbered for traceability; "shall" means required for MVP.

**FR-AUTH**
1. The system shall authenticate with email or username and password and issue short-lived access tokens with refresh.
2. The system shall let a user hold both Player and GM capabilities on one account.
3. The system shall support profile picture upload with type and size limits.

**FR-CAMP**
1. A campaign shall have a status of `draft`, `recruiting`, `active`, `paused`, `completed`, or `archived`.
2. Only the Owner shall edit, publish, archive, or delete a campaign.
3. Private campaigns shall be reachable only by invitation.
4. Chapters shall be orderable.

**FR-MATCH**
1. Each user shall have at most one open application per campaign.
2. Capacity shall be enforced on approval, not application.
3. When the campaign is full, additional approved applicants shall go to the waiting list in order.

**FR-CHAR**
1. A character shall belong to one user and may be attached to many campaigns through a campaign-character link (one active per campaign).
2. Attribute sets shall be flexible per RPG system (key/value), not hard-coded to one ruleset.

**FR-QUEST**
1. A quest shall have 1..n ordered objectives.
2. Quest status shall follow `draft → available → active → completed | failed`, with `expired` when the deadline passes unresolved.
3. Quest assignment shall target the whole party or named members.
4. Rewards shall be recorded as typed entries (XP, item, gold, text) so completion can feed character XP.

**FR-ROOM**
1. A room shall belong to one campaign. A session shall belong to one room.
2. Only the GM shall start, pause, resume, end, publish scenes, and kick participants.
3. Dice results shall be generated and stored server-side.
4. Chat and dice history shall be persisted per session.

**FR-SCHED**
1. Times shall be stored in UTC and shown in the viewer's time zone.
2. Reminders shall be scheduled jobs, not client timers.

**FR-NOTIF**
1. Notifications shall be created server-side, delivered in real time when online, and kept in history.

**FR-REPORT**
1. GM reports shall be exportable as PDF and CSV and scoped to that GM's own campaigns.

## 9. Non-functional requirements

| Area | Requirement |
|---|---|
| Performance | Page API responses under 500 ms at p95 for list endpoints on the free-tier target; real-time events delivered under 1 s to participants in the same room |
| Capacity (thesis target) | 10 concurrent rooms, 8 participants each, with no dropped events |
| Security | Passwords hashed with bcrypt or Argon2; parameterised queries only; role and ownership checks on every endpoint; rate limiting on auth and chat; input validation on server; CORS locked to the frontend origin |
| Privacy | Privacy settings control profile visibility; users can delete their account and personal data |
| Availability | Free-tier hosts sleep when idle; the UI shall show a "waking the server" state and retry on first load |
| Accessibility | WCAG 2.2 AA contrast, full keyboard navigation, visible focus, reduced-motion support |
| Responsiveness | Usable from 360 px width; game room has a dedicated mobile layout |
| Maintainability | TypeScript on both ends where possible, shared DTO types, lint and format on commit |
| Browser support | Latest two versions of Chrome, Edge, Firefox, Safari |

## 10. Key flows

**Find and join:** Browse → filter → campaign detail → pick character → apply → GM reviews → approved → appears in *My campaigns*.

**Run a session:** GM creates session → members confirm → reminder → GM starts room → players join → GM publishes scene → chat and dice → GM ends session → attendance and summary saved.

**Quest lifecycle:** GM drafts quest → publishes → assigns → players track → GM updates objectives → completes or fails → rewards recorded → history kept.

## 11. Success metrics (for evaluation chapter)

| Metric | Target |
|---|---|
| Task completion in usability test (apply to a campaign) | ≥ 90% of testers without help |
| System Usability Scale | ≥ 75 |
| Dice/scene event latency in test sessions | median < 500 ms |
| Critical defects at release | 0 open |
| Postman suite pass rate | 100% on Must-have endpoints |

## 12. Assumptions, risks, open questions

| # | Item | Impact | Handling |
|---|---|---|---|
| 1 | Scope in the feature list (~330 items) is larger than a thesis timeline | High | MoSCoW above; build Must-haves first |
| 2 | Render does not offer managed MySQL | High | Use an external MySQL host (see ARCHITECTURE.md) |
| 3 | Free-tier backends sleep and drop WebSockets | Medium | Keep-alive ping for demos, reconnect logic, document the limit |
| 4 | "Quest" used for both campaign and task in the source text | Medium | Glossary in section 5; confirm with your adviser |
| 5 | Email delivery for recovery and reminders needs a provider | Medium | Use a free transactional email tier |
| 6 | Image uploads cannot live on ephemeral host disks | Medium | Use external object/image storage |
| 7 | User-generated content and reports need moderation | Medium | GM handles in v1, Admin role in v1.1 |

**Open questions for you:** Is there a defined user count or deployment target for the panel defence? Is the Admin role in scope? Should recommendations (C3) be rule-based filtering or something smarter?
