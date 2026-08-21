import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const releaseVersion = '1.0.3'

function fixPackage(relative, isRoot = false) {
  const full = path.join(root, relative)
  const pkg = JSON.parse(fs.readFileSync(full, 'utf8'))
  pkg.version = releaseVersion
  for (const section of ['dependencies', 'devDependencies', 'optionalDependencies']) {
    if (pkg[section]?.update) delete pkg[section].update
  }
  if (isRoot && pkg.devDependencies?.['@tauri-apps/cli']) pkg.devDependencies['@tauri-apps/cli'] = '2.11.4'
  fs.writeFileSync(full, `${JSON.stringify(pkg, null, 2)}\n`)
}

fixPackage('package.json', true)
fixPackage('frontend/package.json')

const tauriPath = path.join(root, 'backend/tauri.conf.json')
const tauri = JSON.parse(fs.readFileSync(tauriPath, 'utf8'))
tauri.version = releaseVersion
fs.writeFileSync(tauriPath, `${JSON.stringify(tauri, null, 2)}\n`)

const cargoPath = path.join(root, 'backend/Cargo.toml')
let cargo = fs.readFileSync(cargoPath, 'utf8')
cargo = cargo.replace(/^version\s*=\s*"[^"]+"/m, `version = "${releaseVersion}"`)
fs.writeFileSync(cargoPath, cargo)

for (const relative of ['node_modules', 'frontend/node_modules', 'frontend/dist', 'frontend/.vite', 'backend/target']) {
  fs.rmSync(path.join(root, relative), { recursive: true, force: true })
}
for (const relative of ['package-lock.json', 'frontend/package-lock.json']) {
  fs.rmSync(path.join(root, relative), { force: true })
}

console.log('Projeto reparado e caches/dependências contaminados removidos.')
console.log('Agora execute: npm install')
console.log('Depois: npm run doctor')
console.log('E então: npm run dev')
