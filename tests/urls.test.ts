import { beforeEach, describe, it, expect } from 'vitest'
import request from 'supertest'
import jwt from 'jsonwebtoken'
import app from '../src/app.js'
import db from '../src/shared/db.js'
import { config } from '../src/config.js'

let authToken: string
let userId: number

beforeEach(() => {
  db.exec('DELETE FROM urls')
  db.exec('DELETE FROM users')

  const user = db
    .prepare<[string, string, string], { id: number; email: string }>(
      'INSERT INTO users (email, password_hash, name) VALUES (?, ?, ?) RETURNING id, email',
    )
    .get('test@example.com', 'hash-test', 'Test User')!

  userId = user.id
  authToken = jwt.sign({ sub: String(user.id), email: user.email }, config.jwtSecret, { expiresIn: '1h' })
})

// ─── POST /urls ───────────────────────────────────────────────────────────────

describe('POST /urls', () => {
  it('crea una URL corta y devuelve 201 con los campos esperados', async () => {
    const res = await request(app)
      .post('/urls')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ url: 'https://example.com' })

    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({
      id: expect.any(Number),
      code: expect.any(String),
      original_url: 'https://example.com',
      user_id: userId,
      created_at: expect.any(String),
    })
    expect(res.body.code).toHaveLength(6)
  })

  it('añade https:// automáticamente si la URL no incluye protocolo', async () => {
    const res = await request(app)
      .post('/urls')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ url: 'www.koblenz.com.mx/products/protector-de-voltaje-pv-2500-d' })

    expect(res.status).toBe(201)
    expect(res.body.original_url).toBe('https://www.koblenz.com.mx/products/protector-de-voltaje-pv-2500-d')
  })

  it('respeta http:// si la URL ya incluye protocolo', async () => {
    const res = await request(app)
      .post('/urls')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ url: 'http://example.com' })

    expect(res.status).toBe(201)
    expect(res.body.original_url).toBe('http://example.com')
  })

  it('devuelve 401 si no hay token de autenticación', async () => {
    const res = await request(app).post('/urls').send({ url: 'https://example.com' })
    expect(res.status).toBe(401)
  })

  it('devuelve 400 cuando falta el campo url', async () => {
    const res = await request(app)
      .post('/urls')
      .set('Authorization', `Bearer ${authToken}`)
      .send({})

    expect(res.status).toBe(400)
    expect(res.body).toHaveProperty('error')
  })

  it('genera códigos distintos para distintas URLs', async () => {
    const r1 = await request(app)
      .post('/urls')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ url: 'https://a.com' })
    const r2 = await request(app)
      .post('/urls')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ url: 'https://b.com' })

    expect(r1.body.code).not.toBe(r2.body.code)
  })
})

// ─── GET /urls ────────────────────────────────────────────────────────────────

