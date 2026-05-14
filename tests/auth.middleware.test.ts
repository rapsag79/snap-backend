import { describe, it, expect } from 'vitest'
import request from 'supertest'
import express from 'express'
import jwt from 'jsonwebtoken'
import { requireAuth } from '../src/shared/auth.middleware.js'
import { errorHandler } from '../src/shared/errors.js'
import { config } from '../src/config.js'

function makeApp() {
  const app = express()
  app.get('/protected', requireAuth, (req, res) => {
    res.json({ user: req.user })
  })
  app.use(errorHandler)
  return app
}

const app = makeApp()

const validToken = () =>
  jwt.sign({ sub: '42', email: 'test@example.com' }, config.jwtSecret, { expiresIn: '1h' })

describe('requireAuth', () => {
  it('pasa la request y adjunta req.user con token válido', async () => {
    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${validToken()}`)

    expect(res.status).toBe(200)
    expect(res.body.user).toMatchObject({ sub: '42', email: 'test@example.com' })
  })

  it('devuelve 401 si no hay header Authorization', async () => {
    const res = await request(app).get('/protected')

    expect(res.status).toBe(401)
    expect(res.body).toHaveProperty('error')
  })

  it('devuelve 401 si el header no usa el esquema Bearer', async () => {
    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Basic ${validToken()}`)

    expect(res.status).toBe(401)
    expect(res.body).toHaveProperty('error')
  })

  it('devuelve 401 si el token está expirado', async () => {
    const expiredToken = jwt.sign(
      { sub: '42', email: 'test@example.com', exp: Math.floor(Date.now() / 1000) - 60 },
      config.jwtSecret,
    )

    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${expiredToken}`)

    expect(res.status).toBe(401)
    expect(res.body).toHaveProperty('error')
  })

  it('devuelve 401 si el token está malformado', async () => {
    const res = await request(app)
      .get('/protected')
      .set('Authorization', 'Bearer esto.no.es.un.jwt.valido')

    expect(res.status).toBe(401)
    expect(res.body).toHaveProperty('error')
  })

  it('devuelve 401 si el token fue firmado con otro secreto', async () => {
    const tokenOtroSecreto = jwt.sign({ sub: '42', email: 'test@example.com' }, 'secreto-diferente')

    const res = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${tokenOtroSecreto}`)

    expect(res.status).toBe(401)
    expect(res.body).toHaveProperty('error')
  })
})
