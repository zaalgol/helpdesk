FROM node:22-bookworm-slim AS base

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*

FROM base AS frontend-deps

WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci

FROM base AS backend-deps

WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci

FROM base AS build

WORKDIR /app

COPY --from=frontend-deps /app/frontend/node_modules ./frontend/node_modules
COPY --from=backend-deps /app/backend/node_modules ./backend/node_modules

COPY frontend ./frontend
COPY backend ./backend

RUN npm run build --prefix frontend
RUN npm run prisma:generate --prefix backend
RUN npm run build --prefix backend

FROM base AS production

ENV NODE_ENV=production
WORKDIR /app

COPY backend/package*.json ./backend/
RUN npm ci --include=dev --prefix backend && npm cache clean --force

COPY --from=build /app/backend/dist ./backend/dist
COPY --from=build /app/backend/prisma ./backend/prisma
COPY --from=build /app/backend/prisma.config.ts ./backend/prisma.config.ts
COPY --from=build /app/backend/knowledge-base.md ./backend/knowledge-base.md
COPY --from=build /app/backend/src/generated ./backend/src/generated
COPY --from=build /app/frontend/dist ./frontend/dist

WORKDIR /app/backend

EXPOSE 3000

CMD ["npm", "run", "start:prod"]
