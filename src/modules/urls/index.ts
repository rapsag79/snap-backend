import { Router } from 'express'
import db from '../../shared/db.js'
import { requireAuth } from '../../shared/auth.middleware.js'
import { AppError } from '../../shared/errors.js'

const router = Router()
const PAGE_SIZE = 10

type UrlRow = {
  id: number
  code: string
  original_url: string
  user_id: number
  created_at: string
}

function generateCode(): string {
  return Math.random().toString(36).slice(2, 8).padEnd(6, '0')
}

function normalizeUrl(url: string): string {
  return /^https?:\/\//i.test(url) ? url : `https://${url}`
}

function parsePage(raw: unknown): number {
  if (raw === undefined) return 1
  const n = parseInt(String(raw), 10)
  if (isNaN(n) || n < 1) throw new AppError('El parámetro page debe ser un entero mayor a 0', 400)
  return n
}

// POST /urls — autenticado: crea URL corta asociada al usuario
router.post('/urls', requireAuth, (req, res) => {
  const { url } = req.body as { url?: string }

  if (!url) {
    throw new AppError('El campo url es obligatorio', 400)
  }

  const userId = Number(req.user!.sub)
  const finalUrl = normalizeUrl(url)
  const insert = db.prepare<[string, string, number], UrlRow>(
    'INSERT INTO urls (code, original_url, user_id) VALUES (?, ?, ?) RETURNING id, code, original_url, user_id, created_at',
  )

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const row = insert.get(generateCode(), finalUrl, userId)!
      res.status(201).json(row)
      return
    } catch {
      // colisión de código — reintenta con uno nuevo
    }
  }

  throw new AppError('No se pudo generar un código único', 500)
})

// GET /urls — público: lista todas las URLs paginadas
router.get('/urls', (req, res) => {
  const page = parsePage(req.query['page'])

  const { total } = db
    .prepare<[], { total: number }>('SELECT COUNT(*) AS total FROM urls')
    .get()!

  const total_pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const offset = (page - 1) * PAGE_SIZE

  const data = db
    .prepare<[number, number], UrlRow>(
      'SELECT id, code, original_url, user_id, created_at FROM urls ORDER BY id DESC LIMIT ? OFFSET ?',
    )
    .all(PAGE_SIZE, offset)

  res.json({ data, pagination: { page, total_pages, total } })
})

// DELETE /urls/:code — autenticado: elimina solo si eres el propietario
router.delete('/urls/:code', requireAuth, (req, res) => {
  const code = String(req.params['code'])
  const row = db
    .prepare<[string], Pick<UrlRow, 'user_id'>>('SELECT user_id FROM urls WHERE code = ?')
    .get(code)

  if (!row) {
    throw new AppError(`Código '${code}' no encontrado`, 404)
  }

  if (row.user_id !== Number(req.user!.sub)) {
    throw new AppError('No tienes permiso para eliminar esta URL', 403)
  }

  db.prepare('DELETE FROM urls WHERE code = ?').run(code)
  res.status(204).send()
})

// GET /:code — público: redirige a la URL original y registra el click
router.get('/:code', (req, res) => {
  const code = String(req.params['code'])
  const row = db
    .prepare<[string], Pick<UrlRow, 'id' | 'original_url'>>('SELECT id, original_url FROM urls WHERE code = ?')
    .get(code)

  if (!row) {
    res.status(404).json({ error: `Código '${code}' no encontrado` })
    return
  }

  db.prepare('INSERT INTO clicks (url_id) VALUES (?)').run(row.id)
  res.redirect(row.original_url)
})

export default router
