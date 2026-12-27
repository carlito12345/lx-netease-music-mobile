import assert from 'node:assert/strict';
if(process.argv.includes('--polyfill')){delete Intl.Segmenter;await import('@formatjs/intl-segmenter/polyfill.js');}
const Native=Intl.Segmenter;
let constructions=0;
Intl.Segmenter=class extends Native{constructor(...args){super(...args);constructions++;}};
try{
 const{getDefaultSegmenter}=await import('../src/segmenters.mjs');
 const samples=['光影流轉，歌詞仍然清楚。','Hello, world!','a\u0301👨‍👩‍👧‍👦','ภาษาไทย 日本語 한국어'];
 for(const granularity of ['word','grapheme','sentence']){
  const original=new Native(undefined,{granularity});
  const reused=getDefaultSegmenter(granularity);
  assert.equal(reused.resolvedOptions().locale,original.resolvedOptions().locale);
  for(let i=0;i<200;i++)assert.equal(getDefaultSegmenter(granularity),reused);
  for(const text of samples)assert.deepEqual([...reused.segment(text)],[...original.segment(text)]);
  const left=reused.segment(samples[0])[Symbol.iterator](),right=reused.segment(samples[1])[Symbol.iterator]();
  const output=[[],[]];let a,b;
  do{a=left.next();b=right.next();if(!a.done)output[0].push(a.value);if(!b.done)output[1].push(b.value);}while(!a.done||!b.done);
  assert.deepEqual(output,[[...original.segment(samples[0])],[...original.segment(samples[1])]]);
 }
 assert.equal(constructions,3);
 console.log('分词结果、默认语言及重复调用复用检查通过。');
}finally{Intl.Segmenter=Native;}
