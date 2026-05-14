import jwt from 'jsonwebtoken'
import type { JwtPayload } from 'jsonwebtoken'
import type { Request, Response, NextFunction } from 'express'
import { config } from '../config.js'
import { AppError } from './errors.js'

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization

  if (!authHeader?.startsWith('Bearer ')) {
    next(new AppError('Token de autenticación requerido', 401))
    return
  }

  const token = authHeader.slice(7)

  try {
    const payload = jwt.verify(token, config.jwtSecret) as JwtPayload & { sub: string; email: string }
    req.user = { sub: payload.sub, email: payload.email }
    next()
  } catch {
    next(new AppError('Token inválido o expirado', 401))
  }
}
