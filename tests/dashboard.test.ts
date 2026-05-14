import { describe, it, expect, afterEach } from 'vitest'
import request from 'supertest'
import jwt from 'jsonwebtoken'
import app from '../src/app.js'
import db from '../src/shared/db.js'
import { config } from '../src/config.js'

function makeToken(userId: number, email: string): string {
  return jwt.sign({ sub: String(userId), email }, config.jwtSecret, { expiresIn: '1h' })
}

function insertUser(email: string, name: string): { id: number; email: string } {
  return db
    .prepare<[string, string, string], { id: number; email: string }>(
      'INSERT INTO users (email, password_hash, name) VALUES (?, ?, ?) RETURNING id, email',
    )
    .get(email, 'hash-irrelevante', name)!
}

function insertUrl(code: string, originalUrl: string, userId: number): { id: number } {
  return db
    .prepare<[string, string, number], { id: number }>(
      'INSERT INTO urls (code, original_url, user_id) VALUES (?, ?, ?) RETURNING id',
    )
    .get(code, originalUrl, userId)!
}

function insertClick(urlId: number): void {
  db.prepare('INSERT INTO clicks (url_id) VALUES (?)').run(urlId)
}

afterEach(() => {
  db.exec('DELETE FROM clicks')
  db.exec('DELETE FROM urls')
  db.exec('DELETE FROM users')
})

describe('GET /dashboard — autenticación', () => {
  it('rechaza petición sin token con 401', async () => {
    const res = await request(app).get('/dashboard')
    expect(res.status).toBe(401)
  })

  it('rechaza token inválido con 401', async () => {
    const res = await request(app).get('/dashboard').set('Authorization', 'Bearer token-falso')
    expect(res.status).toBe(401)
  })
})

describe('GET /dashboard — usuario sin URLs', () => {
  it('devuelve zeros y arrays vacíos', async () => {
    const user = insertUser('sinurls@test.com', 'Sin URLs')
    const token = makeToken(user.id, user.email)

    const res = await request(app).get('/dashboard').set('Authorization', `Bearer ${token}`)

    expect(res.status).toBe(200)
    expect(res.body.summary).toEqual({ total_urls: 0, total_clicks: 0 })
    expect(res.body.urls).toEqual([])
    expect(res.body.urls_by_month).toEqual([])
    expect(res.body.clicks_last_30_days).toHaveLength(30)
    expect(res.body.clicks_last_30_days.every((d: { clicks: number }) => d.clicks === 0)).toBe(true)
  })
})

