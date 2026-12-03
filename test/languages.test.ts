import assert from 'node:assert/strict'
import { test } from 'node:test'
import { languageOfFile, repoMix } from '../src/wrapped/languages.js'
import { repo } from './fixtures.js'

const known = new Set(['TypeScript', 'C++', 'Dockerfile', 'Blade', 'PHP', 'PLpgSQL'])

test('extensions map only to languages GitHub found in the repo', () => {
  assert.equal(languageOfFile('src/app.tsx', known), 'TypeScript')
  assert.equal(languageOfFile('include/x.h', known), 'C++')
  assert.equal(languageOfFile('docker/Dockerfile', known), 'Dockerfile')
  assert.equal(languageOfFile('views/home.blade.php', known), 'Blade')
  assert.equal(languageOfFile('api/index.php', known), 'PHP')
  assert.equal(languageOfFile('db/001.sql', known), 'PLpgSQL')
  assert.equal(languageOfFile('main.go', known), null)
  assert.equal(languageOfFile('package-lock.json', known), null)
  assert.equal(languageOfFile('.env', known), null)
})

test('repoMix uses touched files and falls back to byte share', () => {
  const mixed = repo('me/x', false, [['TypeScript', 50], ['PHP', 50]])
  assert.deepEqual([...repoMix(mixed, ['a.ts', 'b.ts', 'c.php', 'd.md'])], [['TypeScript', 2 / 3], ['PHP', 1 / 3]])
  assert.deepEqual([...repoMix(mixed, ['notes.md'])], [['TypeScript', 0.5], ['PHP', 0.5]])
  assert.deepEqual([...repoMix(repo('me/empty', false, []))], [])
})
