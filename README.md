# Gestión Rural API

API REST para la gestión de campos y pastoreo: organizaciones, campos, potreros, aguadas, rodeos, eventos de pastoreo e insights (descanso, ocupación, carga animal, alertas), lluvias por pluviómetro, clima por campo (pronóstico de [Open-Meteo](https://open-meteo.com), gratis y sin API key) y balance forrajero (mediciones de pasto por potrero, días de pastoreo que quedan y cuándo mover).

Stack: **NestJS 11**, **Prisma 7** (adapter `pg`), **PostgreSQL + PostGIS**, autenticación **JWT** (access + refresh).

## Requisitos

- Node.js 22 (`nvm use 22`)
- Docker (para el Postgres/PostGIS local), o una base en Supabase

## Setup local

```bash
# 1. Dependencias
npm install

# 2. Variables de entorno
cp .env.example .env

# 3. Base de datos local (PostGIS 16 en localhost:5432)
docker compose up -d

# 4. Migraciones y datos de prueba
npx prisma migrate deploy
npm run prisma:seed

# 5. Levantar la API en modo watch
npm run start:dev
```

La API queda en `http://localhost:3000` y la documentación Swagger en `http://localhost:3000/docs`.

El seed crea un usuario de prueba con organización (rol `owner`) y un campo:

- Email: `test@gestionrural.com`
- Password: `password123`

Para probar endpoints protegidos: `POST /auth/login`, copiá el `accessToken` y usalo en **Authorize** de Swagger (o como `Authorization: Bearer <token>`).

## Variables de entorno

Ver [`.env.example`](.env.example).

| Variable | Descripción |
| --- | --- |
| `DATABASE_URL` | Connection string de Postgres |
| `DATABASE_SSL` | `true` fuerza SSL. Sin ella, SSL se activa solo si el host es `supabase.com` |
| `PORT` | Puerto HTTP (default `3000`) |
| `ALLOWED_ORIGINS` | Orígenes CORS separados por coma |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | Secretos de firma de los tokens |
| `JWT_ACCESS_TTL` / `JWT_REFRESH_TTL` | Duración de los tokens (ej. `15m`, `30d`) |
| `PASSWORD_RESET_TTL` | Duración del token de reseteo de contraseña (ej. `1h`) |

### Usar Supabase en lugar de Docker

Poné el connection string de Supabase en `DATABASE_URL`. El SSL se activa solo al detectar `supabase.com` en el host.

## Scripts

```bash
npm run start:dev     # desarrollo con watch
npm run build         # prisma generate + build a dist/
npm run start:prod    # corre dist/src/main
npm run lint          # ESLint con --fix
npm run format        # Prettier
npm run test          # tests unitarios (src/**/*.spec.ts)
npm run test:e2e      # e2e (no necesita base de datos: Prisma va mockeado)
npm run test:cov      # cobertura
npm run prisma:seed   # datos de prueba
```

## Base de datos

El schema está en [`prisma/schema.prisma`](prisma/schema.prisma) y la configuración de Prisma en [`prisma.config.ts`](prisma.config.ts). Las columnas geoespaciales (centro del campo, polígonos de potreros, ubicación de aguadas) son `geometry(..., 4326)` de PostGIS y figuran como `Unsupported("geometry")` en Prisma, así que se leen y escriben con SQL crudo.

```bash
npx prisma generate                       # regenerar el cliente tras cambiar el schema
npx prisma migrate dev --name <nombre>    # crear una migración
npx prisma migrate deploy                 # aplicar migraciones
npx prisma studio                         # GUI de la base
npx prisma migrate reset                  # borra todo y re-aplica (cuidado)
```

Para resetear la base local por completo: `docker compose down -v && docker compose up -d`.

## Arquitectura

Clean Architecture por módulo en `src/modules/<módulo>/`:

```
domain/          entidades e interfaces de repositorio
application/     casos de uso (uno por archivo)
infrastructure/  repositorios Prisma, estrategias de Passport
presentation/    controllers y DTOs
```

- Multi-tenant por organización: cada usuario pertenece a organizaciones vía `Membership` (`owner`, `admin`, `advisor`, `operator`, `viewer`) y todo lo de un campo cuelga de su organización.
- `JwtAuthGuard` es global; usá `@Public()` para abrir un endpoint y `@CurrentUser()` para leer el usuario autenticado.

Más detalle de convenciones en [`CLAUDE.md`](CLAUDE.md).

## Deploy

El proyecto se despliega en Vercel (`vercel.json`) con `npm run build`. En producción configurá las mismas variables de entorno, con `DATABASE_URL` apuntando a Supabase.

Las migraciones se aplican solas en cada deploy de Production (`npm run build:vercel` corre `prisma migrate deploy` después del build). Para eso Vercel necesita `DIRECT_URL` con el Session pooler de Supabase (puerto 5432); si falta, o si una migración falla, el deploy falla y queda la versión anterior. Los previews no tocan la base.
