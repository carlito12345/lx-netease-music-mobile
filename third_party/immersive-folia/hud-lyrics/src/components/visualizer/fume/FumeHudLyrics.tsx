import React, {useLayoutEffect, useRef, useState} from 'react';
import {DEFAULT_FUME_TUNING} from '../../../types';
import type {VisualizerSharedProps} from '../definition';
import {useFirstFrameDrawn} from '../styleTransition/firstFrame';
import {layoutFumeHudBlock} from './fumeArticleLayout';
import {buildCanvasFont, drawFumeLiveBlock} from './fumeCanvasText';
import {resolveFumeBlockTiming, resolveFumeGlowBases} from './fumeBlockFrame';

export default function FumeHudLyrics(props: VisualizerSharedProps) {
    const {lines, currentLineIndex, currentTime, theme, hudLyricsRows, fumeTuning, lyricsFontScale = 1} = props;
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const firstFrame = useFirstFrameDrawn();
    const [viewport, setViewport] = useState({width: 0, height: 0});
    useLayoutEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const observer = new ResizeObserver(([{contentRect: {width, height}}]) => setViewport({width, height}));
        observer.observe(canvas);
        return () => observer.disconnect();
    }, []);
    useLayoutEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || !viewport.width || !viewport.height || props.showText === false) return;
        const context = canvas.getContext('2d');
        const current = lines[currentLineIndex];
        if (!context || !current?.fullText.trim()) return;
        const rows = hudLyricsRows === 3 ? 3 : 1;
        const indices = rows === 3 ? [currentLineIndex - 1, currentLineIndex, currentLineIndex + 1] : [currentLineIndex];
        const tuning = fumeTuning ?? DEFAULT_FUME_TUNING;
        const ratio = Math.min(devicePixelRatio, 2);
        canvas.width = Math.ceil(viewport.width * ratio);
        canvas.height = Math.ceil(viewport.height * ratio);
        const rowHeight = viewport.height / rows;
        const blocks = indices.map((index, position) => {
            const line = lines[index];
            if (!line?.fullText.trim()) return null;
            const block = layoutFumeHudBlock(line, viewport, theme, lyricsFontScale, tuning);
            if (!block) return null;
            const isCurrent = index === currentLineIndex;
            context.font = buildCanvasFont(block, theme);
            const firstLine = block.renderLines[0];
            const center = block.renderLines.length === 1 && firstLine
                ? firstLine.left + context.measureText(line.fullText).width / 2 : block.width / 2;
            const scale = Math.min(viewport.width * .73 / block.width, rowHeight * (isCurrent ? .61 : .55) / block.height,
                isCurrent ? .84 : .73);
            return {block, scale, center, isCurrent, y: (position + .5) * rowHeight, next: lines[index + 1]?.startTime ?? null};
        }).filter(row => row != null);
        const glowIntensity = tuning.glowIntensity;
        const glow = resolveFumeGlowBases(theme.animationIntensity, glowIntensity);
        const draw = (time: number) => {
            context.setTransform(ratio, 0, 0, ratio, 0, 0);
            context.clearRect(0, 0, viewport.width, viewport.height);
            for (const {block, scale, center, isCurrent, y, next} of blocks) {
                const timing = resolveFumeBlockTiming(block, time, next, tuning.textHoldRatio);
                context.save();
                context.translate(viewport.width / 2, y);
                context.scale(scale, scale);
                context.translate(-block.x - center, -block.y - block.height / 2);
                context.globalAlpha = isCurrent ? 1 : .73;
                drawFumeLiveBlock(context, block, isCurrent ? timing : {...timing, waitingOpacity: .63},
                    {time, theme, glowIntensity, ...glow, showPrintStamp: false});
                context.restore();
            }
            if (blocks.some(row => row.isCurrent)) {
                canvas.dataset.fumeHudFrame = String(currentLineIndex);
                firstFrame();
            }
        };
        draw(currentTime.get());
        const unsubscribe = currentTime.on('change', draw);
        return () => {
            unsubscribe();
            delete canvas.dataset.fumeHudFrame;
        };
    }, [lines, currentLineIndex, currentTime, theme, hudLyricsRows, fumeTuning, lyricsFontScale, viewport, firstFrame, props.showText]);
    return <>
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden="true"/>
        <span className="sr-only" data-hud-lyric="current">{lines[currentLineIndex]?.fullText}</span>
        {hudLyricsRows === 3 && <div className="sr-only" aria-hidden="true">
            <span data-hud-lyric="previous">{lines[currentLineIndex - 1]?.fullText}</span>
            <span data-hud-lyric="next">{lines[currentLineIndex + 1]?.fullText}</span>
        </div>}
    </>;
}
