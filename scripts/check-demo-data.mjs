#!/usr/bin/env node
/**
 * Fails when demo/seed content leaks back into runtime views and services.
 *
 * The public components, services, admin, business, and consumer dashboards
 * must render API data only. Marketing showcases are outside the scanned paths.
 *
 * Usage: node scripts/check-demo-data.mjs
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = new URL('..', import.meta.url).pathname
const SCANNED = [
  'apps/web/src/components/public',
  'apps/web/src/components/admin',
  'apps/web/src/components/business',
  'apps/web/src/components/consumer',
  'apps/web/src/pages/admin',
  'apps/web/src/pages/business',
  'apps/web/src/pages/consumer',
  'apps/web/src/services',
]
const FORBIDDEN = [
  /GreenLeaf/i,
  /Bloom Beauty Salon/i,
  /PseudoQR/i,
  /Spring 2026/i,
  /\bmockData\b/,
]

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[ \t])\/\/.*$/gm, '$1')
}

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
    const text = stripComments(readFileSync(file, 'utf8'))
    for (const pattern of FORBIDDEN) {
      const match = text.match(pattern)
      if (match) hits.push(`${file.replace(ROOT, '')}: ${match[0]}`)
    }
  }
}

if (hits.length) {
  console.error('Demo data found in scanned runtime views/services:')
  for (const hit of hits) console.error(`  ${hit}`)
  process.exit(1)
}

console.log('No demo data in customer-facing views.')
