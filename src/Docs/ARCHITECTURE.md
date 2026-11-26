# QuestBoard: Architecture and Tech Stack

## 1. System context

```mermaid
flowchart LR
  subgraph Browser
    A[Angular SPA<br/>TypeScript, SCSS, Bootstrap, Konva]
  end
  subgraph Vercel
    S[Static hosting + SPA rewrite]
  end
  subgraph Render
    B[Express REST API]
    W[Socket.IO server]
    J[Scheduler: reminders]
  end
  subgraph Data
    D[(MySQL)]
    F[(Image storage)]
    M[Email provider]
  end
  A -- HTTPS --> S
  A -- REST JSON + JWT --> B
  A -- WebSocket --> W
  B --- D
  W --- D
  J --- D
  B --> F
  J --> M
  B --> M
```

One Node process serves REST and Socket.IO on the same HTTP server (shared auth and database pool). Split them only if load requires it.

## 2. Tech stack inventory and justification

This table answers the "justification over alternatives" column of the Tech Stack Inventory Sheet. Use it as the source for your thesis chapter.

### 2.1 Your chosen stack

| # | Layer | Technology | Job in QuestBoard | Why this, not an alternative | Cost |
|---|---|---|---|---|---|
| 1 | Frontend | **Angular** | Player and GM apps: dashboards, campaign pages, character sheets, Quest Board, game room | Opinionated structure (routing, forms, DI, HTTP, guards) suits a large feature list with many forms and role-based screens. React/Vue need more third-party choices to reach the same baseline. Reactive forms fit the long character and quest forms. | Free |
| 2 | Frontend | **TypeScript** | Typed frontend logic and shared API types | Catches shape errors in the many DTOs (quests, sheets, events) at compile time. Angular requires it. Reuse types with the backend. | Free |
| 3 | Frontend | **HTML5 / SCSS** | Structure and styling, design tokens, themed Bootstrap | SCSS variables and partials implement the design system and Bootstrap theming directly. Plain CSS lacks Bootstrap's Sass hooks; CSS-in-JS does not fit Angular. | Free |
| 4 | Frontend | **Bootstrap 5** | Grid, modals, dropdowns, offcanvas, toasts, form controls | Fast responsive scaffolding with accessible JS components. Theming happens through Sass variables, so it will not look stock. Tailwind would work but duplicates what the design tokens already cover and has no ready modal/dropdown behaviour. | Free |
| 5 | Backend | **Node.js** | Server runtime | Same language as the frontend, an event-driven model that fits many open WebSocket connections, and a large package ecosystem. | Free |
| 6 | Backend | **Express.js** | REST API: auth, campaigns, characters, quests, sessions | Minimal and well understood; easy to test with Postman; middleware pattern fits auth, validation, and role checks. NestJS is a valid alternative with more structure but a steeper learning curve. | Free |
| 7 | Database | **MySQL** | Users, campaigns, characters, quests, sessions, chat and dice history | The data is strongly relational with many foreign keys, uniqueness rules, and transactions (capacity checks). MySQL 8 gives JSON columns for dice results and FULLTEXT for search. A document database would push integrity rules into application code. | Free (self) / host varies |
| 8 | Realtime | **Socket.IO** | Room chat, dice results, scene changes, presence, notifications | Rooms, namespaces, acknowledgements, and automatic reconnect with fallback transport are built in. Raw `ws` would require building all of that. | Free |
| 9 | Visuals | **Konva.js** | Optional scene board: tokens and character markers | Canvas library with a scene graph, drag and drop, and hit detection, without a full game engine. Phaser/Pixi are heavier than a token board needs. | Free |
| 10 | Testing | **Postman** | API test collections and environments | GUI plus Newman for command-line runs; shareable collections work as API documentation in the thesis. | Free tier |
| 11 | Tooling | **Visual Studio Code** | Editor and debugger | Strong TypeScript and Angular tooling, free, extension ecosystem. | Free |
| 12 | Deployment | **Render** | Hosts the Node API and Socket.IO server | Supports long-lived web services (needed for WebSockets, unlike serverless functions). Deploys from Git. | Free tier / paid |
| 13 | Deployment | **Vercel** | Hosts the built Angular app | Global CDN for static assets, Git-based deploys, preview URLs per branch. | Free tier / paid |

### 2.2 Additions you will need (not in your sheet yet)

The sheet lists 13 items, but several features in the feature list cannot ship without these. Add them to the inventory.

