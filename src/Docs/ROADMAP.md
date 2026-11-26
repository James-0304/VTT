# QuestBoard: Roadmap and Delivery Plan

Sprints are two weeks. Adjust the count to your thesis calendar; the **order** matters more than the dates. Each phase ends with something demonstrable.

## 1. Phases

| Phase | Sprint | Goal | Scope (PRD IDs) | Demo at end |
|---|---|---|---|---|
| 0 | 1 | Foundations | Repo, CI, Docker MySQL, migrations 001-002, design tokens, Angular shell, auth endpoints | Register and log in on a themed shell |
| 1 | 2 | Identity and campaigns | M1, M2 | GM creates and publishes a campaign; profile with preferences |
| 2 | 3 | Discovery and joining | M3, M4 | Player filters, applies; GM approves; capacity enforced |
| 3 | 4 | Characters | M5 | Build a sheet, GM approves, attach to campaign |
| 4 | 5 | Quest Board | M6 | GM posts quest with objectives; players track progress |
| 5 | 6 | Scheduling | M9, M10 | Create session, confirm, reminder fires, in-app notification |
| 6 | 7-8 | Game room | M7, M8 | Live room: scene publish, IC/OOC chat, server dice, reconnect |
| 7 | 9 | GM tools | S1-S4, S6 | Dashboard, story events, NPCs, notes, announcements, custom dice |
| 8 | 10 | Reports and polish | S5, S7-S9, accessibility pass | PDF/CSV export, session summaries, report content |
| 9 | 11 | Hardening | Security checklist, load test (10 rooms), usability test | SUS results, test report |
| 10 | 12 | Stretch | C1-C6 as time allows (Konva board first) | Optional |

**Cut line:** if time runs short, drop from the bottom: C-items, then S8, S5, S3. Do not cut M7 and M8; the game room is the thesis.

## 2. Build order inside a feature

1. Migration and seed
2. Repo and service with unit tests (business rules first)
3. Route, Zod schema, Postman requests (success and failure)
4. Angular service and screen using design-system components
5. Role and visibility tests (player must not see GM data)
6. Update API.md and the Postman collection

## 3. Definition of done

- [ ] Acceptance criteria from the PRD story pass
- [ ] Unit tests for rules; Postman requests for 200, 400, 401, 403, 404 (and 409 where applicable)
- [ ] No GM-only field reachable by a player (checked)
- [ ] Keyboard-usable, focus visible, contrast per design system
- [ ] Works at 360 px and 1280 px
- [ ] Lint, type check, and CI green
- [ ] Docs updated (API, DATABASE if schema changed)

## 4. Traceability

| PRD ID | Tables | Endpoints | Screens |
|---|---|---|---|
| M1 | users, profiles, user_systems, user_genres | `/auth/*`, `/me*` | Register, Login, Profile |
| M2 | campaigns, chapters | `/campaigns*` | GM campaign editor |
| M3 | campaigns, favorites | `GET /campaigns*` | Discover, Campaign detail |
| M4 | applications, invitations, campaign_members | `/applications*`, `/invitations*` | Apply, Applicants |
| M5 | characters + children, character_reviews | `/characters*` | Builder, Sheet, Review |
| M6 | quests + children | `/quests*` | Quest Board, Quest editor |
| M7 | game_rooms, sessions, chat_messages, dice_rolls | `/rooms*`, socket events | Game room |
| M8 | scenes, npcs | `/scenes*`, `scene:publish` | Scene editor |
| M9 | sessions, availability, attendance, reminders | `/sessions*` | Calendar, Session editor |
| M10 | notifications | `/me/notifications*`, `notification:new` | Bell, History |

## 5. Test plan summary

| Risk | Test |
|---|---|
| Two GMs approvals exceed capacity | Concurrent approve test; expect one `409 CAMPAIGN_FULL` |
| Player sees draft quest or GM note | Role matrix tests for every list/detail endpoint |
| Client forges dice | Socket test: client sends `total`; server ignores it |
| GM-only roll leaks | Join as player, GM rolls `gm_only`, assert no event received |
| Reconnect loses messages | Drop socket, send 5 messages, reconnect, `room:sync` returns all |
| Reminder sent twice | Run job twice for the same window; one notification per user |
| Timezone drift | Create session in `Asia/Manila`, view in `UTC` and `America/New_York` |
| Cold start breaks demo | Test first request after 20 minutes idle; confirm UI retry state |

## 6. Evaluation plan (thesis chapter)

- **Functional:** Postman suite pass rate and a requirement-to-test matrix.
- **Performance:** measure p95 REST latency and socket event round trip with 10 rooms of 8 simulated users.
- **Usability:** 8-12 participants (mix of players and GMs), three tasks each (apply to a campaign; post a quest; run a short session), then the System Usability Scale.
- **Accessibility:** axe scan results plus manual keyboard walk-through.

## 7. Decisions to confirm with your adviser

1. Is the Admin role in scope, or does the GM moderate alone?
2. Is the "quest" vs "campaign" terminology in the PRD glossary acceptable?
3. Which external MySQL host and image storage will you use, given the free-tier limits?
4. Target concurrency for the defence (the plan assumes 10 rooms of 8 users).
5. Is recommendation (C3) required or a stretch goal?
