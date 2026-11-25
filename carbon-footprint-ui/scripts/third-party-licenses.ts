import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'

/**
 * Writes licenses.json into the build: every npm package whose code ends up in the bundle, with version, license
 * and the texts of its LICENSE/NOTICE files. The list is created anew on every build and therefore always matches
 * the delivered code. `extra` names packages whose output is contained without being imported as modules
 * (generated CSS).
 */
export interface LicenseEntry {
  name: string
  version: string
  license: string
  url?: string
  texts: string[]
}

const LICENSE_FILE = /^(licen[cs]e|copying|notice|authors)([.-].*)?$/i
const PACKAGE = /node_modules\/((?:@[^/]+\/)?[^/]+)/g

function packageRoot(id: string): string | undefined {
  const path = id.replace(/^\0/, '').split('?')[0]!.replace(/\\/g, '/')
  let end = -1
  for (const match of path.matchAll(PACKAGE)) {
    end = match.index + match[0].length
  }
  return end < 0 ? undefined : path.slice(0, end)
}

function readEntry(root: string): LicenseEntry | undefined {
  const manifestPath = join(root, 'package.json')
  if (!existsSync(manifestPath)) return undefined
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8'))
  const repository = typeof manifest.repository === 'string' ? manifest.repository : manifest.repository?.url
  const texts = readdirSync(root)
    .filter((file) => LICENSE_FILE.test(file))
    .sort()
    .map((file) => readFileSync(join(root, file), 'utf-8').trim())
  return {
    name: manifest.name,
    version: manifest.version,
    license: typeof manifest.license === 'string' ? manifest.license : (manifest.license?.type ?? 'see license text'),
    url: manifest.homepage ?? repository?.replace(/^git\+/, '').replace(/\.git$/, ''),
    texts
  }
}

export default function thirdPartyLicenses(extra: string[] = []): Plugin {
  return {
    name: 'third-party-licenses',
    apply: 'build',
    generateBundle(_options, bundle) {
      const roots = new Set<string>()
      for (const output of Object.values(bundle)) {
        if (output.type !== 'chunk') continue
        for (const id of output.moduleIds ?? Object.keys(output.modules ?? {})) {
          const root = packageRoot(id)
          if (root) roots.add(root)
        }
      }
      for (const name of extra) {
        roots.add(join(process.cwd(), 'node_modules', name))
      }
      const entries = new Map<string, LicenseEntry>()
      for (const root of roots) {
        const entry = readEntry(root)
        if (entry) entries.set(`${entry.name}@${entry.version}`, entry)
      }
      const packages = [...entries.values()].sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version))
      this.emitFile({ type: 'asset', fileName: 'licenses.json', source: JSON.stringify({ packages }) })
    }
  }
}
