import { beforeEach, describe, it, expect } from 'vitest'
import jwt from 'jsonwebtoken'
import db from '../src/shared/db.js'
import { config } from '../src/config.js'
import { register, login } from '../src/modules/auth/service.js'
import { AppError } from '../src/shared/errors.js'

beforeEach(() => {
  db.exec('DELETE FROM users')
})

describe('register', () => {
  it('devuelve token y user al registrar un usuario nuevo', async () => {
    const { token, user } = await register('alice@example.com', 'secret123', 'Alice')

    expect(token.split('.')).toHaveLength(3)

    const payload = jwt.verify(token, config.jwtSecret) as { sub: string; email: string; exp: number }
    expect(payload.sub).toBeTruthy()
    expect(payload.email).toBe('alice@example.com')
    expect(payload.exp).toBeGreaterThan(Date.now() / 1000)

    expect(user).toMatchObject({ email: 'alice@example.com', name: 'Alice' })
    expect(user).not.toHaveProperty('password_hash')
  })

  it('lanza AppError 409 si el email ya está registrado', async () => {
    await register('dup@example.com', 'pass1234', 'First')

    const err = await register('dup@example.com', 'pass5678', 'Second').catch((e) => e)
    expect(err).toBeInstanceOf(AppError)
    expect(err.statusCode).toBe(409)
    expect(err.message).toBe('El email ya está registrado')
  })
})

describe('login', () => {
  it('devuelve token y user con credenciales correctas', async () => {
    await register('bob@example.com', 'mypassword', 'Bob')

    const { token, user } = await login('bob@example.com', 'mypassword')

    expect(token.split('.')).toHaveLength(3)
    const payload = jwt.verify(token, config.jwtSecret) as { email: string }
    expect(payload.email).toBe('bob@example.com')

    expect(user).toMatchObject({ email: 'bob@example.com', name: 'Bob' })
    expect(user).not.toHaveProperty('password_hash')
  })

  it('lanza AppError 401 con password incorrecto', async () => {
    await register('carol@example.com', 'correct-pass', 'Carol')

    const err = await login('carol@example.com', 'wrong-pass').catch((e) => e)
    expect(err).toBeInstanceOf(AppError)
    expect(err.statusCode).toBe(401)
    expect(err.message).toBe('Credenciales incorrectas')
  })

  it('lanza AppError 401 si el email no existe', async () => {
    const err = await login('noexiste@example.com', 'anypass').catch((e) => e)
    expect(err).toBeInstanceOf(AppError)
    expect(err.statusCode).toBe(401)
  })

  it('funciona con el email en mayúsculas gracias a la normalización', async () => {
    await register('dave@example.com', 'pass1234', 'Dave')

    const { token } = await login('DAVE@EXAMPLE.COM', 'pass1234')

    const payload = jwt.verify(token, config.jwtSecret) as { email: string }
    expect(payload.email).toBe('dave@example.com')
  })
})
