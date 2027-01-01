import React, {useEffect, useMemo, useRef} from 'react';
import type {VisualizerSharedProps} from '../definition';
import {loadPixi} from '../pixi/loadPixi';
import {useFirstFrameDrawn} from '../styleTransition/firstFrame';
import {keywordColorOf, resolveHanabiPalette} from './color';
import {compileHanabiProgram} from './hanabiProgram';
import {resolveShotProfile} from './program';
import {createHanabiText} from './text/lyricText';
import {DEFAULT_HANABI_TUNING, type HanabiTextView} from './types';

export default function HanabiHudLyrics(props: VisualizerSharedProps) {
    const {lines, seed, currentLineIndex, hudLyricsRows, currentTime} = props;
    const host = useRef<HTMLDivElement>(null);
    const firstFrame = useFirstFrameDrawn();
    const shotsByLine = useMemo(() => {
        const shots = new Map<number, ReturnType<typeof compileHanabiProgram>['paragraphs'][number]['shots'][number]>();
        for (const paragraph of compileHanabiProgram(lines, seed).paragraphs) {
            for (const shot of paragraph.shots) for (const slice of shot.slices) {
                if (!shots.has(slice.lineIndex)) shots.set(slice.lineIndex, shot);
            }
        }
        return shots;
    }, [lines, seed]);
    const state = useRef({props, shotsByLine});
    state.current = {props, shotsByLine};
    const refresh = useRef<(() => void) | null>(null);
    useEffect(() => {
        refresh.current?.();
    }, [currentLineIndex, hudLyricsRows, shotsByLine, props.theme, props.showText, props.hanabiTuning]);

    useEffect(() => {
        const element = host.current;
        if (!element) return;
        let running = true;
        let dispose = () => {};
        void (async () => {
            const pixi = await loadPixi();
            if (!running) return;
            const app = new pixi.Application();
            await app.init({width: 1, height: 1, backgroundAlpha: 0, preference: 'webgl', autoStart: false,
                resolution: Math.min(devicePixelRatio, 2), autoDensity: true});
            if (!running) {
                app.destroy({removeView: true});
                return;
            }
            element.appendChild(app.canvas);
            app.canvas.style.cssText = 'display:block;width:100%;height:100%';
            let rows: {text: HanabiTextView; previewTime: number | null}[] = [];
            const clear = () => {
                for (const {text} of rows) {
                    app.stage.removeChild(text.view);
                    text.destroy();
                }
                rows = [];
                delete app.canvas.dataset.hanabiHudFrame;
            };
            const paint = (time: number) => {
                for (const {text, previewTime} of rows) text.update(previewTime ?? time);
                app.renderer.render(app.stage);
                const current = state.current.props;
                if (rows.some(row => row.previewTime == null) && current.currentLineIndex >= 0) {
                    app.canvas.dataset.hanabiHudFrame = String(current.currentLineIndex);
                    firstFrame();
                }
            };
            const layout = () => {
                clear();
                const width = element.clientWidth;
                const height = element.clientHeight;
                const {props: input, shotsByLine: currentShots} = state.current;
                const {theme, currentLineIndex: active} = input;
                const tuning = input.hanabiTuning ?? DEFAULT_HANABI_TUNING;
                if (!width || !height) return;
                app.renderer.resize(width, height);
                const count = input.hudLyricsRows === 3 ? 3 : 1;
                const indices = count === 3 ? [active - 1, active, active + 1] : [active];
                const rowHeight = height / count;
                if (input.showText !== false && active >= 0) indices.forEach((index, position) => {
                    const line = input.lines[index];
                    if (!line?.fullText.trim()) return;
                    const shot = currentShots.get(index);
                    if (!shot) return;
                    const profile = resolveShotProfile(shot);
                    const primary = index === active;
                    const text = createHanabiText({
                        pixi, line, theme, width, height, resolution: app.renderer.resolution,
                        regionWidth: width * .85, regionHeight: rowHeight * .80,
                        spec: {...profile.text, heroSize: profile.text.heroSize * (input.lyricsFontScale ?? 1)},
                        palette: resolveHanabiPalette(profile.palette, theme, tuning.colorMode),
                        seed: String(input.seed) + ':' + shot.id,
                        enterAt: line.startTime - .40, exitAt: line.endTime, exitDuration: .26,
                        motion: tuning.textMotion, blockOpacity: 0, keywordColor: keywordColorOf(theme),
                    });
                    text.prepare();
                    text.blocks.visible = false;
                    const size = text.bounds;
                    const scale = Math.min(1, width * .84 / Math.max(1, size.width),
                        rowHeight * (primary ? .78 : .57) / Math.max(1, size.height));
                    text.view.pivot.set(size.x + size.width / 2, size.y + size.height / 2);
                    text.view.position.set(width / 2, rowHeight * (position + .5));
                    text.view.scale.set(scale);
                    text.view.alpha = primary ? 1 : .70;
                    app.stage.addChild(text.view);
                    rows.push({text, previewTime: primary ? null : line.startTime});
                });
                paint(currentTime.get());
            };
            const observer = new ResizeObserver(layout);
            observer.observe(element);
            const unsubscribe = currentTime.on('change', paint);
            refresh.current = layout;
            dispose = () => {
                observer.disconnect();
                unsubscribe();
                clear();
                app.destroy({removeView: true}, {children: true});
            };
            layout();
        })().catch(error => {
            if (running) {
                dispose();
                dispose = () => {};
                refresh.current = null;
                console.warn('[Hanabi HUD] transparent renderer unavailable', error);
            }
        });
        return () => {
            running = false;
            refresh.current = null;
            dispose();
        };
    }, [currentTime, firstFrame]);

    return <>
        <div className="absolute inset-0" ref={host} aria-hidden="true"/>
        <span className="sr-only" data-hud-lyric="current">{lines[currentLineIndex]?.fullText}</span>
        {hudLyricsRows === 3 && <div className="sr-only" aria-hidden="true">
            <span data-hud-lyric="previous">{lines[currentLineIndex - 1]?.fullText}</span>
            <span data-hud-lyric="next">{lines[currentLineIndex + 1]?.fullText}</span>
        </div>}
    </>;
}
