// Windows-safe replacement for `codama run js` (its CLI fails on c:\ paths).
import { readFileSync, rmSync } from 'node:fs'
import { visit } from '@codama/visitors-core'
import { rootNodeFromAnchor } from '@codama/nodes-from-anchor'
import { renderVisitor } from '@codama/renderers-js'

const idl = JSON.parse(readFileSync('anchor/target/idl/groundwork.json', 'utf8'))
const out = 'anchor/src/client/js'
rmSync(`${out}/generated`, { recursive: true, force: true })
await visit(rootNodeFromAnchor(idl),
  renderVisitor(out, { generatedFolder: 'generated', kitImportStrategy: 'rootOnly', syncPackageJson: false }),
)
console.log('generated client')
