// Tiny JSON-file store for job metadata, photo codes and proofs.
// On-chain state (escrow, slots, claims, payouts) is the source of truth;
// this only holds what the chain does not: titles, map pins, photos.
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'

export function createStore(dir) {
  mkdirSync(join(dir, 'photos'), { recursive: true })
  const file = join(dir, 'db.json')
  const db = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { jobs: {}, codes: {}, proofs: {} }

  // Demo jobs already escrowed on devnet. Free hosts wipe the disk on restart, so they ship with the code.
  const seed = new URL('../seed/jobs.json', import.meta.url)
  if (existsSync(seed)) for (const { geohash, geoSalt, ...j } of JSON.parse(readFileSync(seed, 'utf8'))) db.jobs[j.job] = { ...j, title: `Demo: ${j.title}`, tokenSymbol: 'TEST' }

  const save = () => {
    writeFileSync(file + '.tmp', JSON.stringify(db))
    renameSync(file + '.tmp', file)
  }

  return {
    db,
    save,
    photoPath: (name) => join(dir, 'photos', name),
  }
}
