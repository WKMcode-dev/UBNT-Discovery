import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const targets = [
  'backend/target',
  'frontend/dist',
  'frontend/.vite',
]
for (const relative of targets) {
  const full = path.join(root, relative)
  fs.rmSync(full, { recursive: true, force: true })
  console.log(`removed ${relative}`)
}
console.log('Build caches limpos. Dependências npm foram preservadas.')
