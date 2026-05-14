import { beforeEach, describe, it, expect } from 'vitest'
import request from 'supertest'
import app from '../src/app.js'
import db from '../src/shared/db.js'

beforeEach(() => {
  db.exec('DELETE FROM users')
})

// ─── POST /auth/register ──────────────────────────────────────────────────────

describe('POST /auth/register', () => {
  it('registro exitoso: devuelve 201 con user y token', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ email: 'alice@example.com', password: 'secret123', name: 'Alice' })

    expect(res.status).toBe(201)
    expect(res.body.token.split('.')).toHaveLength(3)
    expect(res.body.user).toMatchObject({
      id: expect.any(Number),
      email: 'alice@example.com',
      name: 'Alice',
      created_at: expect.any(String),
    })
    expect(res.body.user).not.toHaveProperty('password_hash')
  })

  it('normaliza el email a minúsculas en el registro', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ email: 'ALICE@EXAMPLE.COM', password: 'secret123', name: 'Alice' })

    expect(res.status).toBe(201)
    expect(res.body.user.email).toBe('alice@example.com')
  })

  it('devuelve 400 si falta el email', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ password: 'secret123', name: 'Alice' })

    expect(res.status).toBe(400)
    expect(res.body).toHaveProperty('error')
  })

  it('devuelve 400 si falta el password', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ email: 'alice@example.com', name: 'Alice' })

    expect(res.status).toBe(400)
    expect(res.body).toHaveProperty('error')
  })

  it('devuelve 400 si falta el name', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ email: 'alice@example.com', password: 'secret123' })

    expect(res.status).toBe(400)
    expect(res.body).toHaveProperty('error')
  })

  it('devuelve 400 si el email no tiene formato válido', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ email: 'no-es-un-email', password: 'secret123', name: 'Alice' })

    expect(res.status).toBe(400)
    expect(res.body.error).toMatch(/email/i)
  })

  it('devuelve 400 si el password tiene menos de 8 caracteres', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ email: 'alice@example.com', password: 'corto', name: 'Alice' })

    expect(res.status).toBe(400)
    expect(res.body.error).toMatch(/password/i)
  })

  it('devuelve 409 si el email ya está registrado', async () => {
    await request(app)
      .post('/auth/register')
      .send({ email: 'dup@example.com', password: 'secret123', name: 'First' })

    const res = await request(app)
      .post('/auth/register')
      .send({ email: 'dup@example.com', password: 'secret456', name: 'Second' })

    expect(res.status).toBe(409)
    expect(res.body).toHaveProperty('error')
  })
})

// ─── POST /auth/login ─────────────────────────────────────────────────────────

describe('POST /auth/login', () => {
  it('login exitoso: devuelve 200 con user y token', async () => {
    await request(app)
      .post('/auth/register')
      .send({ email: 'bob@example.com', password: 'mypassword', name: 'Bob' })

    const res = await request(app)
      .post('/auth/login')
      .send({ email: 'bob@example.com', password: 'mypassword' })

    expect(res.status).toBe(200)
    expect(res.body.token.split('.')).toHaveLength(3)
    expect(res.body.user).toMatchObject({ email: 'bob@example.com', name: 'Bob' })
    expect(res.body.user).not.toHaveProperty('password_hash')
  })

  it('devuelve 400 si falta el email', async () => {
    const res = await request(app)
      .post('/auth/login')
      .send({ password: 'mypassword' })

    expect(res.status).toBe(400)
    expect(res.body).toHaveProperty('error')
  })

  it('devuelve 400 si falta el password', async () => {
    const res = await request(app)
      .post('/auth/login')
      .send({ email: 'bob@example.com' })

    expect(res.status).toBe(400)
    expect(res.body).toHaveProperty('error')
  })

  it('devuelve 401 con password incorrecto', async () => {
    await request(app)
      .post('/auth/register')
      .send({ email: 'carol@example.com', password: 'correct-pass', name: 'Carol' })

    const res = await request(app)
      .post('/auth/login')
      .send({ email: 'carol@example.com', password: 'wrong-pass' })

    expect(res.status).toBe(401)
    expect(res.body.error).toBe('Credenciales incorrectas')
  })

  it('devuelve 401 si el email no existe', async () => {
    const res = await request(app)
      .post('/auth/login')
      .send({ email: 'noexiste@example.com', password: 'anypass' })

    expect(res.status).toBe(401)
    expect(res.body.error).toBe('Credenciales incorrectas')
  })

  it('login con email en mayúsculas funciona por normalización', async () => {
    await request(app)
      .post('/auth/register')
      .send({ email: 'dave@example.com', password: 'pass1234', name: 'Dave' })

    const res = await request(app)
      .post('/auth/login')
      .send({ email: 'DAVE@EXAMPLE.COM', password: 'pass1234' })

    expect(res.status).toBe(200)
    expect(res.body.user.email).toBe('dave@example.com')
  })
})
