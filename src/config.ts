export interface Config {
  port: number
  env: 'development' | 'production'
  dbFile: string
  jwtSecret: string
  frontendUrl: string
}

export function buildConfig(env: Record<string, string | undefined> = process.env): Config {
  const isProd = env.NODE_ENV === 'production'

  if (isProd && !env.PORT) {
    throw new Error(
      'Variable de entorno requerida en producción: PORT\n' +
        'Configúrala antes de arrancar el servidor.',
    )
  }

  if (isProd && !env.JWT_SECRET) {
    throw new Error(
      'Variable de entorno requerida en producción: JWT_SECRET\n' +
        'Configúrala antes de arrancar el servidor.',
    )
  }

  if (isProd && !env.FRONTEND_URL) {
    throw new Error(
      'Variable de entorno requerida en producción: FRONTEND_URL\n' +
        'Configúrala antes de arrancar el servidor.',
    )
  }

  return {
    port: env.PORT ? Number(env.PORT) : 3000,
    env: isProd ? 'production' : 'development',
    dbFile: env.DB_FILE ?? 'snap.db',
    jwtSecret: env.JWT_SECRET ?? 'dev-secret-change-in-production',
    frontendUrl: env.FRONTEND_URL ?? 'http://localhost:5173',
  }
}

export const config = buildConfig()
