// 运行：node scripts/android/check-native-settings.cjs
const fs = require('fs'), path = require('path'), vm = require('vm'), ts = require('typescript'), React = require('react');
const overlay = process.env.LX_SOURCE_REVIEW_OVERLAY ? JSON.parse(fs.readFileSync(process.env.LX_SOURCE_REVIEW_OVERLAY, 'utf8')) : {};
const filename = path.resolve('src/screens/Home/Auralis/NativeSettingsList.tsx');
const source = overlay[filename] ?? fs.readFileSync(filename, 'utf8');
const listeners = new Set(), cleanup = [], changes = [];
const setting = { 'ui.keepAwake': false, 'ui.font': 'system' };
let chosen = 0;
const Group = () => {}, Toggle = () => {}, Choice = () => {}, Font = () => {};
const modules = {
  react: { ...React, useRef: value => ({ current: value }), useState: value => [value, () => {}], useEffect: run => { cleanup.push(run()); } },
  'react-native': { Platform: { OS: 'android' }, ScrollView: 'ScrollView', NativeModules: { NativeImmersiveLyrics: {} },
    requireNativeComponent: name => name,
    NativeEventEmitter: class { addListener(_, run) { listeners.add(run); return { remove: () => listeners.delete(run) }; } } },
  '@/store/setting/hook': { useSetting: () => setting },
  '@/core/common': { updateSetting: value => { changes.push(value); } },
  '@/theme/auralis': { useAuralis: () => ({ miniClearance: 132, radius: 22 }) },
  '@/components/common/NativeGallery': { useNativePalette: () => ({ interfaceFamily: 'sans-serif' }) },
  '@/components/common/InterfaceFontControl': { __esModule: true, default: Font },
};
const code = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
const moduleValue = { exports: {} };
vm.runInNewContext('(function(require,module,exports){' + code + '\n})', {})(name => modules[name] ?? require(name), moduleValue, moduleValue.exports);
const types = { group: Group, toggle: Toggle, choice: Choice, font: Font };
const children = React.createElement(Group, { title: '显示', detail: '外观和屏幕' },
  React.createElement(Toggle, { setting: 'ui.keepAwake', title: '保持常亮' }),
  false,
  React.createElement(Choice, { label: '打开音质', onPress: () => { chosen++; } }),
  React.createElement(Font));
const outer = moduleValue.exports.default({ children, types });
const result = outer.type(outer.props);
const list = React.Children.toArray(result.props.children).find(item => item.type === 'LXNativeSettings');
const payload = JSON.parse(list.props.configuration), rows = payload.rows.filter(row => row.kind === 'row');
if (rows.length !== 3 || rows[0].checked !== false || rows[0].edge !== 'first' || rows[2].edge !== 'last') throw Error('Settings groups lost their order or switch state');
function press(row, checked, request = payload.request) {
  for (const run of listeners) run({ action: 'settingsAction', value: JSON.stringify({ request, id: row.id, checked }) });
}
press(rows[0], true, 'another-window');
if (changes.length) throw Error('An inactive window received a setting action');
press(rows[0], true); press(rows[1]);
if (changes.length !== 1 || changes[0]['ui.keepAwake'] !== true || chosen !== 1) throw Error('Settings action did not reach its original callback exactly once');
cleanup.forEach(run => run?.());
if (listeners.size) throw Error('Settings listener remained after leaving the page');
console.log('Native settings: groups, switch, action routing and listener cleanup passed.');
