import { Router } from 'express'
import db from '../../shared/db.js'
import { requireAuth } from '../../shared/auth.middleware.js'
import { AppError } from '../../shared/errors.js'

const router = Router()
const PAGE_SIZE = 10

type UrlStats = {
  code: string
  original_url: string
  created_at: string
  clicks: number
}

type DayClicks = {
  day: string
  clicks: number
}

type MonthCount = {
  month: string
  count: number
}

function fillDayGaps(raw: DayClicks[]): DayClicks[] {
  const map = new Map(raw.map(r => [r.day, r.clicks]))
  const result: DayClicks[] = []
  const now = new Date()
  const todayUTC = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())

  for (let i = 29; i >= 0; i--) {
    const d = new Date(todayUTC - i * 24 * 60 * 60 * 1000)
    const day = d.toISOString().slice(0, 10)
    result.push({ day, clicks: map.get(day) ?? 0 })
  }

  return result
}

function parsePage(raw: unknown): number {
  if (raw === undefined) return 1
  const n = parseInt(String(raw), 10)
  if (isNaN(n) || n < 1) throw new AppError('El parámetro page debe ser un entero mayor a 0', 400)
  return n
}

// GET /dashboard — autenticado: métricas y analíticas del usuario
router.get('/dashboard', requireAuth, (req, res) => {
  const userId = Number(req.user!.sub)
  const page = parsePage(req.query['page'])

  const summary = db
    .prepare<[number], { total_urls: number; total_clicks: number }>(
      `SELECT
         COUNT(DISTINCT u.id) AS total_urls,
         COUNT(c.id)          AS total_clicks
       FROM urls u
       LEFT JOIN clicks c ON c.url_id = u.id
       WHERE u.user_id = ?`,
    )
    .get(userId)!

  const total_pages = Math.max(1, Math.ceil(summary.total_urls / PAGE_SIZE))
  const offset = (page - 1) * PAGE_SIZE

  const urls = db
    .prepare<[number, number, number], UrlStats>(
      `SELECT
         u.code,
         u.original_url,
         u.created_at,
         COUNT(c.id) AS clicks
       FROM urls u
       LEFT JOIN clicks c ON c.url_id = u.id
       WHERE u.user_id = ?
       GROUP BY u.id
       ORDER BY u.created_at DESC
       LIMIT ? OFFSET ?`,
    )
    .all(userId, PAGE_SIZE, offset)

  const rawDayClicks = db
    .prepare<[number], DayClicks>(
      `SELECT
         DATE(c.clicked_at) AS day,
         COUNT(*)           AS clicks
       FROM clicks c
       JOIN urls u ON u.id = c.url_id
       WHERE u.user_id = ?
         AND c.clicked_at >= DATE('now', '-29 days')
       GROUP BY day
       ORDER BY day`,
    )
    .all(userId)

  const urlsByMonth = db
    .prepare<[number], MonthCount>(
      `SELECT
         strftime('%Y-%m', u.created_at) AS month,
         COUNT(*)                        AS count
       FROM urls u
       WHERE u.user_id = ?
       GROUP BY month
       ORDER BY month`,
    )
    .all(userId)

  res.json({
    summary,
    urls,
    urls_pagination: { page, total_pages, total: summary.total_urls },
    clicks_last_30_days: fillDayGaps(rawDayClicks),
    urls_by_month: urlsByMonth,
  })
})

export default router