| Layer | Technology | Needed for | Notes |
|---|---|---|---|
| Database host | **External MySQL host** (e.g. a managed MySQL or MySQL-compatible serverless service) | Production database | Render does not provide managed MySQL, so the database must live elsewhere. Check current free-tier limits before choosing. Connection must use TLS. |
| Auth | `jsonwebtoken`, `bcrypt` (or `argon2`) | Login, password hashing | Short-lived access token plus refresh token stored hashed. |
| Validation | **Zod** | Request validation, shared schemas | Validate every body, query, and socket payload. |
| DB access | `mysql2` + **Knex** | Pooled queries, migrations | Parameterised queries only. |
| Files | `multer` + image storage service (e.g. Cloudinary or S3-compatible) | Avatars, portraits, covers, scene images | Render's disk is ephemeral; never store uploads locally. |
| Email | Transactional email service + `nodemailer` | Password recovery, optional reminders | Use a provider's free tier. |
| Scheduling | `node-cron` | Session reminders, quest expiry | Runs in the API process; must be idempotent. |
| Dice | Server dice module (own parser, `crypto.randomInt`) or `@dice-roller/rpg-dice-roller` | Dice formulas | Never use `Math.random`; never parse formulas with `eval`. |
| Reporting | `pdfkit` + `json2csv` | PDF and CSV exports | Server-side, scoped to the GM's campaigns. |
| Charts | `chart.js` (via `ng2-charts`) | GM analytics | Reads colours from CSS variables. |
| Icons | `lucide-angular` | UI icons | Per the design system. |
| Security | `helmet`, `cors`, `express-rate-limit` | Headers, origin lock, abuse control | Rate limits stricter on auth and chat. |
| Quality | ESLint, Prettier, Husky, Jest (API), Karma/Jest (Angular) | Consistency and automated tests | Newman runs the Postman suite in CI. |
| CI | GitHub Actions | Lint, test, build on push | Free for the repo size. |

## 3. Frontend architecture (Angular)

Use standalone components, lazy-loaded feature routes, and signals for local state.

```
src/app/
  core/            # auth service, interceptors, guards, socket service, api client
  shared/          # qb-* UI components, pipes, directives, models (DTO types)
  features/
    auth/          # register, login, recovery
    profile/
    discover/      # browse, filter, campaign detail, GM profile
    campaigns/     # player's joined campaigns
    characters/    # list, builder, sheet
    quests/        # Quest Board (player view)
    schedule/      # calendar, availability, reminders
    notifications/
    community/     # posts, comments, reviews (Could have)
    room/          # game room: stage, chat, dice tray, sheet drawer
    gm/
      dashboard/
      campaigns/   # create/edit, chapters, recruitment
      quests/      # create/edit, objectives, assignment
      story/       # scenes, NPCs, notes, events
      players/     # applications, characters review, roster
      sessions/    # schedule, run, summaries
      reports/
  app.routes.ts
styles/            # tokens, bootstrap theme, components
```

**Conventions**
- **Guards:** `authGuard` (logged in), `campaignRoleGuard` (owner / member / non-member). Guards are for UX only; the API enforces access.
- **HTTP interceptor:** attaches the access token, refreshes once on 401, and maps errors to a standard `ApiError`.
- **State:** a service per feature with signals; the socket service pushes events into those signals. No global store until a need appears.
- **Forms:** typed reactive forms; character and quest builders save drafts automatically.
- **Time:** all dates arrive in UTC; display with the user's `time_zone`.
- **Konva:** isolated in one lazy module (`room/board`); the room works without it.

## 4. Backend architecture (Express)

```
server/src/
  app.ts                 # express app, middleware, route mounting
  server.ts              # http server + socket.io bootstrap
  config/                # env, db pool, cors
  middleware/            # auth, requireRole, validate(zod), rateLimit, errorHandler
  modules/
    auth/ users/ profiles/ campaigns/ applications/ invitations/
    characters/ quests/ story/ rooms/ sessions/ scheduling/
    notifications/ announcements/ community/ reports/ uploads/
      <module>.routes.ts
      <module>.controller.ts   # HTTP only
      <module>.service.ts      # business rules, transactions
      <module>.repo.ts         # SQL
      <module>.schema.ts       # zod schemas
  realtime/
    gateway.ts           # socket auth and room join
    events/              # chat, dice, scene, presence
  jobs/                  # reminders, quest expiry
  lib/                   # dice engine, pdf, csv, mailer, logger
  db/migrations/
```

Layering rule: controllers never run SQL; repos never contain business rules; services own transactions.

### 4.1 Authorization model

| Check | Rule |
|---|---|
| Authenticated | Valid access token |
| `isCampaignOwner(campaignId)` | `campaigns.owner_id = user.id` |
| `isCampaignMember(campaignId)` | active row in `campaign_members` |
| `isSessionParticipant(sessionId)` | member of the session's campaign |
| Admin | `users.platform_role = 'admin'` |

