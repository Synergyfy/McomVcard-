#!/usr/bin/env node
/**
 * Fails when demo/seed content leaks back into customer-facing views.
 *
 * The public components and the business dashboard must render API data only.
 * Marketing showcases and Admin mock screens are allowed to carry sample
 * names, so they are deliberately outside the scanned paths.
 *
 * Usage: node scripts/check-demo-data.mjs
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = new URL('..', import.meta.url).pathname
const SCANNED = [
  'apps/web/src/components/public',
  'apps/web/src/pages/business',
  'apps/web/src/pages/consumer',
]
const FORBIDDEN = [
  /GreenLeaf/i,
  /Bloom Beauty Salon/i,
]

function walk(dir) {
  const out = []
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) out.push(...walk(path))
    else if (/\.(ts|tsx)$/.test(path)) out.push(path)
  }
  return out
}

const hits = []
for (const relative of SCANNED) {
  const dir = join(ROOT, relative)
  let files = []
  try {
    files = walk(dir)
  } catch {
    continue
  }
  for (const file of files) {
    const text = readFileSync(file, 'utf8')
    for (const pattern of FORBIDDEN) {
      const match = text.match(pattern)
      if (match) hits.push(`${file.replace(ROOT, '')}: ${match[0]}`)
    }
  }
}

if (hits.length) {
  console.error('Demo data found in customer-facing views:')
  for (const hit of hits) console.error(`  ${hit}`)
  process.exit(1)
}

console.log('No demo data in customer-facing views.')
