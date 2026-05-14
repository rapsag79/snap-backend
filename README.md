# SNAP — Backend

API REST para el acortador de URLs SNAP. Gestiona autenticación, creación y redirección de URLs, y analíticas de clicks.

## Stack

- **Runtime:** Node.js 20+ con TypeScript
- **Framework:** Express 4
- **Base de datos:** SQLite (better-sqlite3) con WAL mode
- **Autenticación:** JWT (HS256, 24 h de vigencia)
- **Seguridad:** helmet, CORS, express-rate-limit
- **Testing:** Vitest + supertest

## Requisitos

- Node.js 20 o superior
- npm 10 o superior

## Instalación

```bash
git clone https://github.com/tu-usuario/snap-backend.git
cd snap-backend
npm install
cp .env.example .env   # configura las variables
npm run dev
```

El servidor arranca en `http://localhost:3000`.

## Variables de entorno

Copia `.env.example` a `.env` y ajusta los valores:

| Variable | Requerida en prod | Default | Descripción |
|----------|:-----------------:|---------|-------------|
| `PORT` | No | `3000` | Puerto del servidor |
| `JWT_SECRET` | **Sí** | — | Clave para firmar JWT (mín. 32 caracteres) |
| `FRONTEND_URL` | **Sí** | `http://localhost:5173` | URL del frontend (CORS) |
| `DB_FILE` | No | `snap.db` | Ruta del archivo SQLite |

## Scripts

```bash
npm run dev      # Desarrollo con hot-reload
npm run build    # Compilar a dist/
npm start        # Ejecutar compilado (producción)
npm test         # Correr 74 tests
```

## Endpoints

| Método | Ruta | Auth | Descripción |
|--------|------|:----:|-------------|
| GET | `/health` | — | Estado del servidor |
| POST | `/auth/register` | — | Crear cuenta |
| POST | `/auth/login` | — | Iniciar sesión |
| GET | `/urls` | — | Listar URLs (paginado, 10 por página) |
| POST | `/urls` | 🔒 | Crear URL corta |
| DELETE | `/urls/:code` | 🔒 | Eliminar URL propia |
| GET | `/:code` | — | Redirigir y registrar click |
| GET | `/dashboard` | 🔒 | Métricas del usuario autenticado |

La documentación completa con ejemplos de request/response está en [docs/API.md](docs/API.md).

## Base de datos

SQLite con tres tablas:

```sql
users  (id, email UNIQUE, password_hash, name, created_at)
urls   (id, code UNIQUE, original_url, user_id → users.id, created_at)
clicks (id, url_id → urls.id ON DELETE CASCADE, clicked_at)
```

La base de datos se crea automáticamente al arrancar el servidor si no existe.

## Tests

```bash
npm test
```

74 tests distribuidos en 8 archivos que cubren autenticación, endpoints de URLs, dashboard, middleware y configuración.
