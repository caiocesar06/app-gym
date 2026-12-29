import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = process.cwd()

function collectFiles(dir: string): string[] {
  const full = resolve(root, dir)
  if (!existsSync(full)) return []
  const out: string[] = []
  for (const name of readdirSync(full)) {
    const p = join(full, name)
    const st = statSync(p)
    if (st.isDirectory()) out.push(...collectFiles(p))
    else out.push(p)
  }
  return out
}

describe('integridade de build, PWA, CSP e CI/CD', () => {
  it('todos os ícones e assets referenciados em vite.config.ts e index.html existem em public/', () => {
    const requiredAssets = [
      'favicon.ico',
      'apple-touch-icon-180x180.png',
      'icon.svg',
      'pwa-64x64.png',
      'pwa-192x192.png',
      'pwa-512x512.png',
      'maskable-icon-512x512.png',
    ]
    const viteCfg = readFileSync(resolve(root, 'vite.config.ts'), 'utf8')
    const indexHtml = readFileSync(resolve(root, 'index.html'), 'utf8')

    for (const asset of requiredAssets) {
      expect(existsSync(resolve(root, 'public', asset)), `Asset ausente em public/: ${asset}`).toBe(true)
      expect(
        viteCfg.includes(asset) || indexHtml.includes(asset),
        `Asset não referenciado em vite.config.ts/index.html: ${asset}`,
      ).toBe(true)
    }
  })

  it('vite.config.ts configura plugin csp-meta com todas as diretivas obrigatórias', () => {
    const viteCfg = readFileSync(resolve(root, 'vite.config.ts'), 'utf8')
    expect(viteCfg).toContain("name: 'csp-meta'")
    expect(viteCfg).toContain("apply: 'build'")
    for (const directive of [
      "default-src 'self'",
      "script-src 'self'",
      "connect-src 'self' https://*.supabase.co",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ]) {
      expect(viteCfg, `Diretiva CSP ausente: ${directive}`).toContain(directive)
    }
  })

  it('workflows do GitHub Actions fixam todas as actions por SHA e aplicam least-privilege', () => {
    const deployYml = readFileSync(resolve(root, '.github/workflows/deploy.yml'), 'utf8')
    const keepaliveYml = readFileSync(resolve(root, '.github/workflows/keepalive.yml'), 'utf8')

    const usesMatches = [...deployYml.matchAll(/uses:\s*([^\s#]+)/g)].map((m) => m[1])
    expect(usesMatches.length).toBeGreaterThanOrEqual(4)
    for (const ref of usesMatches) {
      expect(ref, `Action não fixada por SHA de 40 hex chars: ${ref}`).toMatch(/^[^@]+@[0-9a-f]{40}$/)
    }
    expect(deployYml).toMatch(/npm ci/)
    expect(deployYml).toMatch(/npm run build/)
    expect(keepaliveYml).toMatch(/^permissions:\s*\{\}/m)
  })

  it('package.json mantém pipeline completo no build e package-lock.json inclui dependências de teste', () => {
    const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as {
      scripts?: Record<string, string>
      devDependencies?: Record<string, string>
    }
    expect(pkg.scripts?.build).toBe('tsc --noEmit && vitest run && vite build')
    expect(pkg.devDependencies?.vitest).toBeTruthy()
    expect(pkg.devDependencies?.['fake-indexeddb']).toBeTruthy()

    const lock = JSON.parse(readFileSync(resolve(root, 'package-lock.json'), 'utf8')) as {
      packages?: Record<string, unknown>
    }
    expect(lock.packages?.['node_modules/vitest']).toBeDefined()
    expect(lock.packages?.['node_modules/fake-indexeddb']).toBeDefined()
  })

  it('não vaza URL específica do Supabase nem JWT nos arquivos versionados', () => {
    const files = [
      ...collectFiles('src'),
      ...collectFiles('.github'),
      resolve(root, 'index.html'),
      resolve(root, 'vite.config.ts'),
    ]
    const specificSupabaseUrl = /https:\/\/(?!\*)[a-z0-9-]{10,}\.supabase\.co/i
    const jwtPattern = /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/

    for (const file of files) {
      const text = readFileSync(file, 'utf8')
      expect(specificSupabaseUrl.test(text), `URL específica do Supabase encontrada em ${file}`).toBe(false)
      expect(jwtPattern.test(text), `Possível JWT encontrado em ${file}`).toBe(false)
    }
  })
})
