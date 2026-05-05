# Railway Deployment

This repository deploys as one Railway web service from the repository root. The build creates the Vite frontend, builds the Express API, and the API serves `frontend/dist` in production.

## Railway Service

1. Create a Railway project from this repository.
2. Add a PostgreSQL service.
3. Keep the app service root directory as `/` so the root `railway.toml` is used.
4. Generate a public domain for the app service.

## Required Variables

Set these on the app service:

```txt
DATABASE_URL=<reference the Railway Postgres DATABASE_URL>
BETTER_AUTH_SECRET=<strong random secret>
NODE_ENV=production
```

Railway provides `RAILWAY_PUBLIC_DOMAIN` automatically after a public domain exists, and the app uses it as the Better Auth base URL. If you use a custom domain, also set:

```txt
BETTER_AUTH_URL=https://your-custom-domain.com
TRUSTED_ORIGINS=https://your-custom-domain.com
```

Optional production variables:

```txt
SENDGRID_API_KEY=
SENDGRID_FROM_EMAIL=
WEBHOOK_SECRET=
OLLAMA_URL=
OLLAMA_MODEL=
```

Do not point `OLLAMA_URL` at `localhost` on Railway; use a reachable hosted endpoint or leave it unset.

## Deploy Flow

`railway.toml` runs:

```txt
npm run railway:build
npm run railway:migrate
npm run railway:start
```

Migrations run as a Railway pre-deploy command, so container restarts do not re-run Prisma migrations.
