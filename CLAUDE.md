# Helpdesk — Project Memory

## What We're Building

An AI-powered ticket management system for handling support emails. Students submit emails that become tickets. Agents classify, respond to, and resolve tickets. AI handles classification, summaries, and reply suggestions automatically.

---

## Domain Rules

### Ticket Statuses
- **Open** — received, awaiting action
- **Resolved** — agent has responded/handled it
- **Closed** — fully closed

### Ticket Categories (fixed, not user-configurable)
- General Question
- Technical Question
- Refund Request

### Roles
- **Admin** — pre-seeded at deploy time; can create and manage agents
- **Agent** — created by admin; handles tickets

---

## Tech Stack

| Layer      | Technology |
|------------|-----------|
| Frontend   | React + TypeScript + Tailwind CSS + React Router |
| Backend    | Node.js + Express + TypeScript |
| Auth       | JWT |
| Database   | PostgreSQL |
| ORM        | Prisma |
| AI         | Claude API (Anthropic) |
| Email      | SendGrid or Mailgun (inbound via webhook, outbound via API) |
| Deployment | Docker + cloud provider (AWS, Railway, etc.) |

---

## Project Structure

```
helpdesk/
├── CLAUDE.md
├── package.json              # root scripts (dev:backend, dev:frontend)
├── project-scope.md
├── tech-stack.md
├── implementation-plan.md
├── backend/
│   ├── src/
│   │   └── index.ts          # Express entry point, /health route
│   ├── package.json
│   ├── tsconfig.json
│   └── .env.example
└── frontend/
    ├── src/
    │   └── App.tsx            # Calls /health and displays API status
    ├── package.json
    └── tsconfig.json
```

---

## Dev Commands

```bash
# Backend — http://localhost:3000
npm run dev:backend

# Frontend — http://localhost:5173
npm run dev:frontend
```

Backend uses `tsx watch` for hot reload. Frontend uses Vite HMR.

---

## Implementation Phases

| Phase | Focus | Status |
|-------|-------|--------|
| 1 | Project foundation — setup, DB, env | In progress |
| 2 | Authentication — login, JWT, protected routes | Not started |
| 3 | User management — admin creates/manages agents | Not started |
| 4 | Core ticket management — CRUD, status, replies | Not started |
| 5 | Email integration — inbound webhooks, outbound replies | Not started |
| 6 | AI features — classification, summaries, suggested replies | Not started |
| 7 | Dashboard — stats and overview | Not started |
| 8 | Polish & hardening — validation, errors, access control | Not started |

See `implementation-plan.md` for full task breakdown per phase.

---

## Open Questions (not yet decided)

- AI response workflow: auto-send vs. agent review before sending?
- Routing: tickets assigned automatically by category, or agents pick from a pool?
- Difference between Resolved and Closed: who triggers each, and can a student reopen?
- Are categories fixed forever or should admin be able to add new ones?
- Email provider final choice: SendGrid or Mailgun?
- Final cloud deployment target
 