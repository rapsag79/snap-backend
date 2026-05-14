import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import db from '../../shared/db.js'
import { config } from '../../config.js'
import { AppError } from '../../shared/errors.js'

const SALT_ROUNDS = 12

type UserRow = {
  id: number
  email: string
  password_hash: string
  name: string
  created_at: string
}

export type UserPublic = {
  id: number
  email: string
  name: string
  created_at: string
}

export type AuthResult = {
  token: string
  user: UserPublic
}

function createToken(userId: number, email: string): string {
  return jwt.sign({ sub: String(userId), email }, config.jwtSecret, { expiresIn: '24h' })
}

export async function register(email: string, password: string, name: string): Promise<AuthResult> {
  const normalizedEmail = email.toLowerCase()
  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS)

  let user: UserRow
  try {
    user = db
      .prepare<[string, string, string], UserRow>(
        'INSERT INTO users (email, password_hash, name) VALUES (?, ?, ?) RETURNING id, email, password_hash, name, created_at',
      )
      .get(normalizedEmail, passwordHash, name)!
  } catch {
    throw new AppError('El email ya está registrado', 409)
  }

  return {
    token: createToken(user.id, user.email),
    user: { id: user.id, email: user.email, name: user.name, created_at: user.created_at },
  }
}

export async function login(email: string, password: string): Promise<AuthResult> {
  const normalizedEmail = email.toLowerCase()

  const user = db
    .prepare<[string], UserRow>('SELECT id, email, password_hash, name, created_at FROM users WHERE email = ?')
    .get(normalizedEmail)

  // mismo mensaje en usuario inexistente y password incorrecto — evita enumeración de usuarios
  if (!user) {
    throw new AppError('Credenciales incorrectas', 401)
  }

  const valid = await bcrypt.compare(password, user.password_hash)
  if (!valid) {
    throw new AppError('Credenciales incorrectas', 401)
  }

  return {
    token: createToken(user.id, user.email),
    user: { id: user.id, email: user.email, name: user.name, created_at: user.created_at },
  }
}
