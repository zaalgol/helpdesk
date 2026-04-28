# Implementation Plan

## Phase 1 — Project Foundation

Set up the monorepo structure, tooling, and database schema. Nothing user-facing yet — just a solid base to build on.

### Backend
- [ ] Initialize Node.js + Express + TypeScript project
- [ ] Connect to PostgreSQL
- [ ] Run initial migration 

### Frontend
- [ ] Initialize React + TypeScript project
- [ ] Set up React Router with placeholder routes
- [ ] Create base layout component (sidebar + main content area)

### Dev Environment
- [ ] Set up `.env` files for backend and frontend
- [ ] Configure Docker Compose (app + PostgreSQL)

---

## Phase 2 — Authentication

Agents and admins must log in before accessing anything.

### Backend
- [ ] `POST /auth/login` — validate credentials, return JWT
- [ ] Auth middleware — protect all subsequent routes
- [ ] `GET /auth/me` — return current user from token

### Frontend
- [ ] Login page (email + password form)
- [ ] Store JWT in memory / httpOnly cookie
- [ ] Protected route wrapper — redirect to login if unauthenticated
- [ ] Logout

---

## Phase 3 — User Management (Admin)

Admin can create and manage agents.

### Backend
- [ ] `GET /users` — list all agents (admin only)
- [ ] `POST /users` — create a new agent (admin only)
- [ ] `DELETE /users/:id` — deactivate an agent (admin only)

### Frontend
- [ ] Agents list page (admin only)
- [ ] Create agent form (name, email, password)
- [ ] Delete / deactivate agent action

---

## Phase 4 — Core Ticket Management

The heart of the system — creating, viewing, and managing tickets.

### Backend
- [ ] `GET /tickets` — list tickets with filtering (status, category) and sorting (date, status)
- [ ] `GET /tickets/:id` — ticket detail with messages
- [ ] `POST /tickets` — create a ticket manually
- [ ] `PATCH /tickets/:id` — update status (open → resolved → closed)
- [ ] `PATCH /tickets/:id/assign` — assign ticket to an agent
- [ ] `POST /tickets/:id/messages` — add a reply message to a ticket

### Frontend
- [ ] Ticket list page with filter bar (status, category) and sort controls
- [ ] Ticket detail page — shows subject, sender, messages thread
- [ ] Status badge and status change control
- [ ] Reply composer (manual text input + send)
- [ ] Assign to agent dropdown

---

## Phase 5 — Email Integration

Connect the system to the real world — inbound emails become tickets, outbound replies go to the student.

### Backend
- [ ] Configure SendGrid/Mailgun inbound webhook
- [ ] `POST /webhooks/inbound-email` — parse incoming email, create ticket + first message
- [ ] Handle email threading — match reply to existing ticket by subject/thread ID
- [ ] Send outbound reply via SendGrid/Mailgun when agent submits a message

### Frontend
- [ ] Display sender email on ticket detail
- [ ] Indicate when a reply has been sent via email (sent indicator on message)

---

## Phase 6 — AI Features

Layer Claude API on top of the existing ticket workflow.

### Backend
- [ ] `POST /tickets/:id/classify` — call Claude to classify ticket into a category
- [ ] Auto-classify ticket on creation (trigger from inbound email webhook)
- [ ] `GET /tickets/:id/summary` — generate a short AI summary of the ticket thread
- [ ] `GET /tickets/:id/suggested-reply` — generate a suggested reply using the knowledge base
- [ ] Create a `knowledge_base` table or flat file store for reference content
- [ ] Seed knowledge base with initial content

### Frontend
- [ ] Show AI-assigned category badge (with ability to override)
- [ ] "Summarize" button on ticket detail — displays AI summary
- [ ] "Suggest Reply" button — pre-fills the reply composer with AI-generated text (agent can edit before sending)

---

## Phase 7 — Dashboard

Give admins and agents a bird's-eye view of activity.

### Backend
- [ ] `GET /dashboard/stats` — return counts: total tickets, open, resolved, closed, by category

### Frontend
- [ ] Dashboard page with stat cards (total, open, resolved, closed)
- [ ] Breakdown by category
- [ ] Recent tickets list (last 10)

---

## Phase 8 — Polish & Hardening

Tighten everything up before shipping.

- [ ] Form validation on all inputs (frontend + backend)
- [ ] Error states and empty states on all pages
- [ ] Loading skeletons / spinners
- [ ] Toast notifications for actions (ticket resolved, reply sent, etc.)
- [ ] Role-based access enforcement audit (agents cannot access admin routes)
- [ ] Environment-based config for production
- [ ] Docker production build
