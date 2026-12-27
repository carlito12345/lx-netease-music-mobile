// Generate a private Android check from the exact production validator, without an APK rebuild.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { readKeys, verified, unpack } from './lxpack.mjs'
const [root, secret, output] = process.argv.slice(2)
if (!output) throw new Error('Usage: descriptor-probe.mjs ENCRYPTED_PACKS PRIVATE_KEYS PRIVATE_OUTPUT')
const keys = readKeys(secret), catalog = verified(JSON.parse(fs.readFileSync(path.join(root, 'catalog-v1.json'))), keys.publicKey)
const hostVersion = JSON.parse(fs.readFileSync('package.json', 'utf8')).versionCode
const valid = catalog.plugins.filter(item => !process.argv.includes('--features-only') || ['lyrics', 'visual', 'equalizer'].includes(item.kind)).map(item => {
  const data = unpack(fs.readFileSync(path.join(root, item.filename)), keys, hostVersion)
  return { id: item.id, kind: item.kind, descriptor: JSON.parse(data.files.get('plugin.json')), files: [...data.files.keys()] }
})
const invalid = []
function reject(id, name, mutate) { const entry = JSON.parse(JSON.stringify(valid.find(item => item.id === id))); if (!entry) throw new Error(id); mutate(entry); invalid.push({ name, ...entry }) }
reject('equalizer.graphic', 'feature mismatch', entry => { entry.descriptor.feature = 'equalizer.other' })
reject('equalizer.graphic', 'missing EQ entry', entry => { delete entry.descriptor.presets; delete entry.descriptor.runtime })
reject('equalizer.graphic', 'wrong SDK', entry => { entry.descriptor.runtime.api = 2 })
reject('equalizer.graphic', 'missing runtime file', entry => { entry.files = entry.files.filter(name => name !== 'runtime.js') })
reject('equalizer.graphic', 'out of range preset', entry => { entry.descriptor.presets = [{ name: 'invalid', gains: '99,0,0,0,0,0,0,0,0,0' }] })
reject('lyrics.flow', 'missing lyric palette', entry => { entry.descriptor.palettes = {} })
reject('lyrics.flow', 'multiple lyric styles', entry => { entry.descriptor.palettes.depth = entry.descriptor.palettes.flow })
reject('lyrics.flow', 'invalid palette color', entry => { entry.descriptor.palettes.flow.gold = '#invalid' })
reject('lyrics.ink-glow', 'unknown lyric capability', entry => { entry.descriptor.capability = 'unknown' })
reject('lyrics.ripple.chrome', 'wrong ripple material', entry => { entry.descriptor.materialPalettes = { gradient: entry.descriptor.palettes.ripple } })
reject('equalizer.graphic', 'wrong descriptor kind', entry => { entry.descriptor.kind = 'visual' })
reject('visual.mineradio.planet', 'invalid external lyric color', entry => { entry.descriptor.palettes.flow.gold = '#invalid' })
reject('visual.mineradio.planet', 'external palette must be an object', entry => { entry.descriptor.palettes = [{ id: 'flow', name: 'wrong type', colors: ['#000000', '#ffffff'] }] })
reject('visual.mineradio.planet', 'missing external HTML', entry => { entry.files = entry.files.filter(name => name !== 'index.html') })
reject('visual.lyric-prism', 'gradient palette must be an array', entry => { entry.descriptor.palettes = { flow: {} } })
const production = fs.readFileSync('android/app/src/main/java/com/lxnetease/music/mobile/plugins/PluginStore.java', 'utf8')
const body = production.slice(production.indexOf('  private static void palette('), production.indexOf('  private static byte[] decode('))
if (!body.includes('validateDescriptor(') || body.includes('BuildConfig')) throw new Error('Unexpected descriptor boundary')
const sourceSha256 = crypto.createHash('sha256').update(body).digest('hex')
const java = `import org.json.*;import java.io.*;import java.nio.file.*;import java.nio.charset.StandardCharsets;import java.util.*;
public final class DescriptorProbe {
 static final int SDK=1;static IOException invalid(String message){return new IOException(message);}
${body}
 static void validate(JSONObject item)throws Exception {Set<String> files=new HashSet<>();JSONArray paths=item.getJSONArray("files");for(int i=0;i<paths.length();i++)files.add(paths.getString(i));validateDescriptor(item.getJSONObject("descriptor"),item.getString("kind"),item.getString("id"),files);}
 public static void main(String[] args){try{
  if(!"1".equals(Class.forName("android.os.SystemProperties").getMethod("get",String.class).invoke(null,"ro.kernel.qemu")))throw new AssertionError("Owned emulator required");
  if(!args[0].startsWith("/data/local/tmp/lx-plugin62-"))throw new AssertionError("Private fixture path required");
  JSONObject data=new JSONObject(new String(Files.readAllBytes(Paths.get(args[0])),StandardCharsets.UTF_8));JSONArray valid=data.getJSONArray("valid"),bad=data.getJSONArray("invalid");
  for(int i=0;i<valid.length();i++){JSONObject item=valid.getJSONObject(i);try{validate(item);}catch(Exception error){throw new IOException("Valid independent package rejected: "+item.getString("id"),error);}}
  for(int i=0;i<bad.length();i++){JSONObject item=bad.getJSONObject(i);boolean rejected=false;try{validate(item);}catch(Exception expected){rejected=true;}if(!rejected)throw new AssertionError("Invalid descriptor accepted: "+item.getString("name"));}
  System.out.println(new JSONObject().put("validIndependentPackages",valid.length()).put("rejectedInvalidDescriptors",bad.length()).put("productionBodySha256","${sourceSha256}").put("realAndroidJson",true).toString());System.exit(0);
 }catch(Throwable error){error.printStackTrace();System.exit(1);}}
}`
fs.mkdirSync(output, { recursive: true, mode: 0o700 })
fs.writeFileSync(path.join(output, 'fixtures.json'), JSON.stringify({ valid, invalid }), { mode: 0o600 })
fs.writeFileSync(path.join(output, 'DescriptorProbe.java'), java)
console.log('Generated Android probe for', valid.length, 'real descriptors and', invalid.length, 'invalid cases; publisher key remains private')
