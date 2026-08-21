import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(scriptDir, '..')
const prepare = process.argv.includes('--prepare')

const readJson = (relative) => JSON.parse(fs.readFileSync(path.join(root, relative), 'utf8'))
const rootPackage = readJson('package.json')
const frontendPackage = readJson('frontend/package.json')
const tauriConfig = readJson('backend/tauri.conf.json')
const capability = readJson('backend/capabilities/default.json')
const cargoText = fs.readFileSync(path.join(root, 'backend/Cargo.toml'), 'utf8')
const cargoVersion = cargoText.match(/^version\s*=\s*"([^"]+)"/m)?.[1] ?? null
const versions = [rootPackage.version, frontendPackage.version, tauriConfig.version, cargoVersion]
const expected = rootPackage.version
const errors = []
const warnings = []

if (!versions.every((value) => value === expected)) {
  errors.push(`Versões desalinhadas: root=${versions[0]}, frontend=${versions[1]}, tauri=${versions[2]}, cargo=${versions[3]}.`)
}

for (const [label, pkg] of [['root', rootPackage], ['frontend', frontendPackage]]) {
  if (pkg.dependencies?.update || pkg.devDependencies?.update) {
    errors.push(`O pacote npm "update" foi instalado acidentalmente em ${label}/package.json. Use "npm run repair".`)
  }
}

const lockPath = path.join(root, 'package-lock.json')
if (fs.existsSync(lockPath)) {
  try {
    const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'))
    if (lock.packages?.['node_modules/update']) {
      errors.push('package-lock.json contém o pacote npm legado "update". Use "npm run repair" e depois "npm install".')
    }
  } catch {
    errors.push('package-lock.json está inválido/corrompido. Use "npm run repair".')
  }
}

const permissions = Array.isArray(capability.permissions) ? capability.permissions : []
if (!permissions.includes('core:event:default')) {
  errors.push('Capability mínima precisa incluir "core:event:default" para o discovery em tempo real.')
}
for (const dangerous of ['shell', 'fs:', 'http:', 'process:', 'updater:']) {
  if (permissions.some((permission) => String(permission).includes(dangerous))) {
    errors.push(`Capability expõe permissão não esperada: ${dangerous}`)
  }
}

if (process.env.CARGO_TARGET_DIR) {
  const resolvedTarget = path.resolve(process.env.CARGO_TARGET_DIR)
  const expectedTarget = path.join(root, 'backend', 'target')
  if (resolvedTarget !== expectedTarget) {
    errors.push(`CARGO_TARGET_DIR aponta para outro local: ${resolvedTarget}. Remova essa variável ou use ${expectedTarget}.`)
  }
}

if (prepare && errors.length === 0) {
  const targetDir = path.join(root, 'backend', 'target')
  const markerPath = path.join(targetDir, '.ubnt-project-root')
  let mustReset = false
  if (fs.existsSync(targetDir)) {
    if (!fs.existsSync(markerPath)) {
      mustReset = true
      warnings.push('backend/target existente sem marcador de projeto; cache Rust/Tauri será limpo preventivamente.')
    } else {
      const marker = fs.readFileSync(markerPath, 'utf8').trim()
      if (path.resolve(marker) !== root) {
        mustReset = true
        warnings.push(`backend/target pertence a outro caminho (${marker}); cache será limpo.`)
      }
    }
  }
  if (mustReset) fs.rmSync(targetDir, { recursive: true, force: true })
  fs.mkdirSync(targetDir, { recursive: true })
  fs.writeFileSync(markerPath, `${root}\n`)
}

if (warnings.length) {
  console.warn('Project doctor warnings:')
  for (const warning of warnings) console.warn(` - ${warning}`)
}

if (errors.length) {
  console.error(`Project doctor failed with ${errors.length} issue(s):`)
  for (const error of errors) console.error(` - ${error}`)
  process.exit(1)
}

console.log(`Project doctor OK · v${expected} · Tauri target/cache consistente · dependências sem pacote "update".`)
