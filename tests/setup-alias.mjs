import { existsSync, readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const srcDir = path.join(rootDir, 'src')

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const targetBase = path.join(srcDir, specifier.slice(2))
      for (const candidate of [targetBase, `${targetBase}.ts`, `${targetBase}.js`]) {
        if (existsSync(candidate)) {
          return { url: pathToFileURL(candidate).href, shortCircuit: true }
        }
      }
    }
    if (specifier.startsWith('.') && context.parentURL?.startsWith('file:')) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL))
      const targetBase = path.resolve(parentDir, specifier)
      if (!path.extname(targetBase) && existsSync(`${targetBase}.ts`)) {
        return { url: pathToFileURL(`${targetBase}.ts`).href, shortCircuit: true }
      }
    }
    return nextResolve(specifier, context)
  },
  load(url, context, nextLoad) {
    if (url.endsWith('.ts') && url.includes('/src/')) {
      const raw = readFileSync(fileURLToPath(url), 'utf8')
      if (raw.includes('import.meta.env')) {
        const patched = raw
          .replaceAll('import.meta.env.DEV', 'false')
          .replaceAll('import.meta.env.VITE_USE_MOCK', '"false"')
          .replaceAll('import.meta.env.VITE_API_BASE_URL', '"http://localhost/api"')
        return { source: patched, format: 'module-typescript', shortCircuit: true }
      }
    }
    return nextLoad(url, context)
  },
})
