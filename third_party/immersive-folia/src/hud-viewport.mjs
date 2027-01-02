
export function foliaHudViewport(area, width, height) {
    if (!area || ![area.x, area.y, area.width, area.height, width, height].every(Number.isFinite) ||
        area.width <= 0 || area.height <= 0 || width <= 0 || height <= 0) return null;
    const left = Math.max(0, area.x);
    const top = Math.max(0, area.y);
    const visibleWidth = Math.min(width, area.x + area.width) - left;
    const visibleHeight = Math.min(height, area.y + area.height) - top;
    if (visibleWidth <= 0 || visibleHeight <= 0) return null;
    const scale = Math.min(visibleWidth / width, visibleHeight / height);
    return {
        position: 'absolute',
        width,
        height,
        left: left + (visibleWidth - width * scale) / 2,
        top: top + (visibleHeight - height * scale) / 2,
        transform: `scale(${scale})`,
        transformOrigin: 'top left',
        pointerEvents: 'none',
    };
}
