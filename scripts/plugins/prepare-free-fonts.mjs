import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url), json5 = require('json5')
const [directory, output] = process.argv.slice(2)
const tree = JSON.parse(fs.readFileSync(path.join(directory, 'tree.json'))), source = fs.readFileSync(path.join(directory, 'js/data.js'), 'utf8')
const start = source.indexOf('var fontsMap ='), map = json5.parse(source.slice(source.indexOf('{', start), source.lastIndexOf('}') + 1))
const normalize = value => value.normalize('NFKC').toLowerCase().replace(/[\s_.（）()\-/]/g, '')
const catalog = Object.values(map)
const files = tree.tree.filter(item => item.type === 'blob' && /\.(ttf|otf)$/i.test(item.path))
const fonts = files.map(item => {
  const name = path.basename(item.path).replace(/\.(ttf|otf)$/i, ''), full = normalize(item.path)
  const matches = catalog.filter(font => full.includes(normalize(font.name)) || decodeURIComponent(font.download || '').includes(item.path))
    .sort((a, b) => b.name.length - a.name.length)
  const metadata = matches[0], id = 'font.ff.' + createHash('sha256').update(item.path).digest('hex').slice(0, 20)
  const file = /\.otf$/i.test(item.path) ? 'font.otf' : 'font.ttf'
  const url = 'https://raw.githubusercontent.com/wordshub/free-font/' + tree.sha + '/' + item.path.split('/').map(encodeURIComponent).join('/')
  return { id, name, directory: path.join(output, id), originalPath: item.path, gitSha: item.sha, bytes: item.size, url,
    descriptor: { sdk: 1, kind: 'font', family: 'LXFF_' + id.slice(-20), file, license: 'LICENSE.txt', name,
      licenseLabel: metadata?.license ?? '原库说明', sourceUrl: metadata?.source ?? 'https://github.com/wordshub/free-font', requiresAuthorization: metadata?.auth ?? false,
      category: metadata?.type ?? '', sourcePath: item.path, origin: { repository: 'https://github.com/wordshub/free-font', commit: tree.sha, gitBlob: item.sha } } }
})
fs.mkdirSync(output, { recursive: true, mode: 0o700 })
fs.writeFileSync(path.join(output, 'free-fonts.json'), JSON.stringify({ source: 'https://github.com/wordshub/free-font', commit: tree.sha, directoryEntries: catalog.length, files: fonts }))
console.log('Prepared complete directory: '+catalog.length+' entries, '+fonts.length+' font files')
