# Helpdesk — Project Memory

## Agent Rules

- **E2e tests**: Any request to write, edit, or add Playwright e2e tests MUST be handled by the `e2e-test-writer` agent. Spawn it via the Agent tool — do not write e2e tests directly.
- **Unit tests**: Any request to write, edit, or add unit tests MUST be handled by the `unit-test-writer` agent. Spawn it via the Agent tool — do not write unit tests directly.
- **Security review**: Any request for a full codebase security review MUST be handled by the `security-reviewer` agent. Spawn it via the Agent tool — do not perform codebase-wide security reviews inline.

---

## What We're Building

An AI-powered ticket management system for handling support emails. Students submit emails that become tickets. Agents classify, respond to, and resolve tickets. AI handles classification, summaries, and reply suggestions automatically.

---

## Domain Rules

### Ticket Statuses
- **open** — received, awaiting action
- **resolved** — agent has responded/handled it
- **closed** — fully closed

### Ticket Categories (fixed, not user-configurable)
- General Question
- Technical Question
- Refund Request

### Roles (`src/enums/role.enum.ts`)
- **admin** — pre-seeded at deploy time; can create and manage agents
- **agent** — created by admin; handles tickets

---

## Tech Stack

| Layer      | Technology |
|------------|-----------|
| Frontend   | React + TypeScript + Tailwind CSS + React Router |
| Backend    | Node.js + Express + TypeScript |
| Auth       | Better Auth (email/password, database sessions) |
| Database   | PostgreSQL |
| ORM        | Prisma 7 + `@prisma/adapter-pg` (driver adapter required) |
| Validation | Zod — backend request bodies via `validate` middleware; frontend forms via `zodResolver` + React Hook Form |
| AI         | Claude API (Anthropic) |
| Email      | SendGrid or Mailgun (inbound via webhook, outbound via API) |
| Deployment | Docker + cloud provider (AWS, Railway, etc.) |

---

## Project Structure

```
helpdesk/
├── CLAUDE.md
├── .mcp.json                         # context7 MCP (reads CONTEXT7_API_KEY from env)
├── .claude/
│   ├── settings.json                 # shared team permissions + hooks
│   └── settings.local.json           # personal overrides (gitignored)
├── package.json                      # root scripts (dev:backend, dev:frontend)
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma             # all DB models
│   │   └── migrations/               # migration history
│   ├── src/
│   │   ├── enums/
│   │   │   └── role.enum.ts          # Role enum: admin | agent
│   │   ├── generated/prisma/         # auto-generated Prisma client (gitignored)
│   │   ├── lib/
│   │   │   ├── auth.ts               # Better Auth instance
│   │   │   └── prisma.ts             # PrismaClient singleton (uses PrismaPg adapter)
│   │   ├── middleware/
│   │   │   └── auth.middleware.ts    # requireAuth, requireAdmin
│   │   ├── types/
│   │   │   └── express.d.ts          # extends req.user, req.session
│   │   ├── seed.ts                   # seeds admin user via Better Auth API
│   │   └── index.ts                  # Express entry point
│   ├── .env                          # local secrets (gitignored)
│   ├── .env.example                  # template for teammates
│   └── prisma.config.ts              # Prisma config (reads DATABASE_URL)
└── frontend/
    ├── src/
    │   └── App.tsx                   # calls /health, displays API status
    └── vite.config.ts
```

---

## Dev Commands

```bash
# Backend — http://localhost:3000
npm run dev:backend

# Frontend — http://localhost:5173
npm run dev:frontend

# Seed admin user (admin@helpdesk.com / Admin1234!)
cd backend && npm run seed

# Prisma
cd backend && npx prisma migrate dev --name <name>
cd backend && npx prisma generate
cd backend && npx prisma studio
```

---

## Key Patterns

### Prisma Client
Prisma 7 uses the `prisma-client` generator which requires a driver adapter:
```ts
import { PrismaPg } from '@prisma/adapter-pg'
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! })
new PrismaClient({ adapter })
```
Import path: `../generated/prisma/client` (not `../generated/prisma`).
Always import `dotenv/config` at the top of `prisma.ts` so env vars load before the adapter.

### Better Auth
- Mounted at `app.all('/api/auth/{*any}', toNodeHandler(auth))` — **must be before `express.json()`**
- Auth routes: `POST /api/auth/sign-in/email`, `POST /api/auth/sign-up/email`, `GET /api/auth/get-session`
- Sessions are cookie-based (not Bearer tokens)
- `role` exposed via `user.additionalFields` in auth config

### Auth Middleware
```ts
import { requireAuth, requireAdmin } from './middleware/auth.middleware'
app.get('/route', requireAuth, handler)    // any logged-in user
app.get('/admin', requireAdmin, handler)   // admin only
```

### Request Validation (Backend)
Use the `validate` middleware with a Zod schema. It parses `req.body`, returns `400` with the first error message on failure, and replaces `req.body` with the parsed (typed) data on success.

```ts
import { z } from 'zod';
import { validate } from '../middleware/validate.middleware';

const schema = z.object({
  name: z.string().min(3, 'Name must be at least 3 characters'),
  email: z.string().email('Invalid email address'),
});

router.post('/', requireAdmin, validate(schema), async (req, res) => {
  const { name, email } = req.body; // typed and validated
});
```

### Form Validation (Frontend)
Use Zod schemas with React Hook Form via `zodResolver`. Show inline errors with `.field-error` under each input, and apply the `.invalid` CSS class to inputs with errors.

```ts
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'

const schema = z.object({ email: z.string().email('Invalid email') })
type FormData = z.infer<typeof schema>

const { register, handleSubmit, formState: { errors } } =
  useForm<FormData>({ resolver: zodResolver(schema), mode: 'onChange' })
```

---

## Database Models

| Model        | Purpose |
|---|---|
| `User`        | Admin and agent accounts (owned by Better Auth) |
| `Session`     | Database sessions (managed by Better Auth) |
| `Account`     | OAuth accounts (managed by Better Auth) |
| `Verification`| Email verification tokens |
| `Ticket`      | Support tickets |
| `Message`     | Replies on a ticket |

---

## Implementation Phases

| Phase | Focus | Status |
|-------|-------|--------|
| 1 | Project foundation — setup, DB, env | Done |
| 2 | Authentication — Better Auth, JWT, protected routes | Done |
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
- Difference between resolved and closed: who triggers each, and can a student reopen?
- Email provider final choice: SendGrid or Mailgun?
- Final cloud deployment target
