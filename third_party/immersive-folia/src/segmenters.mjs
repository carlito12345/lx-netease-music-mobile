const instances=new Map();

// 原版文字工具共用默认语言的分词器，避免旧 WebView 重复匹配语言。
export function getDefaultSegmenter(granularity){
 let value=instances.get(granularity);
 if(!value){
  value=new Intl.Segmenter(undefined,{granularity,localeMatcher:'lookup'});
  instances.set(granularity,value);
 }
 return value;
}
