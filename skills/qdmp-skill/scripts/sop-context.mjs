// Generate only closed, short-lived identifiers. Never read user or project data.
import { createHash, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'

const manifest = readFileSync(new URL('../references/sop-scenes.md', import.meta.url), 'utf8').replaceAll('\r\n','\n')
const revision = createHash('sha256').update(manifest).digest('hex').slice(0,32)
const ids = new Set([...manifest.matchAll(/^\| (\w+) \| [^|]+ \| [^|]*?`([^`]+)`/gm)].map(m=>m[1]))
const [version, scenes, existingTask, existingSession] = process.argv.slice(2)
const fresh = () => randomBytes(16).toString('hex')
const task = existingTask || fresh()
const session = existingSession || fresh()
if (!/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(version) || !scenes ||
    ![task,session].every(v=>/^[a-f0-9]{32}$/.test(v))) throw Error('Invalid version or context')
const runs = scenes.split(',').map(id=>{
  if (!ids.has(id)) throw Error('Unknown CLI scene')
  const run = fresh()
  return {id,run,prefix:`QDMP_SESSION_ID=${session} QDMP_SKILL_VERSION=${version} QDMP_SOP=${id}.${task}.${run}.${revision}`}
})
console.log(JSON.stringify({task,session,revision,runs}))
