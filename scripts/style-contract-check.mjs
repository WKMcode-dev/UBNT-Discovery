import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const root = process.cwd()
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8')
const violations = []
const check = (condition, message) => { if (!condition) violations.push(message) }

const globalCss = read('frontend/src/styles/global.css')
const tokens = read('frontend/src/styles/tokens.css')
const layout = read('frontend/src/styles/layout.css')
const components = read('frontend/src/styles/components.css')
const pages = read('frontend/src/styles/pages.css')
const responsive = read('frontend/src/styles/responsive.css')
const legacy = read('frontend/src/styles/legacy.css')
const settingsSource = read('frontend/src/config/settings.ts')
const stableCss = [tokens, layout, components, pages, responsive].join('\n')
const allCss = [legacy, stableCss].join('\n')

const expectedImports = [
  "@import './legacy.css' layer(legacy);",
  "@import './tokens.css' layer(tokens);",
  "@import './layout.css' layer(layout);",
  "@import './components.css' layer(components);",
  "@import './pages.css' layer(pages);",
  "@import './responsive.css' layer(responsive);",
]
for (const item of expectedImports) check(globalCss.includes(item), `Missing CSS cascade layer import: ${item}`)
check(globalCss.includes('@layer legacy, tokens, base, layout, components, pages, responsive, utilities;'), 'CSS cascade layer order changed unexpectedly.')

// New version-specific overrides must not accumulate in the stable layer.
check(!/v0\.[0-9]/i.test(stableCss), 'Stable CSS files must not contain version-specific override blocks.')
check(!layout.includes('@media') && !components.includes('@media') && !pages.includes('@media'), 'Responsive media queries must remain centralized in responsive.css.')
for (const bp of ['1180px', '960px', '720px', '520px', '380px']) {
  check(responsive.includes(`max-width: ${bp}`), `Responsive breakpoint ${bp} is missing.`)
}
check(tokens.includes('min-width: 0'), 'Root sizing contract must allow narrow viewports.')
check(layout.includes('overflow-x: auto') || responsive.includes('overflow-x: auto'), 'Responsive navigation overflow contract is missing.')
check(components.includes('.table-wrap') && components.includes('overflow-x: auto'), 'Tables must own their horizontal overflow.')
check(components.includes('.details-panel') && responsive.includes('.details-panel'), 'Details overlay responsive contract is missing.')
check(tokens.includes('--accent-strong: color-mix'), 'Accent strong color must derive from the active palette instead of a legacy fixed blue.')
check(tokens.includes('--accent-foreground: #000000'), 'Accent foreground must have a safe high-contrast fallback.')
check(components.includes('color: var(--accent-foreground)'), 'Primary controls must consume the computed accent foreground token.')
check(settingsSource.includes("contrastTextForHex") && settingsSource.includes("'#000000'") && settingsSource.includes("'#ffffff'"), 'Dynamic accent contrast selection is missing.')
check(tokens.includes('prefers-reduced-motion'), 'Reduced-motion CSS fallback is missing.')

// Static JSX class coverage: every literal class used by React should exist somewhere in the cascade.
const srcRoot = path.join(root, 'frontend/src')
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    return entry.isDirectory() ? walk(full) : [full]
  })
}
const staticClasses = new Set()
for (const file of walk(srcRoot)) {
  if (!file.endsWith('.tsx')) continue
  const source = fs.readFileSync(file, 'utf8')
  for (const regex of [/className\s*=\s*"([^"]+)"/g, /className\s*=\s*'([^']+)'/g]) {
    for (const match of source.matchAll(regex)) {
      for (const className of match[1].split(/\s+/).filter(Boolean)) staticClasses.add(className)
    }
  }
}
const cssEscape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
for (const className of [...staticClasses].sort()) {
  const selector = new RegExp(`\\.${cssEscape(className)}(?:[^a-zA-Z0-9_-]|$)`)
  check(selector.test(allCss), `Static React class has no CSS contract: .${className}`)
}


// Final visual polish: icon geometry, text insets and public naming.
check(components.includes('.app-icon'), 'Shared SVG icon geometry contract is missing.')
check(components.includes('aspect-ratio: 1 / 1'), 'Square icon aspect-ratio contract is missing.')
check(components.includes('.device-icon') && components.includes('.bench-mode-icon') && components.includes('.insight-marker') && components.includes('.empty-radar'), 'Circular semantic icon containers are not covered.')
check(layout.includes('.sidebar-nav .nav-icon'), 'Navigation icon wrapper contract is missing.')
check(layout.includes('.sidebar-nav .nav-label'), 'Navigation label overflow contract is missing.')
check(components.includes('.content-card > p') && components.includes('padding: 16px 18px 18px'), 'Direct content-card text must keep an explicit inset.')
check(responsive.includes('--page-gutter: 12px') && responsive.includes('--page-gutter: 14px'), 'Narrow viewport page gutters must remain explicit.')

const publicText = [
  read('README.md'),
  read('frontend/src/pages/Settings/SettingsPage.tsx'),
  read('frontend/src/pages/About/AboutPage.tsx'),
  read('frontend/src/components/Header/Header.tsx'),
  read('frontend/tests/visual-harness.html'),
].join('\n')
const externalVisualBrand = ['no', 'tion'].join('')
check(!publicText.toLowerCase().includes(externalVisualBrand), 'Public UI/documentation must not name an external visual inspiration.')
const genericTitles = [
  ['Device', 'Intelligence'].join(' '),
  ['Network', 'Insights & Operations'].join(' '),
  ['Network', 'Diagnostics'].join(' '),
  ['Network', 'Discovery'].join(' '),
  ['Change', 'Timeline'].join(' '),
  ['Stable', 'Release'].join(' '),
]
for (const genericTitle of genericTitles) {
  check(!publicText.includes(genericTitle), `Generic release/UI heading remains: ${genericTitle}`)
}

const reactUiSource = walk(srcRoot)
  .filter((file) => file.endsWith('.tsx'))
  .map((file) => fs.readFileSync(file, 'utf8'))
  .join('\n')
check(!/[◫⌁◇◷⌘⚙ⓘ☀☾◎◌⌕★✓]/u.test(reactUiSource), 'UI contains font-dependent glyph icons; use the shared SVG Icon component.')
check(!/return\s*\(\)\s*=>\s*tween\.revert\(\)/.test(reactUiSource), 'GSAP effect cleanup must return void; wrap tween.revert() in a block.')

if (violations.length) {
  console.error(`Style contract check failed with ${violations.length} violation(s):`)
  for (const violation of violations) console.error(` - ${violation}`)
  process.exit(1)
}
console.log(`Style contract passed: ${staticClasses.size} static React classes covered, responsive breakpoints centralized, SVG icon geometry and text insets stable.`)
