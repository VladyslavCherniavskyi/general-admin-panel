# general-admin-panel

Адмінка на TanStack Start (SSR) + Tailwind 4 + shadcn/ui — той самий стек, що й melody-maker-studio.
Працює як Node-сервер (`start.mjs`), а не як статика.

## Локально

```bash
cp .env.example .env
npm install
npm run dev
```

## Docker Compose

```bash
docker compose up -d --build
```

Збірка відбувається всередині Docker (multi-stage `Dockerfile`), локально `npm run build` робити не треба.
Змінні `PORT` і `BACKEND_API_URL` береться з `.env` поруч із `docker-compose.yml`.

- `GET /health` — healthcheck
- `/api/*` — проксі на `BACKEND_API_URL`
