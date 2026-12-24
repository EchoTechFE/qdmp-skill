import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

test('scene catalog and helper separate task, session, run and revision', () => {
  const dir = new URL('../skills/qdmp-skill/',import.meta.url)
  const catalog = readFileSync(new URL('references/sop-scenes.md',dir),'utf8').replaceAll('\r\n','\n')
  const helper = fileURLToPath(new URL('scripts/sop-context.mjs',dir))
  const context = (...args) => JSON.parse(execFileSync(process.execPath,[helper,'1.1.32',...args],{stdio:['ignore','pipe','pipe']}))
  const ids = [...catalog.matchAll(/^\| (\w+) \|/gm)].map(m=>m[1])
  assert.equal(ids.length,52)
  assert.equal(new Set(ids).size,ids.length)
  const a = context('build,login,build')
  assert.equal(a.revision,createHash('sha256').update(catalog).digest('hex').slice(0,32))
  assert.equal(new Set(a.runs.map(r=>r.run)).size,3)
  const b = context('debug',a.task,a.session)
  assert.equal(b.session,a.session)
  assert.equal(b.task,a.task)
  assert.match(b.runs[0].prefix,/QDMP_SKILL_VERSION=1.1.32 QDMP_SOP=debug\./)
  assert.throws(()=>context('private-data'))
  assert.throws(()=>context('repair'))
})
