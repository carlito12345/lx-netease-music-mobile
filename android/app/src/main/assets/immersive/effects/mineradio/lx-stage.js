/* LX-N Android host adapter for Mineradio's GPL-3.0 visual stages. */
'use strict';

// Names consumed by the original Skull renderer and Sonic Workshop bridge.
var scene, camera, fx, uniforms, dotTexture, beatPulse = 0, bass = 0, mid = 0;
var shelfManager = null, shelfPinnedOpen = false, shelfVisibility = 0;
var orbit = { centerLocked: false, lookAt: { x: 0, y: 0, z: 0 } };
var headParallax = { active: false }, gestureRotation = { x: 0, y: 0 };
var stageLyrics = { palette: {} }, fxDefaults = { visualTintColor: '#9db8cf' };
var audio = { paused: true, currentTime: 0, duration: 0 }, playing = false;
var playQueue = [], currentIdx = 0, frequencyData = new Uint8Array(24);
function clampRange(value, low, high) { return Math.max(low, Math.min(high, value)); }
function normalizeHexColor(value, fallback) { return /^#[\da-f]{6}$/i.test(value) ? value : fallback; }

(() => {
  const origin = 'https://appassets.androidplatform.net';
  const canvas = document.getElementById('stage');
  const translation = document.getElementById('translation');
  const zero = new Array(24).fill(0);
  let port, renderer, snapshot, lifecycle = { renderMode: 'ambient', reducedMotion: true };
  let hostLayout, viewWidth = 0, viewHeight = 0, hudRows = 0;
  let lastFrame = 0, receivedAt = 0, spectrumAt = 0, levels = zero, raf = 0;
  const wantsHudLyrics = new URLSearchParams(location.search).get('outputPurpose') === 'hudLyrics';
  if (wantsHudLyrics) document.documentElement.setAttribute('data-hud-lyrics', '');
  let fontKey, artworkRef, paletteKey, lyricsKey, lyricsRevision = 0, currentIndex = -2, failed = false, painted = false;
  const notify = (message) => port?.postMessage(JSON.stringify({ schemaVersion: 1, ...message }));
  const fault = (code) => {
    if (failed) return;
    failed = true;
    document.documentElement.dataset.effectError = code;
    notify({ type: 'fault', code });
  };

  window.GeelyMusicVisualPlugin = {
    supportsPreset: preset => preset >= 6 && preset <= 8,
    supportsPointer: preset => preset === 6,
    usesDomLayer: preset => preset === 8,
    onPresetChange(previous, next, context) {
      fx = context.fx;
      window.MineradioSonicTopography.onPresetChange(previous, next, context);
      window.MineradioSonicWorkshop.onPresetChange(previous, next, context);
      if (previous === 6 && next !== 6) clearSkullPresetResidue();
    },
    update(dt, context) {
      scene = context.scene;
      camera = context.camera;
      fx = context.fx;
      uniforms = renderer.uniforms;
      dotTexture = renderer.dotTexture;
      beatPulse = context.audio.beat;
      bass = context.audio.bass;
      mid = context.audio.mid;
      if (context.preset === 6) {
        updateSkullParticleLayer(dt);
        setSkullCameraTargetVectors(skullCameraTargetPos, skullCameraTargetLook, innerHeight > innerWidth, false, 0);
        camera.position.copy(skullCameraTargetPos);
        renderer.applyPointerCamera(skullCameraTargetLook);
        camera.lookAt(skullCameraTargetLook);
      }
      if (context.preset === 7) window.MineradioSonicTopography.update(dt, context);
      if (context.preset === 8) window.MineradioSonicWorkshop.update(dt, context);
    },
  };

  function resize() {
    const w = innerWidth > 1 ? innerWidth : hostLayout?.widthCssPx;
    const h = innerHeight > 1 ? innerHeight : hostLayout?.heightCssPx;
    if (!(w > 1 && h > 1)) return;
    if (w === viewWidth && h === viewHeight && !hostLayout) return;
    viewWidth = w;
    viewHeight = h;
    document.documentElement.style.setProperty('--lx-stage-width', w + 'px');
    document.documentElement.style.setProperty('--lx-stage-height', h + 'px');
    const area = hostLayout?.lyricSafeRect;
    if (area && hostLayout.widthCssPx > 1 && hostLayout.heightCssPx > 1) {
      const xScale = w / hostLayout.widthCssPx, yScale = h / hostLayout.heightCssPx;
      renderer.setLyricSafeRect({ x: area.x * xScale, y: area.y * yScale, width: area.width * xScale, height: area.height * yScale }, w, h);
    }
    const scale = Math.min(devicePixelRatio, Math.sqrt(1152000 / (w * h)));
    renderer.resize(Math.round(w * scale), Math.round(h * scale));
  }

  function workshopReady() {
    if (hudRows || snapshot.effect !== 'sonic_workshop') return true;
    const frame = document.querySelector('#sonic-workshop-layer iframe');
    const doc = frame?.contentDocument;
    if (!doc?.head || !doc.querySelector('canvas')) return false;
    let stylesheet = doc.getElementById('lx-workshop-webview');
    if (!stylesheet) {
      stylesheet = doc.createElement('link');
      stylesheet.id = 'lx-workshop-webview';
      stylesheet.rel = 'stylesheet';
      stylesheet.href = origin + '/effects/mineradio/workshop-webview.css';
      doc.head.appendChild(stylesheet);
      return false;
    }
    const surface = doc.querySelector('canvas').getBoundingClientRect();
    return surface && surface.width >= viewWidth - 1 && surface.height >= viewHeight - 1;
  }

  function tick(now) {
    if (failed) return;
    raf = requestAnimationFrame(tick);
    if (!snapshot || (wantsHudLyrics && !hudRows) || viewWidth <= 1 || viewHeight <= 1) return;
    const clockRunning = lifecycle.renderMode === 'active' && snapshot.playbackState === 'playing';
    const advancing = clockRunning && !lifecycle.reducedMotion;
    const orbiting = !lifecycle.reducedMotion && (renderer.pointerDrag.active || renderer.particleSpin.vx || renderer.particleSpin.vy);
    if (now - lastFrame < (advancing || orbiting ? 1000 / 30 : 500)) return;
    lastFrame = now;
    const elapsed = (hudRows ? clockRunning : advancing) ? Math.min(2000, now - receivedAt) * (snapshot.playbackRate || 1) : 0;
    const positionMs = snapshot.positionMs + elapsed;
    const lyricPositionMs = snapshot.lyricPositionMs + elapsed;
    playing = advancing;
    audio = { paused: !advancing, currentTime: positionMs / 1000, duration: snapshot.durationMs / 1000 };
    const lines = snapshot.lyricLines;
    const seconds = lyricPositionMs / 1000;
    let index = -1;
    for (let i = 0; i < lines.length && lines[i].t <= seconds; i++) index = i;
    const line = lines[index], next = lines[index + 1];
    if (currentIndex !== index) {
      currentIndex = index;
      const translated = line?.translation || '';
      translation.textContent = translated;
      translation.hidden = Boolean(hudRows) || !translated;
      renderer.setLyrics(line?.text || (hudRows ? '' : snapshot.title), hudRows === 1 || !hudRows && snapshot.screensaver ? '' : next?.text || '', {
        previous: hudRows === 3 ? lines[index - 1]?.text || '' : '',
        now, reducedMotion: lifecycle.reducedMotion, singleLine: snapshot.screensaver, currentLyricStartMs: (line?.t || 0) * 1000,
        nextLyricStartMs: next ? next.t * 1000 : null, durationMs: snapshot.durationMs, lyricLines: lines, lyricsRevision,
      });
    }
    const frame = advancing && now - spectrumAt < 1200 ? levels : zero;
    frequencyData = Uint8Array.from(frame, value => Math.round(value * 255));
    try {
      renderer.render(frame, now, advancing ? 1 : 0, advancing ? 1 : 0, advancing, snapshot.effect,
        line ? clampRange((seconds - line.t) / Math.max(0.1, line.duration), 0, 1) : 0,
        advancing ? 'playing' : 'paused', true, { positionMs, lyricPositionMs, durationMs: snapshot.durationMs, reducedMotion: lifecycle.reducedMotion });
      document.documentElement.dataset.effectMode = snapshot.effect;
      if (!painted && (!wantsHudLyrics || (hudRows && line)) && canvas.clientWidth > 1 && canvas.clientHeight > 1 && workshopReady()) {
        painted = true;
        notify({ type: 'painted', outputPurpose: hudRows ? 'hudLyrics' : 'fullScene', viewport: `${canvas.clientWidth}x${canvas.clientHeight}`, buffer: `${canvas.width}x${canvas.height}` });
      }
    } catch (error) {
      console.error(error);
      fault('render_runtime_failed');
    }
  }

  function receive(event) {
    let packet;
    try { packet = JSON.parse(event.data); } catch { return; }
    const value = packet.payload;
    if (packet.schemaVersion !== 1 || !value) return;
    if (packet.type === 'snapshot') {
      if (snapshot?.trackRevision !== value.trackRevision) {
        levels = zero;
        spectrumAt = 0;
        lyricsKey = undefined;
      }
      if (snapshot?.title !== value.title) currentIndex = -2;
      snapshot = value;
      const font = value.folia || {};
      const nextFontKey = JSON.stringify([font.fontUrl,font.fontFamily,font.fontWeight]);
      if (fontKey !== nextFontKey) {
        fontKey = nextFontKey;
        renderer.lyricFontWeight = font.fontWeight || 750;
        const refreshFont = () => { renderer.lyricsLineKey = ''; currentIndex = -2; lyricsRevision++; };
        if (/^https:\/\/appassets\.androidplatform\.net\/music-wallpaper-media\/font\/font\.[a-zA-Z0-9._-]+$/.test(font.fontUrl) && typeof FontFace === 'function') {
          const face = new FontFace('LXPluginFont', `url('${font.fontUrl}')`);
          face.load().then(loaded => { if (fontKey === nextFontKey) { document.fonts.add(loaded); renderer.lyricFont = 'LXPluginFont'; refreshFont(); } }).catch(() => {});
        } else { renderer.lyricFont = font.fontFamily || ''; refreshFont(); }
      }
      playQueue = [{ name: value.title, artist: value.artist, cover: value.artworkRef }];
      receivedAt = performance.now();
      const key = JSON.stringify(value.lyricLines);
      if (key !== lyricsKey) { lyricsKey = key; lyricsRevision++; currentIndex = -2; }
      const colors = JSON.stringify(value.palette);
      if (colors !== paletteKey) {
        paletteKey = colors;
        renderer.setPalette(value.palette);
        stageLyrics.palette = { primary: value.palette[0], secondary: value.palette[2], highlight: value.palette[0] };
        document.body.style.background = hudRows ? 'transparent' : value.palette[1];
      }
      if (!wantsHudLyrics && value.artworkRef !== artworkRef) {
        artworkRef = value.artworkRef;
        if (!artworkRef) renderer.setArtwork(null);
        else {
          const url = artworkRef;
          const image = new Image();
          image.onload = () => { if (artworkRef === url) renderer.setArtwork(image); };
          image.onerror = () => { if (artworkRef === url) renderer.setArtwork(null); };
          image.src = url;
        }
      }
      lastFrame = 0;
    } else if (packet.type === 'layout') {
      const rows = value.outputPurpose === 'hudLyrics' && (value.rows === 1 || value.rows === 3) ? value.rows : 0;
      if (rows !== hudRows) {
        hudRows = rows;
        renderer.setLyricProjectionRows(rows);
        currentIndex = -2;
        document.documentElement.toggleAttribute('data-hud-lyrics', Boolean(rows));
        document.body.style.background = rows ? 'transparent' : snapshot?.palette[1] || '';
      }
      hostLayout = value;
      resize();
    } else if (packet.type === 'lifecycle') {
      lifecycle = value;
      lastFrame = 0;
    } else if (packet.type === 'pointer' && !hudRows && !lifecycle.reducedMotion && Number.isFinite(value.x) && Number.isFinite(value.y)) {
      const event = { pointerId: 1, button: 0, clientX: value.x * viewWidth, clientY: value.y * viewHeight, preventDefault() {} };
      if (value.phase === 'start') renderer.handlePointerDown(event);
      else if (value.phase === 'move') renderer.handlePointerMove(event);
      else if (value.phase === 'end') renderer.handlePointerUp(event);
      else if (value.phase === 'cancel') renderer.handlePointerCancel(event);
      if (value.phase !== 'move') lastFrame = 0;
    } else if (packet.type === 'spectrum' && value.trackRevision === snapshot?.trackRevision && Array.isArray(value.levels) && value.levels.length === 24) {
      levels = value.levels;
      spectrumAt = performance.now();
    }
  }

  window.addEventListener('message', event => {
    if (port || event.data !== 'music-wallpaper-port' || event.ports?.length !== 1 || (event.origin && event.origin !== 'null' && event.origin !== origin)) return;
    port = event.ports[0];
    try {
      renderer = new window.MineradioStage(canvas, { orbitCamera: true, preserveDrawingBuffer: true, onContextLost: () => fault('webgl_context_lost') });
      if (!renderer.available) { fault('webgl_unavailable'); return; }
      window.addEventListener('resize', resize);
      port.onmessage = receive;
      port.start();
      resize();
      raf = requestAnimationFrame(tick);
      notify({ type: 'ready', webgl: renderer.capability, sceneVersion: 'mineradio-f2b4beea' });
    } catch (error) { console.error(error); fault('render_init_failed'); }
  });

  window.addEventListener('pagehide', () => {
    cancelAnimationFrame(raf);
    window.MineradioSonicWorkshop.clear();
    window.MineradioSonicTopography.clear();
    renderer?.dispose();
    port?.close();
  }, { once: true });
})();
