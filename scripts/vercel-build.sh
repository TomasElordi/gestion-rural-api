#!/usr/bin/env bash
# Build de Vercel: compila y, solo en Production, aplica las migraciones pendientes.
# Si la migración falla, el deploy falla y sigue online la versión anterior.
set -euo pipefail

npm run build

if [ "${VERCEL_ENV:-}" != "production" ]; then
  echo "VERCEL_ENV=${VERCEL_ENV:-local}: no se aplican migraciones."
  exit 0
fi

if [ -z "${DIRECT_URL:-}" ]; then
  echo "Falta DIRECT_URL en Vercel (Session pooler de Supabase, puerto 5432)." >&2
  echo "prisma migrate deploy no funciona por el pooler 6543 de DATABASE_URL." >&2
  exit 1
fi

echo "Aplicando migraciones (prisma migrate deploy)..."
npx prisma migrate deploy
