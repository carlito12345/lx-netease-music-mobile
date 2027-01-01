import React, {useEffect, useRef} from 'react';
import type {Application, Container} from 'pixi.js';
import type {VisualizerSharedProps} from './definition';
import {loadPixi} from './pixi/loadPixi';
import {useFirstFrameDrawn} from './styleTransition/firstFrame';

export interface HudPixiContext {
    pixi: typeof import('pixi.js');
    app: Application;
    host: HTMLDivElement;
    width: number;
    height: number;
    lyric: VisualizerSharedProps;
}

export interface HudPixiShot {
    display: Container;
    update: (time: number) => void;
    destroy: () => void;
}

export type HudPixiBuilder = (context: HudPixiContext, index: number) => HudPixiShot | null;

export function HudPixiLyrics({lyric, mode, build}: {
    lyric: VisualizerSharedProps;
    mode: 'sonnet' | 'tempera';
    build: HudPixiBuilder;
}) {
    const host = useRef<HTMLDivElement>(null);
    const latest = useRef({lyric, build});
    latest.current = {lyric, build};
    const refresh = useRef<(() => void) | null>(null);
    const firstFrame = useFirstFrameDrawn();
    const {lines, currentLineIndex, hudLyricsRows, currentTime, theme} = lyric;
    useEffect(() => {
        refresh.current?.();
    }, [build, lines, currentLineIndex, hudLyricsRows, theme, lyric.showText, lyric.lyricsFontScale]);

    useEffect(() => {
        const element = host.current;
        if (!element) return;
        let alive = true;
        let release = () => {};
        void (async () => {
            const pixi = await loadPixi();
            if (!alive) return;
            const app = new pixi.Application();
            await app.init({width: 1, height: 1, backgroundAlpha: 0, preference: 'webgl',
                autoStart: false, autoDensity: true, resolution: Math.min(devicePixelRatio, 2)});
            if (!alive) { app.destroy({removeView: true}); return; }
            element.appendChild(app.canvas);
            app.canvas.style.cssText = 'width:100%;height:100%;display:block';
            const rows: {shot: HudPixiShot; still: number | null; wrapper: Container}[] = [];
            const clear = () => {
                for (const {shot, wrapper} of rows.splice(0)) {
                    wrapper.removeChild(shot.display);
                    shot.destroy();
                    wrapper.destroy();
                }
                delete app.canvas.dataset.hudPixiFrame;
            };
            const paint = (time: number) => {
                for (const {shot, still} of rows) shot.update(still ?? time);
                app.renderer.render(app.stage);
                if (!rows.some(row => row.still == null)) return;
                app.canvas.dataset.hudPixiFrame = mode + ':' + latest.current.lyric.currentLineIndex;
                firstFrame();
            };
            const layout = () => {
                clear();
                const width = element.clientWidth;
                const height = element.clientHeight;
                if (!width || !height) return;
                app.renderer.resize(width, height);
                const {lyric: input, build: makeShot} = latest.current;
                const active = input.currentLineIndex;
                const count = input.hudLyricsRows === 3 ? 3 : 1;
                const indices = count === 3 ? [active - 1, active, active + 1] : [active];
                if (input.showText !== false && active >= 0) indices.forEach((index, row) => {
                    const line = input.lines[index];
                    if (!line?.fullText.trim()) return;
                    const primary = index === active;
                    const shot = makeShot({pixi, app, host: element, width, height, lyric: input}, index);
                    if (!shot) return;
                    const still = primary ? null : line.endTime;
                    shot.update(still ?? currentTime.get());
                    const bounds = shot.display.getLocalBounds();
                    const wrapper = new pixi.Container();
                    wrapper.addChild(shot.display);
                    const centerX = Number.isFinite(bounds.x) ? bounds.x + bounds.width / 2 : width / 2;
                    const centerY = Number.isFinite(bounds.y) ? bounds.y + bounds.height / 2 : height / 2;
                    const ratio = Math.min(1, width * .84 / Math.max(1, bounds.width),
                        height / count * (primary ? .76 : .61) / Math.max(1, bounds.height));
                    wrapper.pivot.set(centerX, centerY);
                    wrapper.position.set(width / 2, height / count * (row + .5));
                    wrapper.scale.set(ratio);
                    wrapper.alpha = primary ? 1 : .73;
                    app.stage.addChild(wrapper);
                    rows.push({wrapper, shot, still});
                });
                paint(currentTime.get());
            };
            const observer = new ResizeObserver(layout);
            observer.observe(element);
            const unsubscribe = currentTime.on('change', paint);
            refresh.current = layout;
            release = () => {
                unsubscribe();
                observer.disconnect();
                clear();
                app.destroy({removeView: true}, {children: true});
            };
            layout();
        })().catch(error => {
            if (!alive) return;
            release();
            release = () => {};
            refresh.current = null;
            console.warn('HUD lyric renderer unavailable', mode, error);
        });
        return () => {
            alive = false;
            refresh.current = null;
            release();
        };
    }, [currentTime, firstFrame, mode]);

    return <>
        <div ref={host} className="absolute inset-0" aria-hidden="true"/>
        <span className="sr-only" data-hud-lyric="current">{lines[currentLineIndex]?.fullText}</span>
        {hudLyricsRows === 3 && <div className="sr-only" aria-hidden="true">
            <span data-hud-lyric="previous">{lines[currentLineIndex - 1]?.fullText}</span>
            <span data-hud-lyric="next">{lines[currentLineIndex + 1]?.fullText}</span>
        </div>}
    </>;
}
