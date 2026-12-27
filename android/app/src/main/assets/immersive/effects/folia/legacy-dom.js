/* Supply DOM and canvas operations missing from older Android WebViews. */
(() => {
  for (const prototype of [Element.prototype, DocumentFragment.prototype, Document.prototype]) {
    if (typeof prototype.replaceChildren === 'function') continue;
    Object.defineProperty(prototype, 'replaceChildren', {
      configurable: true,
      writable: true,
      value(...children) {
        const replacement = (this.ownerDocument || this).createDocumentFragment();
        replacement.append(...children);
        while (this.firstChild) this.removeChild(this.firstChild);
        this.appendChild(replacement);
      },
    });
  }

  // The bundled scenes use a single circular radius for all four corners.
  for (const name of ['CanvasRenderingContext2D', 'OffscreenCanvasRenderingContext2D', 'Path2D']) {
    const prototype = window[name]?.prototype;
    if (!prototype || typeof prototype.roundRect === 'function') continue;
    Object.defineProperty(prototype, 'roundRect', {
      configurable: true,
      writable: true,
      value(x, y, width, height, radius = 0) {
        if (width < 0) { x += width; width = -width; }
        if (height < 0) { y += height; height = -height; }
        const r = Math.max(0, Math.min(radius, width / 2, height / 2));
        const right = x + width, bottom = y + height;
        this.moveTo(x + r, y);
        this.arcTo(right, y, right, bottom, r);
        this.arcTo(right, bottom, x, bottom, r);
        this.arcTo(x, bottom, x, y, r);
        this.arcTo(x, y, right, y, r);
        this.closePath();
      },
    });
  }
})();