describe('GET /dashboard — usuario con URLs y clicks', () => {
  it('devuelve totales, detalle por URL y tendencias correctas', async () => {
    const user = insertUser('condata@test.com', 'Con Data')
    const url1 = insertUrl('tstaa1', 'https://example.com', user.id)
    const url2 = insertUrl('tstbb2', 'https://other.com', user.id)

    insertClick(url1.id)
    insertClick(url1.id)
    insertClick(url1.id)
    insertClick(url2.id)

    const token = makeToken(user.id, user.email)
    const res = await request(app).get('/dashboard').set('Authorization', `Bearer ${token}`)

    expect(res.status).toBe(200)

    // Totales
    expect(res.body.summary.total_urls).toBe(2)
    expect(res.body.summary.total_clicks).toBe(4)

    // Detalle por URL
    expect(res.body.urls).toHaveLength(2)
    const stats1 = res.body.urls.find((u: { code: string }) => u.code === 'tstaa1')
    const stats2 = res.body.urls.find((u: { code: string }) => u.code === 'tstbb2')
    expect(stats1.clicks).toBe(3)
    expect(stats2.clicks).toBe(1)

    // Tendencia diaria: hoy debe tener 4 clicks, el resto 0
    expect(res.body.clicks_last_30_days).toHaveLength(30)
    const today = new Date().toISOString().slice(0, 10)
    const todayEntry = res.body.clicks_last_30_days.find((d: { day: string }) => d.day === today)
    expect(todayEntry).toBeDefined()
    expect(todayEntry.clicks).toBe(4)
    const otherDays = res.body.clicks_last_30_days.filter((d: { day: string }) => d.day !== today)
    expect(otherDays.every((d: { clicks: number }) => d.clicks === 0)).toBe(true)

    // URLs por mes: el mes actual con 2 URLs
    expect(res.body.urls_by_month).toHaveLength(1)
    const thisMonth = new Date().toISOString().slice(0, 7)
    expect(res.body.urls_by_month[0].month).toBe(thisMonth)
    expect(res.body.urls_by_month[0].count).toBe(2)
  })

  it('solo devuelve datos del usuario autenticado, no de otros', async () => {
    const userA = insertUser('usera@test.com', 'Usuario A')
    const userB = insertUser('userb@test.com', 'Usuario B')
    const urlA = insertUrl('tstcc3', 'https://a.com', userA.id)
    insertUrl('tstdd4', 'https://b.com', userB.id)
    insertClick(urlA.id)

    const tokenB = makeToken(userB.id, userB.email)
    const res = await request(app).get('/dashboard').set('Authorization', `Bearer ${tokenB}`)

    expect(res.status).toBe(200)
    expect(res.body.summary.total_urls).toBe(1)
    expect(res.body.summary.total_clicks).toBe(0)
    expect(res.body.urls[0].code).toBe('tstdd4')
  })
})

describe('GET /dashboard — paginación de URLs', () => {
  it('devuelve campo urls_pagination en la respuesta', async () => {
    const user = insertUser('pag0@test.com', 'Pag Zero')
    const token = makeToken(user.id, user.email)

    const res = await request(app).get('/dashboard').set('Authorization', `Bearer ${token}`)

    expect(res.status).toBe(200)
    expect(res.body.urls_pagination).toMatchObject({ page: 1, total_pages: 1, total: 0 })
  })

  it('página 1 devuelve los 10 más recientes cuando hay más de 10', async () => {
    const user = insertUser('pag1@test.com', 'Pag One')
    const token = makeToken(user.id, user.email)

    for (let i = 1; i <= 12; i++) {
      insertUrl(`pg1${String(i).padStart(3, '0')}`, `https://url-${i}.com`, user.id)
    }

    const res = await request(app).get('/dashboard').set('Authorization', `Bearer ${token}`)

    expect(res.status).toBe(200)
    expect(res.body.urls).toHaveLength(10)
    expect(res.body.urls_pagination).toMatchObject({ page: 1, total_pages: 2, total: 12 })
  })

  it('página 2 devuelve los 2 restantes', async () => {
    const user = insertUser('pag2@test.com', 'Pag Two')
    const token = makeToken(user.id, user.email)

    for (let i = 1; i <= 12; i++) {
      insertUrl(`pg2${String(i).padStart(3, '0')}`, `https://url-${i}.com`, user.id)
    }

    const res = await request(app).get('/dashboard?page=2').set('Authorization', `Bearer ${token}`)

    expect(res.status).toBe(200)
    expect(res.body.urls).toHaveLength(2)
    expect(res.body.urls_pagination).toMatchObject({ page: 2, total_pages: 2, total: 12 })
  })

  it('devuelve 400 para page no numérico', async () => {
    const user = insertUser('pag3@test.com', 'Pag Three')
    const token = makeToken(user.id, user.email)

    const res = await request(app).get('/dashboard?page=abc').set('Authorization', `Bearer ${token}`)

    expect(res.status).toBe(400)
    expect(res.body).toHaveProperty('error')
  })

  it('devuelve 400 para page menor a 1', async () => {
    const user = insertUser('pag4@test.com', 'Pag Four')
    const token = makeToken(user.id, user.email)

    const res = await request(app).get('/dashboard?page=0').set('Authorization', `Bearer ${token}`)

    expect(res.status).toBe(400)
  })
})
