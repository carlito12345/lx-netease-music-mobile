// 运行：node scripts/android/check-native-song-list.cjs
module.exports = async function run() {
  const fs = require('fs'), path = require('path'), vm = require('vm'), ts = require('typescript'), React = require('react');
  const overlay = process.env.LX_SOURCE_REVIEW_OVERLAY ? JSON.parse(fs.readFileSync(process.env.LX_SOURCE_REVIEW_OVERLAY, 'utf8')) : {};
  const filename = path.resolve('src/components/common/NativeSongList.tsx'), source = overlay[filename] ?? fs.readFileSync(filename, 'utf8');
  const listeners = new Set(), subscriptions = new Set(), cleanup = [], writes = [], played = [], queries = [], moves = [];
  const signal = { on: (name, run) => subscriptions.add(run), off: (name, run) => subscriptions.delete(run) };
  const modules = {
    react: { ...React, useRef: value => ({ current: value }), useMemo: run => run(),
      useState: initial => { let value = initial; return [value, next => { value = typeof next === 'function' ? next(value) : next; if (typeof value === 'string' && value.includes('"serial"')) moves.push(JSON.parse(value)); }]; },
      useEffect: run => cleanup.push(run()), useImperativeHandle: (ref, make) => { if (ref) ref.current = make(); } },
    'react-native': { NativeModules: { NativeImmersiveLyrics: {} }, requireNativeComponent: name => name,
      NativeEventEmitter: class { addListener(_, run) { listeners.add(run); return { remove: () => listeners.delete(run) }; } } },
    './NativeGallery': { useNativePalette: () => ({ text: -1, motion: true }) },
    '@/core/list': { getListMusics: async () => [], addListMusics: async (id, songs) => writes.push(songs[0].id), removeListMusics: async () => {} },
    '@/config/constant': { LIST_IDS: { LOVE: 'love' } },
    '@/store/setting/state': { __esModule: true, default: { setting: { 'list.addMusicLocationType': 'top' } } },
    '@/store/user/state': { __esModule: true, default: { wy_liked_song_ids: new Set() } },
    '@/components/OnlineList/listAction': { handleLikeMusic: async () => {} },
    '@/screens/Home/Auralis/sources': { getRemoteTrackLabel: () => undefined, SOURCE_NAMES: { wy: '网易云', local: '本地' } },
    '@/utils/tools': { toast: () => {} },
  };
  const code = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
  const output = { exports: {} };
  vm.runInNewContext('(function(require,module,exports){' + code + '\n})', { global: { app_event: signal, state_event: signal } })(name => modules[name] ?? require(name), output, output.exports);
  const songs = [{ id: 'one', source: 'wy', name: 'One', singer: 'A', meta: { songId: 1, picUrl: '/covers/one.jpg', _qualitys: { flac: {} } } },
    { id: 'two', source: 'local', name: 'Two', singer: 'B', meta: { albumName: 'Album' } }];
  const ref = { current: null };
  const rendered = output.exports.default.render({ items: songs, listId: 'library', favoriteMode: 'local', selected: [], onPress: (song, index) => played.push([song.id, index]), onQuery: value => queries.push(value) }, ref);
  const payload = JSON.parse(rendered.props.configuration), rows = JSON.parse(rendered.props.rows);
  if (rows[0].cover !== 'file:///covers/one.jpg' || rows[0].quality !== 'SQ' || !rows[1].favorite) throw Error('Song information or local cover was lost');
  function send(value, request = payload.request) { for (const run of listeners) run({ action: 'songListAction', value: JSON.stringify({ request, ...value }) }); }
  send({ action: 'play', id: 'two', index: 0 }, 'another-window');
  send({ action: 'play', id: 'two', index: 0 });
  send({ action: 'query', query: '粤语' });
  if (played.length !== 1 || played[0][0] !== 'two' || played[0][1] !== 1 || queries[0] !== '粤语') throw Error('An action used a stale row or reached another window');
  send({ action: 'favorite', id: 'one', index: 0 }); send({ action: 'favorite', id: 'one', index: 0 }); send({ action: 'favorite', id: 'two', index: 1 });
  await new Promise(resolve => setImmediate(resolve));
  if (writes.length !== 2 || !writes.includes('one') || !writes.includes('two')) throw Error('Repeated taps or different-song favorites were handled incorrectly');
  ref.current.scrollToIndex({ index: 1, viewPosition: .3 }); ref.current.scrollToOffset({ offset: 80 });
  if (moves.length !== 2 || moves.some(move => move.listId !== 'library') || moves[1].serial !== 2) throw Error('Scroll commands lost their playlist or order');
  cleanup.forEach(run => run?.());
  if (listeners.size || subscriptions.size) throw Error('Song-list listeners remained after leaving');
  console.log('Native songs: data, action routing, favorites, search and listener cleanup passed.');
};
if (require.main === module) module.exports().catch(error => { console.error(error.message); process.exitCode = 1; });
