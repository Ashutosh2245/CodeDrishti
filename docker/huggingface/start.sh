#!/bin/sh
set -e

if [ -n "$DATABASE_URL" ]; then
  echo "[CodeDrishti HF] Applying Prisma migrations..."
  npx prisma migrate deploy --schema=database/prisma/schema.prisma || true
else
  echo "[CodeDrishti HF] WARNING: DATABASE_URL is not set. Auth/history routes require an external PostgreSQL URL in Space Secrets."
fi

echo "[CodeDrishti HF] Starting backend API on port 4000..."
node /app/backend/dist/server.js &

echo "[CodeDrishti HF] Starting Nginx on port 7860..."
exec nginx -g "daemon off;"
