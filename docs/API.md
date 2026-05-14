# SNAP — Documentación de la API

URL base en desarrollo: `http://localhost:3000`

---

## Autenticación

La API usa **JWT Bearer Token**.  
Los endpoints marcados con 🔒 requieren el header:

```
Authorization: Bearer <token>
```

El token se obtiene al hacer login o registro y dura **24 horas**.  
Cuando expira, el servidor responde con `401` y el frontend redirige al login automáticamente.

---

## Formato de errores

Todos los errores siguen el mismo formato:

```json
{ "error": "Descripción del error" }
```

| Código | Significado |
|--------|-------------|
| 400 | Datos de entrada inválidos o faltantes |
| 401 | Token ausente, inválido o expirado |
| 403 | Sin permiso para esa operación |
| 404 | Recurso no encontrado |
| 409 | Conflicto (ej. email ya registrado) |
| 429 | Demasiadas peticiones (solo producción) |
| 500 | Error interno del servidor |

---

## Endpoints

### GET /health

Verifica que el servidor está activo. No requiere autenticación.

**Respuesta 200**
```json
{ "status": "ok" }
```

---

### POST /auth/register

Crea una nueva cuenta de usuario.

**Body**
```json
{
  "name": "Juan Pérez",
  "email": "juan@example.com",
  "password": "minimo8chars"
}
```

| Campo | Tipo | Validación |
|-------|------|------------|
| `name` | string | requerido, no vacío |
| `email` | string | requerido, formato válido |
| `password` | string | requerido, mínimo 8 caracteres |

**Respuesta 201**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": 1,
    "email": "juan@example.com",
    "name": "Juan Pérez",
    "created_at": "2024-01-15T10:30:00Z"
  }
}
```

**Errores posibles**
- `400` — Campos faltantes o formato inválido
- `409` — El email ya está registrado

---

### POST /auth/login

Inicia sesión con credenciales existentes.

**Body**
```json
{
  "email": "juan@example.com",
  "password": "minimo8chars"
}
```

**Respuesta 200**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": 1,
    "email": "juan@example.com",
    "name": "Juan Pérez",
    "created_at": "2024-01-15T10:30:00Z"
  }
}
```

**Errores posibles**
- `400` — Email o password faltantes
- `401` — Credenciales incorrectas
- `429` — Demasiados intentos (10 intentos / 15 min, solo producción)

> **Nota de seguridad:** El mensaje de error es idéntico tanto si el usuario no existe como si la contraseña es incorrecta, para evitar enumeración de usuarios.

---

### GET /urls

Lista **todas** las URLs creadas por todos los usuarios. No requiere autenticación.

**Respuesta 200**
```json
[
  {
    "id": 1,
    "code": "abc123",
    "original_url": "https://google.com",
    "user_id": 1,
    "created_at": "2024-01-10T08:00:00Z"
  }
]
```

Devuelve un array vacío `[]` si no hay URLs.

---

### POST /urls 🔒

Crea un nuevo enlace corto. El código se genera automáticamente (6 caracteres, base36).

> **Nota:** No se soportan alias personalizados. El código siempre es autogenerado.

**Body**
```json
{ "url": "https://ejemplo.com/ruta/muy/larga" }
```

Si la URL no incluye protocolo (`http://` o `https://`), el servidor agrega `https://` automáticamente.

**Respuesta 201**
```json
{
  "id": 5,
  "code": "a7b2c9",
  "original_url": "https://ejemplo.com/ruta/muy/larga",
  "user_id": 1,
  "created_at": "2024-01-15T11:45:30Z"
}
```

**Errores posibles**
- `400` — El campo `url` es obligatorio
- `401` — Token inválido o expirado

---

### DELETE /urls/:code 🔒

Elimina un enlace corto. Solo el propietario puede eliminarlo.  
Al eliminarse, también se borran todos sus clicks (CASCADE).

**Parámetros URL**

| Parámetro | Descripción |
|-----------|-------------|
| `code` | Código del enlace (ej. `a7b2c9`) |

**Respuesta 204** — Sin cuerpo.

**Errores posibles**
- `401` — Token inválido o expirado
- `403` — No eres el propietario de esta URL
- `404` — Código no encontrado

---

### GET /:code

Redirige al usuario a la URL original y registra un click.

**Parámetros URL**

| Parámetro | Descripción |
|-----------|-------------|
| `code` | Código del enlace (ej. `a7b2c9`) |

**Respuesta 302** — Redirección a la URL original.

```
Location: https://ejemplo.com/ruta/muy/larga
```

**Errores posibles**
- `404` — `{ "error": "Código 'xyz' no encontrado" }`

---

### GET /dashboard 🔒

Retorna las analíticas del usuario autenticado: sus URLs con clicks, resumen general, y datos históricos.

**Respuesta 200**
```json
{
  "summary": {
    "total_urls": 5,
    "total_clicks": 142
  },
  "urls": [
    {
      "code": "a7b2c9",
      "original_url": "https://ejemplo.com",
      "created_at": "2024-01-15T11:45:30Z",
      "clicks": 45
    }
  ],
  "clicks_last_30_days": [
    { "day": "2024-01-15", "clicks": 12 },
    { "day": "2024-01-14", "clicks": 8 },
    { "day": "2024-01-13", "clicks": 0 }
  ],
  "urls_by_month": [
    { "month": "2024-01", "count": 5 }
  ]
}
```

| Campo | Descripción |
|-------|-------------|
| `summary.total_urls` | Total de URLs creadas por el usuario |
| `summary.total_clicks` | Total de clicks acumulados en todas sus URLs |
| `urls` | Lista de URLs del usuario con clicks totales, ordenada por fecha DESC |
| `clicks_last_30_days` | Clicks por día de los últimos 30 días (días sin clicks aparecen con `0`) |
| `urls_by_month` | Cantidad de URLs creadas por mes (formato `YYYY-MM`) |

**Errores posibles**
- `401` — Token inválido o expirado

---

## Estructura de la base de datos

```sql
-- Usuarios
users (id, email UNIQUE, password_hash, name, created_at)

-- URLs acortadas
urls (id, code UNIQUE, original_url, user_id → users.id, created_at)

-- Registro de clicks
clicks (id, url_id → urls.id ON DELETE CASCADE, clicked_at)
```

**Notas:**
- Timestamps en formato ISO 8601 UTC: `YYYY-MM-DDTHH:MM:SSZ`
- SQLite con WAL mode y foreign keys activados
- Contraseñas hasheadas con bcrypt (12 salt rounds)
- JWT firmado con HS256, expira en 24 horas

---

## Limitaciones conocidas

| Limitación | Detalle |
|------------|---------|
| Sin alias personalizados | Los códigos son autogenerados con base36 de 6 caracteres |
| Sin expiración de URLs | Las URLs no tienen fecha de expiración en el esquema |
| Sin paginación | `GET /urls` devuelve todos los registros sin límite |
| Rate limiting solo en producción | El límite de `/auth` (10 req/15 min) no aplica en desarrollo |
