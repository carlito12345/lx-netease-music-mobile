import React, {useMemo} from 'react';
import {DEFAULT_SONNET_TUNING} from '../../../types';
import type {VisualizerSharedProps} from '../definition';
import {HudPixiLyrics, type HudPixiBuilder} from '../HudPixiLyrics';
import {destroySonnetDisplayTree, unloadSonnetDisplayTree} from './sonnetPixiResources';
import {compileSonnetProgram} from './sonnetProgram';
import {buildSonnetScene} from './sonnetSceneBuilder';
import {updateSonnetShot} from './sonnetShotFrame';

export default function SonnetHudLyrics(lyric: VisualizerSharedProps) {
    const program = useMemo(() => compileSonnetProgram(lyric.lines, lyric.seed), [lyric.lines, lyric.seed]);
    const build = useMemo<HudPixiBuilder>(() => ({pixi, app, host, width, height, lyric: input}, index) => {
        const paragraph = program.paragraphs.find(item => item.shots.some(shot => shot.lineIndices.includes(index)));
        const shot = paragraph?.shots.find(item => item.lineIndices.includes(index));
        if (!paragraph || !shot) return null;
        const tuning = {...(input.sonnetTuning ?? DEFAULT_SONNET_TUNING), showOnlyText: true, showGiantDecorativeText: false};
        const scene = buildSonnetScene(pixi, {
            programSeed: program.seed, host, theme: input.theme, tuning, smartBeatEnabled: false,
            lyricsFontScale: input.lyricsFontScale ?? 1, staticMode: false, transparentBackground: true,
            renderResolution: app.renderer.resolution, antialiasMode: 'off',
        }, new Map(), {...paragraph, lines: paragraph.lines.filter(line => line.sourceIndex === index),
            shots: [{...shot, lineIndices: [index]}]});
        const view = scene.shots[0];
        scene.container.visible = true;
        view.container.visible = true;
        const frame = {tuning, smartBeatEnabled: false, theme: input.theme, audioBands: input.audioBands,
            audioPower: input.audioPower, mod: () => 1};
        return {
            display: scene.container,
            update: time => {
                updateSonnetShot(view, time, width, Math.max(height, 240), 0, frame);
                for (const segment of view.segments) for (const glyph of segment.glyphs) {
                    if (!glyph.display.visible || glyph.isTextGlyph === false) continue;
                    if (time < glyph.startTime) {
                        // The active row always has a readable resting face. The original
                        // entrance, scale, color, and glow still animate over it on cue.
                        glyph.display.position.set(glyph.baseX, glyph.baseY);
                        glyph.display.rotation = glyph.finalRotation;
                        glyph.display.scale.set(1);
                    }
                    glyph.display.alpha = .57 + .43 * glyph.display.alpha;
                }
            },
            destroy: () => {
                unloadSonnetDisplayTree(scene.container);
                scene.container.filters = null;
                view.haloLayer.filters = null;
                scene.postProcessFilters.forEach(filter => filter.destroy());
                destroySonnetDisplayTree(scene.container);
            },
        };
    }, [program, lyric.sonnetTuning]);
    return <HudPixiLyrics lyric={lyric} mode="sonnet" build={build}/>;
}
