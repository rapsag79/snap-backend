import { describe, it, expect } from 'vitest'
import { buildConfig } from '../src/config.js'

describe('buildConfig', () => {
  describe('valores por defecto', () => {
    it('usa puerto 3000 si PORT no está definido', () => {
      expect(buildConfig({}).port).toBe(3000)
    })

    it('usa entorno development si NODE_ENV no está definido', () => {
      expect(buildConfig({}).env).toBe('development')
    })

    it('usa snap.db si DB_FILE no está definido', () => {
      expect(buildConfig({}).dbFile).toBe('snap.db')
    })
  })

  describe('lectura de variables de entorno', () => {
    it('lee PORT como número', () => {
      expect(buildConfig({ PORT: '4000' }).port).toBe(4000)
    })

    it('reconoce NODE_ENV=production', () => {
      const cfg = buildConfig({ NODE_ENV: 'production', PORT: '8080', JWT_SECRET: 'super-secret', FRONTEND_URL: 'https://app.com' })
      expect(cfg.env).toBe('production')
    })

    it('lee DB_FILE', () => {
      expect(buildConfig({ DB_FILE: 'datos.db' }).dbFile).toBe('datos.db')
    })
  })

  describe('validación en producción', () => {
    it('lanza error si PORT falta en producción', () => {
      expect(() => buildConfig({ NODE_ENV: 'production' })).toThrow(
        /PORT/,
      )
    })

    it('lanza error si JWT_SECRET falta en producción', () => {
      expect(() =>
        buildConfig({ NODE_ENV: 'production', PORT: '80' }),
      ).toThrow(/JWT_SECRET/)
    })

    it('lanza error si FRONTEND_URL falta en producción', () => {
      expect(() =>
        buildConfig({ NODE_ENV: 'production', PORT: '80', JWT_SECRET: 'super-secret' }),
      ).toThrow(/FRONTEND_URL/)
    })

    it('no lanza si PORT, JWT_SECRET y FRONTEND_URL están presentes en producción', () => {
      expect(() =>
        buildConfig({ NODE_ENV: 'production', PORT: '80', JWT_SECRET: 'super-secret', FRONTEND_URL: 'https://app.com' }),
      ).not.toThrow()
    })

    it('no lanza si PORT falta en desarrollo', () => {
      expect(() => buildConfig({ NODE_ENV: 'development' })).not.toThrow()
    })
  })
})
