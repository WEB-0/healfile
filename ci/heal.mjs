#!/usr/bin/env node
// Runs docs/heal.js in the way of the proved programs, from standard input to standard output and with their statuses.
// So the demo page's version can take the same tests: ci/damage.py "ci/heal.mjs protect" "ci/heal.mjs restore"
import { readFileSync, writeFileSync } from 'node:fs'
import { protect, restore } from '../docs/heal.js'

try {
  const input = new Uint8Array(readFileSync(0))
  const output = process.argv[2] === 'protect' ? protect(input) : restore(input)
  if (output) writeFileSync(1, output)
  process.exitCode = output ? 0 : 2
} catch {
  process.exitCode = 1
}
