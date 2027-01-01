import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { resolveThemeFontStack, resolveThemeFontWeight } from '../../../utils/fontStacks';
import type { VisualizerSharedProps } from '../definition';
import { useFirstFrameDrawn } from '../styleTransition/firstFrame';
import { prepareWordColorMatchers } from '../wordColoring';
import { MachiLyricScreen } from './engine/lyricScreen';
import { MachiColorBlend } from './engine/materials';
import { resolveMachiPalette } from './engine/palette';
import { createMachiMeasure } from './engine/signRaster';
import { MACHI_SCENES } from './scenes';
import { resolveMachiSceneId } from './machiTuning';
import type { MachiTuning } from './types';

type Props = VisualizerSharedProps & { machiTuning: MachiTuning; hudLyricsRows: 1 | 3 };

/** The original Machi LED shader and board layout, hosted without a street or an opaque pane. */
export function MachiHudLyrics(props: Props) {
    const { currentLineIndex, currentTime, lines, theme, machiTuning, hudLyricsRows,
        seed = 'machi', audioPower, showText = true, staticMode = false } = props;
    const host = useRef<HTMLDivElement>(null);
    const update = useRef<(() => void) | null>(null);
    const firstFrame = useFirstFrameDrawn();
    const firstFrameRef = useRef(firstFrame);
    firstFrameRef.current = firstFrame;
    const indices = useMemo(() => {
        if (currentLineIndex < 0 || !showText) return [];
        const candidates = hudLyricsRows === 1 ? [currentLineIndex]
            : [currentLineIndex - 1, currentLineIndex, currentLineIndex + 1];
        return candidates.filter(index => Boolean(lines[index]));
    }, [currentLineIndex, hudLyricsRows, lines, showText]);
    const live = useRef({ lines, indices, staticMode, currentLineIndex });
    live.current = { lines, indices, staticMode, currentLineIndex };

    useEffect(() => {
        const element = host.current;
        if (!element) return;
        const sceneId = resolveMachiSceneId(machiTuning, seed);
        const palette = resolveMachiPalette(theme, seed, MACHI_SCENES[sceneId].resolveArt);
        const font = { stack: resolveThemeFontStack(theme), weight: resolveThemeFontWeight(theme, 700) };
        const measure = createMachiMeasure(font);
        const content = { palette, font, measure, matchers: prepareWordColorMatchers(theme.wordColors),
            cardTitle: '', cardSubtitle: '' };
        const blend = new MachiColorBlend(palette);
        const scene = new THREE.Scene();
        const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, powerPreference: 'low-power' });
        renderer.setClearColor(0, 0);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
        renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';
        element.prepend(renderer.domElement);
        const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 10);
        camera.position.z = 4;
        const materials = new Set<THREE.Material>();
        const tracker = { track<T extends THREE.Material>(material: T) { materials.add(material); return material; } };
        const placements = [1, 0, -1];
        const slots = placements.map(position => {
            const screen = new MachiLyricScreen(tracker, blend, 1.8, .52, true);
            screen.setContent(content);
            const mesh = screen.createFace(new THREE.Vector3(0, position * .62, 0), 0, 'machi-hud');
            scene.add(mesh);
            return { position, screen, mesh, line: -1 };
        });
        const clearBeat = { swellAt: new Float32Array(4), swellAmp: new Float32Array(4) };
        let width = 0;
        let height = 0;
        let frame = 0;
        let prior = 0;
        let drawn = false;
        let previousLines = lines;
        const request = () => {
            if (!frame) frame = requestAnimationFrame(paint);
        };
        const paint = (now: number) => {
            frame = 0;
            if (!width || !height) return;
            const sample = live.current;
            const changedTrack = previousLines !== sample.lines;
            const playback = currentTime.get();
            for (const item of slots) {
                const index = sample.currentLineIndex - item.position;
                item.mesh.visible = sample.indices.includes(index);
                if (!item.mesh.visible) continue;
                if (changedTrack) {
                    item.screen.setContent(content);
                    item.line = -1;
                }
                if (item.line !== index) {
                    item.screen.show({ kind: 'line', index }, sample.lines,
                        item.position !== 0 || !drawn || changedTrack || sample.staticMode);
                    item.line = index;
                }
                const songTime = item.position === 0 ? playback : sample.lines[index].startTime;
                item.screen.update({ songTime, ambientTime: now / 1000,
                    delta: Math.min(.1, Math.max(1 / 120, (now - prior) / 1000)),
                    staticMode: sample.staticMode, chorus: sample.lines[index].isChorus ? 1 : 0,
                    audio: audioPower.get(), beat: clearBeat });
            }
            previousLines = sample.lines;
            prior = now;
            renderer.render(scene, camera);
            if (sample.indices.length) {
                element.dataset.machiHudFrame = String(sample.currentLineIndex);
                element.dataset.machiHudRows = String(slots.filter(item => item.mesh.visible).length);
                if (!drawn) {
                    drawn = true;
                    firstFrameRef.current();
                }
            } else {
                delete element.dataset.machiHudFrame;
                delete element.dataset.machiHudRows;
            }
            if (slots.some(item => item.mesh.visible && item.screen.busy)) request();
        };
        const resize = () => {
            width = element.clientWidth;
            height = element.clientHeight;
            if (!width || !height) return;
            const extent = Math.max(1, width / height);
            camera.left = -extent;
            camera.right = extent;
            camera.updateProjectionMatrix();
            renderer.setSize(width, height, false);
            request();
        };
        update.current = request;
        const resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(element);
        resize();
        const removeTime = currentTime.on('change', request);
        return () => {
            update.current = null;
            cancelAnimationFrame(frame);
            removeTime();
            resizeObserver.disconnect();
            slots.forEach(item => item.screen.dispose());
            materials.forEach(material => material.dispose());
            renderer.domElement.remove();
            renderer.dispose();
            renderer.forceContextLoss();
            delete element.dataset.machiHudFrame;
            delete element.dataset.machiHudRows;
        };
    }, [audioPower, currentTime, machiTuning, seed, theme]);
    useEffect(() => { update.current?.(); }, [indices, staticMode]);
    return (
        <div ref={host} className="gd-hud-machi relative w-full h-full">
            {indices.map(index => <span key={index} className="sr-only"
                data-hud-lyric={index === currentLineIndex ? 'current' : 'context'}>{lines[index].fullText}</span>)}
        </div>
    );
}
