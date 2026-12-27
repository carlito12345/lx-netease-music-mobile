"""内置加密歌词与 EQ，其他功能资源保持按需下载。"""
import base64
import hashlib
import json
import os
import sys
import zipfile
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding

with zipfile.ZipFile(sys.argv[1]) as apk:
    names = apk.namelist()
    assert not any(name.startswith('assets/immersive/effects/') for name in names), 'External engine bundled in skeleton'
    assert not any(name.startswith(('assets/wallpaper/', 'assets/slideshow/')) for name in names), 'Retired visual resources bundled in skeleton'
    fonts = {name.rsplit('/', 1)[-1] for name in names if name.startswith('assets/fonts/')}
    assert fonts == {'MaterialIcons.ttf', 'icomoon.ttf'}, 'Only UI icon fonts belong in the skeleton'
    assert not any(name.endswith(('.lxsource', '/libmsc.so', '/Msc.jar')) or name.endswith('.lxpack') and not name.startswith('assets/plugins/builtin/') for name in names), 'Unexpected package or removed voice SDK bundled'
    bundled = {name: apk.read(name) for name in names if name.startswith('assets/plugins/builtin/') and not name.endswith('/')}
    native = [entry for entry in apk.infolist() if entry.filename.startswith('lib/') and entry.filename.endswith('.so')]
    assert native and all(entry.compress_type == zipfile.ZIP_DEFLATED for entry in native), 'Native libraries must use APK download compression'
    if 'assets/lx-protected/payload.bin' not in names:
        assert all(entry.compress_type == zipfile.ZIP_DEFLATED for entry in apk.infolist() if entry.filename.endswith('.dex')), 'Compatibility DEX must be compressed'
    if '--debug' not in sys.argv:
        assert os.path.getsize(sys.argv[1]) < 36 * 1024 * 1024, 'Skeleton APK exceeds its 36 MiB budget'
    envelope = json.loads(apk.read('assets/plugins/catalog-v1.json'))
payload = base64.b64decode(envelope['payload'], validate=True)
key = serialization.load_der_public_key(base64.b64decode(os.environ['LX_PLUGIN_PUBLIC_KEY'], validate=True))
key.verify(base64.b64decode(envelope['signature'], validate=True), payload, padding.PKCS1v15(), hashes.SHA256())
catalog = json.loads(payload)
assert catalog['sdk'] == 1 and 0 < len(catalog['plugins']) <= 4096
entries = {item['id']: item for item in catalog['plugins']}
assert len(entries) == len(catalog['plugins']) and 'visual.folia' not in entries
retired = {'lyrics.stages', 'visual.player', 'visual.atmosphere', 'visual.mineradio', 'equalizer.studio', 'theme.classic'}
assert catalog.get('granularity') == 'one-function' and not retired.intersection(entries)
assert all(name in entries for name in ['lyrics.flow', 'lyrics.depth', 'visual.cover-ring', 'visual.particle-lyrics', 'visual.recommendation-wall', 'equalizer.graphic', 'equalizer.parametric'])
expected = {'assets/plugins/builtin/'+p['id']+'-'+str(p['version'])+'.lxpack': p for p in entries.values() if p['kind'] in ['lyrics', 'equalizer']}
assert bundled.keys() == expected.keys(), 'All and only lyric/EQ packages must be bundled'
for name, contents in bundled.items():
    assert contents.startswith(b'LXPACK1\n') and len(contents) == expected[name]['bytes'] and hashlib.sha256(contents).hexdigest() == expected[name]['sha256'], 'Bundled package differs from signed catalog'
print('PASS APK: encrypted built-in lyrics/EQ; remaining optional assets external; compressed native code; original signed SDK 1 packages')