Responses are filtered by role, not just routes: players never receive draft quests, hidden NPC fields, GM notes, GM-only rolls, or whispers addressed to others.

### 4.2 Business rules that need transactions
- Approving an application (capacity check with row lock, create membership, update waitlist positions, create notification).
- Completing a quest (status change, history row, XP rewards applied, notifications).
- Starting and ending a session (status, attendance defaults, reminders cleanup).

## 5. Realtime design (Socket.IO)

- **Auth:** the client sends the access token in the handshake. The server verifies it and loads the user. Invalid tokens are rejected.
- **Rooms:** each session maps to Socket.IO room `session:{id}`. A user may join only if they are a campaign member (or owner) and the room's approval and password rules pass.
- **Authority:** the server is the source of truth. Clients send *intent* (`dice:roll`, `chat:send`); the server validates, persists, then broadcasts the result.
- **GM-only events** (`scene:publish`, `session:start`, `chat:remove`) check ownership on every call.
- **Visibility:** GM-only rolls and whispers are emitted to specific sockets (`user:{id}` rooms), not the session room.
- **Reconnect:** on reconnect the client sends `room:sync` with the last seen chat and roll ids; the server returns missed items and the current scene.
- **Presence:** a join/leave event updates the participants list; a disconnect grace period of 15 seconds avoids flicker.
- **Backpressure:** chat limited to a few messages per second per user; messages capped at 2000 characters; payloads validated with Zod.
- **Scaling note:** a single instance is enough for the thesis. For multiple instances, add the Redis adapter for Socket.IO and sticky sessions.

Event contracts are in [API.md](API.md).

## 6. Security checklist

- Hash passwords with bcrypt cost ≥ 12 or Argon2id.
- Access token 15 minutes; refresh token 7 days, stored hashed, rotated on use, revoked on logout.
- Store the refresh token in an `HttpOnly`, `Secure`, `SameSite` cookie where the deployment allows; if frontend and API are on different sites, document the trade-off and use `SameSite=None; Secure` with strict CORS.
- Parameterised SQL everywhere; no string-built queries.
- Escape or sanitize rich text on output; chat is plain text.
- Upload checks: allowed MIME types, size limit, re-encode images, random file names.
- `helmet`, strict CORS to the Vercel origin, rate limits on `/auth/*`, chat, and dice.
- Password-reset tokens: random 32 bytes, stored hashed, 30-minute expiry, single use, same response whether or not the email exists.
- Secrets only in environment variables; `.env` never committed.
- Log auth failures and moderation actions; never log passwords, tokens, or chat bodies at info level.

## 7. Deployment

| Piece | Where | Notes |
|---|---|---|
| Angular build | Vercel | Add a rewrite so deep links return `index.html`. Set the API URL via build-time environment. |
| API + Socket.IO | Render web service | Health route `/health`. Free-tier services sleep after idle time, so the first request is slow and open sockets drop. Check Render's current free-tier behaviour before the defence. |
| MySQL | External host | Allow connections only from the API; TLS on; automated backups. |
| Images | Image storage service | Store only URLs in the database. |
| Email | Transactional provider | Verify the sender domain or address. |

`vercel.json`:
```json
{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }
```

**Environment variables (API):** `NODE_ENV`, `PORT`, `DATABASE_URL` (or host/user/password/name), `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CORS_ORIGIN`, `SMTP_*` or provider key, `IMAGE_STORAGE_*`.

**Defence-day tip:** wake the API before the demo with a scheduled ping or a manual request, and show a "Server is waking up" state in the UI rather than a blank page.

## 8. Environments and workflow

| Environment | Purpose |
|---|---|
| Local | Docker Compose with MySQL; API on :3000; Angular on :4200 |
| Preview | Vercel preview per pull request pointing to the staging API |
| Production | `main` branch auto-deploys |

Git: trunk-based with short feature branches, Conventional Commits, PR template with a checklist (tests added, migration included, docs updated).

## 9. Testing strategy

| Level | Tool | Scope |
|---|---|---|
| Unit | Jest | Dice parser, capacity rules, quest status transitions, role filters |
| API | Postman + Newman | Every Must-have endpoint: success, validation failure, 401, 403 |
| Realtime | Jest + `socket.io-client` | Join rules, GM-only events, dice visibility, reconnect sync |
| Component | Angular testing library | Forms, dice tray, quest ticket |
| End-to-end | Playwright (optional) | Register → apply → approve → play session |
| Usability | SUS survey, task tests | Evaluation chapter |
| Accessibility | axe + manual keyboard pass | Design system checklist |
