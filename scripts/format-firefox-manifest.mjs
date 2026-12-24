import { readFile, writeFile } from 'node:fs/promises'

const manifest = new URL('../apps/extension/dist/manifest.json', import.meta.url)
const data = JSON.parse(await readFile(manifest, 'utf8'))
// Match the indented, ASCII-escaped manifest in AMO's downloadable archive.
const json = JSON.stringify(data, null, 2).replace(
  /[^\x00-\x7f]/g,
  char => '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0')
)
await writeFile(manifest, json)
