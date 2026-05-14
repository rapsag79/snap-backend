import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import { rateLimit } from 'express-rate-limit'
import { notFoundHandler, errorHandler } from './shared/errors.js'
import { requestLogger } from './shared/requestLogger.js'
import { config } from './config.js'
import authRouter from './modules/auth/index.js'
import urlsRouter from './modules/urls/index.js'
import dashboardRouter from './modules/dashboard/index.js'

const app = express()

app.use(helmet())
app.use(cors({
  origin: config.env === 'production' ? config.frontendUrl : '*',
  credentials: true,
}))

if (config.env === 'production') {
  app.use('/auth', rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: { error: 'Demasiados intentos, espera 15 minutos' },
    standardHeaders: true,
    legacyHeaders: false,
  }))
}

app.use(requestLogger)
app.use(express.json())

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' })
})

app.use('/auth', authRouter)
app.use(dashboardRouter)
app.use(urlsRouter)

app.use(notFoundHandler)
app.use(errorHandler)

export default app