describe('GET /urls', () => {
  it('devuelve lista vacía cuando no hay URLs (público)', async () => {
    const res = await request(app).get('/urls')

    expect(res.status).toBe(200)
    expect(res.body.data).toEqual([])
  })

  it('devuelve campo pagination en la respuesta', async () => {
    const res = await request(app).get('/urls')

    expect(res.status).toBe(200)
    expect(res.body.pagination).toMatchObject({
      page: 1,
      total_pages: 1,
      total: 0,
    })
  })

  it('devuelve todas las URLs ordenadas de más reciente a más antigua', async () => {
    await request(app)
      .post('/urls')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ url: 'https://primera.com' })
    await request(app)
      .post('/urls')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ url: 'https://segunda.com' })

    const res = await request(app).get('/urls')

    expect(res.status).toBe(200)
    expect(res.body.data).toHaveLength(2)
    expect(res.body.data[0].original_url).toBe('https://segunda.com')
    expect(res.body.data[1].original_url).toBe('https://primera.com')
  })

  it('cada entrada contiene id, code, original_url, user_id y created_at', async () => {
    await request(app)
      .post('/urls')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ url: 'https://ejemplo.com' })

    const res = await request(app).get('/urls')

    expect(res.body.data[0]).toMatchObject({
      id: expect.any(Number),
      code: expect.any(String),
      original_url: 'https://ejemplo.com',
      user_id: userId,
      created_at: expect.any(String),
    })
  })

  it('pagina correctamente: página 1 devuelve los 10 más recientes', async () => {
    for (let i = 1; i <= 12; i++) {
      await request(app)
        .post('/urls')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ url: `https://url-${i}.com` })
    }

    const res = await request(app).get('/urls')

    expect(res.status).toBe(200)
    expect(res.body.data).toHaveLength(10)
    expect(res.body.pagination).toMatchObject({ page: 1, total_pages: 2, total: 12 })
    expect(res.body.data[0].original_url).toBe('https://url-12.com')
  })

  it('página 2 devuelve los 2 restantes', async () => {
    for (let i = 1; i <= 12; i++) {
      await request(app)
        .post('/urls')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ url: `https://url-${i}.com` })
    }

    const res = await request(app).get('/urls?page=2')

    expect(res.status).toBe(200)
    expect(res.body.data).toHaveLength(2)
    expect(res.body.pagination).toMatchObject({ page: 2, total_pages: 2, total: 12 })
  })

  it('devuelve 400 para page no numérico', async () => {
    const res = await request(app).get('/urls?page=abc')
    expect(res.status).toBe(400)
    expect(res.body).toHaveProperty('error')
  })

  it('devuelve 400 para page menor a 1', async () => {
    const res = await request(app).get('/urls?page=0')
    expect(res.status).toBe(400)
  })

  it('página más allá del total devuelve data vacía con pagination correcta', async () => {
    await request(app)
      .post('/urls')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ url: 'https://unica.com' })

    const res = await request(app).get('/urls?page=99')

    expect(res.status).toBe(200)
    expect(res.body.data).toHaveLength(0)
    expect(res.body.pagination.total).toBe(1)
    expect(res.body.pagination.total_pages).toBe(1)
  })
})

// ─── DELETE /urls/:code ───────────────────────────────────────────────────────

describe('DELETE /urls/:code', () => {
  it('elimina la URL propia y devuelve 204', async () => {
    const created = await request(app)
      .post('/urls')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ url: 'https://borrar.com' })

    const res = await request(app)
      .delete(`/urls/${created.body.code}`)
      .set('Authorization', `Bearer ${authToken}`)

    expect(res.status).toBe(204)

    const list = await request(app).get('/urls')
    expect(list.body.data).toHaveLength(0)
  })

  it('devuelve 403 al intentar borrar una URL de otro usuario', async () => {
    const other = db
      .prepare<[string, string, string], { id: number; email: string }>(
        'INSERT INTO users (email, password_hash, name) VALUES (?, ?, ?) RETURNING id, email',
      )
      .get('other@example.com', 'hash-other', 'Other User')!

    const otherToken = jwt.sign(
      { sub: String(other.id), email: other.email },
      config.jwtSecret,
      { expiresIn: '1h' },
    )

    const created = await request(app)
      .post('/urls')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ url: 'https://mia.com' })

    const res = await request(app)
      .delete(`/urls/${created.body.code}`)
      .set('Authorization', `Bearer ${otherToken}`)

    expect(res.status).toBe(403)
    expect(res.body).toHaveProperty('error')
  })

  it('devuelve 401 sin token', async () => {
    const created = await request(app)
      .post('/urls')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ url: 'https://privada.com' })

    const res = await request(app).delete(`/urls/${created.body.code}`)
    expect(res.status).toBe(401)
  })

  it('devuelve 404 para un código inexistente', async () => {
    const res = await request(app)
      .delete('/urls/xxxxxx')
      .set('Authorization', `Bearer ${authToken}`)

    expect(res.status).toBe(404)
    expect(res.body).toHaveProperty('error')
  })
})

// ─── GET /:code ───────────────────────────────────────────────────────────────

describe('GET /:code', () => {
  it('redirige a la URL original (público, sin auth)', async () => {
    const created = await request(app)
      .post('/urls')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ url: 'https://destino.com' })

    const res = await request(app).get(`/${created.body.code}`)

    expect(res.status).toBe(302)
    expect(res.headers.location).toBe('https://destino.com')
  })

  it('devuelve 404 para un código que no existe', async () => {
    const res = await request(app).get('/xxxxxx')

    expect(res.status).toBe(404)
    expect(res.body).toHaveProperty('error')
  })
})
