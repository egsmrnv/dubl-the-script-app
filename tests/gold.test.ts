import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
import test from 'node:test'

test('Эталонный набор разбора сверяет сцены, ресурсы и замечания', () => {
  const run = spawnSync(process.execPath, ['--experimental-strip-types', 'scripts/gold.ts'], {
    encoding: 'utf8',
  })
  assert.equal(run.status, 0, run.stdout + run.stderr)
})
