import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import cascadeLayers from '@csstools/postcss-cascade-layers';

// PostCSS Cascade Layers (MIT) preserves the upstream stylesheet's cascade on older WebViews.
const stage=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../../android/app/src/main/assets/immersive/effects/mineradio');
const input=path.join(stage,'vendor/sonic-workshop/assets/index-Bhwp8mwk.css');
const output=path.join(stage,'workshop-webview.css');
const result=await postcss([cascadeLayers()]).process(await fs.readFile(input,'utf8'),{from:input,to:output,map:false});
for(const warning of result.warnings())throw new Error(warning.toString());
await fs.writeFile(output,result.css);
console.log('Mineradio Workshop stylesheet prepared for Android WebView.');
