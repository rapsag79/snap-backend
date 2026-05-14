import type { ErrorRequestHandler, Request, Response } from 'express'

export class AppError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
  ) {
    super(message)
    this.name = 'AppError'
  }
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({ error: `Route ${req.method} ${req.path} not found` })
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: err.message })
    return
  }
  const isDev = process.env.NODE_ENV !== 'production'
  res.status(500).json({
    error: 'Internal server error',
    ...(isDev ? { message: (err as Error).message } : {}),
  })
}
