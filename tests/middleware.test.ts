import { afterEach, describe, it, expect } from 'vitest'
import request from 'supertest'
import express from 'express'
import app from '../src/app.js'
import { notFoundHandler, errorHandler } from '../src/shared/errors.js'

describe('notFoundHandler', () => {
  it('devuelve 404 ante una ruta inexistente', async () => {
    const res = await request(app).get('/ruta-que-no-existe')

    expect(res.status).toBe(404)
    expect(res.body).toHaveProperty('error')
  })

  it('incluye el método y la ruta en el mensaje de error', async () => {
    const res = await request(app).get('/no/existo')

    expect(res.body.error).toMatch(/GET/)
    expect(res.body.error).toMatch(/\/no\/existo/)
  })
})

describe('errorHandler', () => {
  const savedEnv = process.env.NODE_ENV

  afterEach(() => {
    process.env.NODE_ENV = savedEnv
  })

  function makeThrowingApp() {
    const a = express()
    a.get('/boom', () => {
      throw new Error('algo salió mal')
    })
    a.use(notFoundHandler)
    a.use(errorHandler)
    return a
  }

  it('devuelve 500 y el servidor no cae ante una excepción no manejada', async () => {
    const res = await request(makeThrowingApp()).get('/boom')

    expect(res.status).toBe(500)
    expect(res.body).toHaveProperty('error', 'Internal server error')
  })

  it('incluye message en desarrollo (NODE_ENV !== production)', async () => {
    process.env.NODE_ENV = 'development'

    const res = await request(makeThrowingApp()).get('/boom')

    expect(res.body.message).toBe('algo salió mal')
  })

  it('no expone message en producción', async () => {
    process.env.NODE_ENV = 'production'

    const res = await request(makeThrowingApp()).get('/boom')

    expect(res.body).not.toHaveProperty('message')
  })
})
