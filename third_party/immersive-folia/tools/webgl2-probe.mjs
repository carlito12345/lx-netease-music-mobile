// PixiJS（MIT）探测入口：https://github.com/pixijs/pixijs/blob/v8.22.0/src/utils/browser/isWebGLSupported.ts
// 车机 WebView 可提供 WebGL2，同时拒绝创建 WebGL1 上下文。
export function webgl2Probe(code, id) {
  id = id.replaceAll('\\', '/');
  if (/\/pixi\.js\/lib\/environment-browser\/BrowserAdapter\.m?js$/.test(id)) {
    return { code: code.replace('() => WebGLRenderingContext', '() => globalThis.WebGLRenderingContext'), map: null };
  }
  const legacyContext = 'gl instanceof DOMAdapter.get().getWebGLRenderingContext()';
  if (/\/pixi\.js\/lib\/rendering\/renderers\/gl\/.*\.m?js$/.test(id) && code.includes(legacyContext)) {
    return { code: code.replaceAll(legacyContext, '(typeof DOMAdapter.get().getWebGLRenderingContext() === "function" && ' + legacyContext + ')'), map: null };
  }
  if (/\/pixi\.js\/lib\/rendering\/renderers\/autoDetectRenderer\.m?js$/.test(id)) {
    const probe = 'rendererType === "webgl" && isWebGLSupported(';
    if (!code.includes(probe)) throw new Error('Pixi renderer selection changed');
    return { code: code.replace(probe, 'rendererType === "webgl" && (options.context || isWebGLSupported(').replace(
      'options.failIfMajorPerformanceCaveat ?? AbstractRenderer.defaultOptions.failIfMajorPerformanceCaveat\n    ))',
      'options.failIfMajorPerformanceCaveat ?? AbstractRenderer.defaultOptions.failIfMajorPerformanceCaveat\n    )))'), map: null };
  }
  if (!/\/pixi\.js\/lib\/utils\/browser\/isWebGLSupported\.m?js$/.test(id)) return null;
  const probe = 'canvas.getContext("webgl", contextOptions)';
  if (!code.includes(probe)) throw new Error('Pixi WebGL probe changed');
  return { code: code.replace('DOMAdapter.get().createCanvas()', 'DOMAdapter.get().createCanvas(1, 1)')
    .replace('if (!DOMAdapter.get().getWebGLRenderingContext())', 'if (!DOMAdapter.get().getWebGLRenderingContext() && !globalThis.WebGL2RenderingContext)')
    .replace(probe, 'canvas.getContext("webgl2", contextOptions) || ' + probe), map: null };
}
