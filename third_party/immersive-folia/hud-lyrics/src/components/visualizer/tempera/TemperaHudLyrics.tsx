import React, {useEffect, useMemo, useState} from 'react';
import {DEFAULT_TEMPERA_TUNING} from '../../../types';
import {extractRepresentativeColors} from '../../../utils/colorExtractor';
import type {VisualizerSharedProps} from '../definition';
import {HudPixiLyrics, type HudPixiBuilder} from '../HudPixiLyrics';
import {destroyPixiDisplayTree, unloadPixiDisplayTree} from '../pixi/pixiDisplayResources';
import {compileTemperaProgram} from './temperaProgram';
import {buildTemperaScene} from './temperaSceneBuilder';
import {destroyTemperaGradientFills} from './temperaShapes';
import {updateTemperaShot} from './temperaShotFrame';

const EMPTY_COLORS: string[] = [];

export default function TemperaHudLyrics(lyric: VisualizerSharedProps) {
    const {lines, seed, coverUrl} = lyric;
    const colorMode = (lyric.temperaTuning ?? DEFAULT_TEMPERA_TUNING).colorMode;
    const [coverColors, setCoverColors] = useState(EMPTY_COLORS);
    useEffect(() => {
        setCoverColors(EMPTY_COLORS);
        if (colorMode !== 'gradient' || !coverUrl) return;
        let alive = true;
        void extractRepresentativeColors(coverUrl, 5)
            .then(colors => { if (alive) setCoverColors(colors); })
            .catch(() => {});
        return () => { alive = false; };
    }, [coverUrl, colorMode]);
    const program = useMemo(() => compileTemperaProgram(lines, seed, {wholeLineLyrics: true}), [lines, seed]);
    const build = useMemo<HudPixiBuilder>(() => ({pixi, app, host, width, height, lyric: input}, index) => {
        const paragraph = program.paragraphs.find(item => item.shots.some(shot => shot.slices.some(slice => slice.lineIndex === index)));
        const shot = paragraph?.shots.find(item => item.slices.some(slice => slice.lineIndex === index));
        const compiled = paragraph?.lines.find(line => line.sourceIndex === index);
        if (!paragraph || !shot || !compiled) return null;
        const selected = input.temperaTuning ?? DEFAULT_TEMPERA_TUNING;
        // A transparent child surface cannot sample GD's backdrop. Keep the original ink ramp
        // and glyph animation and omit the paper and its backdrop-dependent inversion.
        const tuning = {...selected, showBlocks: false, showDecor: false, textInversion: false,
            postProcessEnabled: false, layerImages: []};
        const scene = buildTemperaScene(pixi, {
            programSeed: program.seed, host, theme: input.theme, tuning, renderResolution: app.renderer.resolution,
            lyricsFontScale: input.lyricsFontScale ?? 1, staticMode: false, coverColors, imageTextures: new Map(), renderer: null,
        }, {...paragraph, lines: [compiled], shots: [{...shot, slices: [
            {lineIndex: index, segmentStart: 0, segmentEnd: compiled.segments.length},
        ]}]});
        const view = scene.shots[0];
        scene.container.visible = true;
        view.container.visible = true;
        return {
            display: scene.container,
            update: time => {
                updateTemperaShot(view, time, width, Math.max(height, 240), tuning, input.theme, 0);
                for (const glyph of view.glyphs) {
                    if (time < glyph.motion.startTime) {
                        glyph.display.visible = true;
                        glyph.display.position.set(glyph.baseX, glyph.baseY);
                        glyph.display.rotation = glyph.motion.rotation;
                        glyph.display.scale.set(1);
                    }
                    glyph.display.alpha = .54 + .46 * glyph.display.alpha;
                }
            },
            destroy: () => {
                unloadPixiDisplayTree(scene.container);
                scene.container.filters = null;
                view.textLayer.filters = null;
                scene.postProcessFilters.forEach(filter => filter.destroy());
                scene.bakedTextures.forEach(texture => texture.destroy(true));
                destroyTemperaGradientFills(pixi, scene.container);
                destroyPixiDisplayTree(scene.container);
            },
        };
    }, [program, coverColors, lyric.temperaTuning]);
    return <HudPixiLyrics lyric={lyric} mode="tempera" build={build}/>;
}
