import fs from 'node:fs'
import path from 'node:path'
import { readKeys, verified, unpack } from './lxpack.mjs'
const [previous, secrets, output, sourceHan] = process.argv.slice(2), keys = readKeys(secrets)
fs.mkdirSync(output, { recursive: true, mode: 0o700 })
const catalog = verified(JSON.parse(fs.readFileSync(path.join(previous, 'catalog-v1.json'))), keys.publicKey)
const fonts = []
for (const entry of catalog.plugins.filter(item => item.kind === 'font')) {
  const restored = unpack(fs.readFileSync(path.join(previous, entry.filename)), keys, 72065), folder = path.join(output, entry.id)
  fs.mkdirSync(folder, { recursive: true })
  for (const [name, bytes] of restored.files) { const file = path.join(folder, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, bytes) }
  fonts.push({ id: entry.id, name: entry.name, directory: folder, descriptor: JSON.parse(restored.files.get('plugin.json')) })
}
const folder = path.join(output, 'font.source-han-sans'); fs.mkdirSync(folder, { recursive: true })
for (const name of ['SourceHanSansCN-Regular.otf', 'SourceHanSansCN-Bold.otf', 'source.json']) fs.copyFileSync(path.join(sourceHan, name), path.join(folder, name))
fs.copyFileSync(path.join(sourceHan, 'OFL.txt'), path.join(folder, 'LICENSE.txt'))
fonts.push({ id: 'font.source-han-sans', name: '思源黑体', directory: folder, descriptor: { sdk: 1, kind: 'font', family: 'LXSourceHanSansCN', file: 'SourceHanSansCN-Regular.otf', boldFile: 'SourceHanSansCN-Bold.otf', scope: 'interface', license: 'LICENSE.txt' } })
fs.writeFileSync(path.join(output, 'fonts.json'), JSON.stringify(fonts)); console.log('Prepared '+fonts.length+' original licensed font inputs')
