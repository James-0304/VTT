# QuestBoard

**A Theatre of the Mind Virtual Tabletop with Integrated QuestBoard for Tabletop Role-Playing Games**

Players find campaigns, apply, build characters, schedule sessions, and play live. Game Masters publish campaigns, post quests to a shared Quest Board, and run text-first sessions with chat, dice, and scene narration.

## Documentation

| Document | What it covers |
|---|---|
| [PRD.md](PRD.md) | Goals, roles, glossary, MoSCoW scope, user stories with acceptance criteria, requirements, risks |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Stack with justification per tool, extra libraries needed, folder structure, auth, realtime design, security, deployment, testing |
| [DATABASE.md](DATABASE.md) | MySQL 8 schema (DDL), ER diagram, design decisions, indexes, seed data |
| [API.md](API.md) | REST endpoints by module, error format, Socket.IO events, dice grammar, Postman layout |
| [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) | Vice City palette, typography, tokens, Bootstrap theming, components, layouts, motion, accessibility |
| [ROADMAP.md](ROADMAP.md) | Phased plan, definition of done, traceability, test and evaluation plan |

## Stack

Angular · TypeScript · SCSS · Bootstrap 5 · Node.js · Express · MySQL · Socket.IO · Konva.js · Postman · VS Code · Render · Vercel

## Quick start (target layout)

```bash
# database
docker compose up -d mysql

# API
cd server && cp .env.example .env && npm install
npm run migrate && npm run seed && npm run dev      # http://localhost:3000

# web
cd web && npm install && npm start                   # http://localhost:4200
```

## Assumptions made in these documents

1. `#BC6FF` in your brief was read as `#BC6FFF`.
2. "Quest" means a task inside a campaign; the functional-requirements text that says "posted quest" is treated as a **campaign**.
3. Two status colours (success green, danger red) were added because the palette has neither.
4. Render has no managed MySQL, so an external MySQL host is assumed.
5. Your inventory sheet lists 13 items but numbers item 11 as "1 1"; renumber it when you copy the justifications from ARCHITECTURE.md section 2.
