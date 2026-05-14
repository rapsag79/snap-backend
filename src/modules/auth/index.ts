import { Router } from 'express'
import { register, login } from './service.js'
import { AppError } from '../../shared/errors.js'

const router = Router()

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MIN_PASSWORD_LENGTH = 8

// POST /auth/register — crea cuenta y devuelve { user, token }
router.post('/register', async (req, res, next) => {
  try {
    const { email, password, name } = req.body as Record<string, unknown>

    if (!email || !password || !name) {
      throw new AppError('Los campos email, password y name son obligatorios', 400)
    }
    if (typeof email !== 'string' || !EMAIL_RE.test(email)) {
      throw new AppError('El email no tiene un formato válido', 400)
    }
    if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
      throw new AppError(`El password debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres`, 400)
    }
    if (typeof name !== 'string' || name.trim().length === 0) {
      throw new AppError('El nombre no puede estar vacío', 400)
    }

    const result = await register(email, password, name.trim())
    res.status(201).json(result)
  } catch (err) {
    next(err)
  }
})

// POST /auth/login — verifica credenciales y devuelve { user, token }
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body as Record<string, unknown>

    if (!email || !password) {
      throw new AppError('Los campos email y password son obligatorios', 400)
    }
    if (typeof email !== 'string') {
      throw new AppError('El email no tiene un formato válido', 400)
    }
    if (typeof password !== 'string') {
      throw new AppError('El password debe ser una cadena de texto', 400)
    }

    const result = await login(email, password)
    res.json(result)
  } catch (err) {
    next(err)
  }
})

export default router
