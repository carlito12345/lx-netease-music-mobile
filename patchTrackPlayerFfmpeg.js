/**
 * patchTrackPlayerFfmpeg - 给 react-native-track-player 打 FFmpeg 解码补丁
 * 在 npm install 后自动执行(postinstall):
 *   1. android/build.gradle 加 Jellyfin 预编译 ffmpeg 解码器依赖(含 arm64 .so)
 *   2. MusicManager.java 启用扩展渲染器(原生不支持的格式自动降级 FFmpeg)
 * 幂等: 已打补丁则跳过
 */
const fs = require('fs')
const path = require('path')

// Android RN WebView drops isForMainFrame before calling JS; challenge iframe redirects must stay native.
const loginWebView = path.join(__dirname, 'node_modules/react-native-webview/android/src/main/java/com/reactnativecommunity/webview/RNCWebViewClient.java')
if (fs.existsSync(loginWebView)) {
  const original = fs.readFileSync(loginWebView, 'utf8').replace(/\r\n/g, '\n')
  if (!original.includes('LX_LOGIN_MAIN_FRAME')) {
    const anchor = 'public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {\n'
    if (!original.includes(anchor)) throw new Error('Unsupported WebView main-frame callback; review login patch')
    fs.writeFileSync(loginWebView, original.replace(anchor,
      anchor + '        if (!request.isForMainFrame()) return false; // LX_LOGIN_MAIN_FRAME\n'))
  }
}

const buildGradle = path.join(__dirname, 'node_modules/react-native-track-player/android/build.gradle')
const musicManager = path.join(__dirname, 'node_modules/react-native-track-player/android/src/main/java/com/guichaguri/trackplayer/service/MusicManager.java')

let changed = false

// 1. build.gradle 依赖
try {
  let str = fs.readFileSync(buildGradle, 'utf8')
  if (str.includes('media3-ffmpeg-decoder')) {
    console.log('[patchTrackPlayerFfmpeg] build.gradle 已有 ffmpeg 依赖, 跳过')
  } else {
    const target = 'implementation "androidx.media3:media3-exoplayer:1.8.0"'
    if (str.includes(target)) {
      str = str.replace(target, target + '\n\n    // LX: FFmpeg 扩展解码器(ape/dsd/flac 等兜底, 含 arm64 .so)\n    implementation "org.jellyfin.media3:media3-ffmpeg-decoder:1.8.0+1"')
      fs.writeFileSync(buildGradle, str, 'utf8')
      console.log('[patchTrackPlayerFfmpeg] build.gradle 已加 ffmpeg 依赖')
      changed = true
    } else {
      console.error('[patchTrackPlayerFfmpeg] 未找到 media3-exoplayer 依赖锚点, 需手动检查')
    }
  }
} catch (e) {
  console.error('[patchTrackPlayerFfmpeg] build.gradle 补丁失败:', e.message)
}

// 2. MusicManager 启用扩展渲染器
try {
  let str = fs.readFileSync(musicManager, 'utf8')
  if (str.includes('setExtensionRendererMode')) {
    console.log('[patchTrackPlayerFfmpeg] MusicManager 已有扩展渲染器, 跳过')
  } else {
    const target = 'DefaultRenderersFactory renderersFactory = new DefaultRenderersFactory(service);'
    if (str.includes(target)) {
      str = str.replace(target, target + '\n        // LX: 启用 FFmpeg 扩展解码器(原生不支持的格式自动降级)\n        renderersFactory.setExtensionRendererMode(DefaultRenderersFactory.EXTENSION_RENDERER_MODE_PREFER);')
      fs.writeFileSync(musicManager, str, 'utf8')
      console.log('[patchTrackPlayerFfmpeg] MusicManager 已启用扩展渲染器')
      changed = true
    } else {
      console.error('[patchTrackPlayerFfmpeg] 未找到 DefaultRenderersFactory 锚点, 需手动检查')
    }
  }
} catch (e) {
  console.error('[patchTrackPlayerFfmpeg] MusicManager 补丁失败:', e.message)
}

// 3. MusicManager 音频会话补丁(频谱采集依赖: 不设会话 AudioSpectrum 采不到 → 特效不律动)
try {
  let str = fs.readFileSync(musicManager, 'utf8')
  if (str.includes('getOrCreateAudioSessionId')) {
    console.log('[patchTrackPlayerFfmpeg] MusicManager 已有音频会话补丁, 跳过')
  } else {
    const patches = [
      // 3a. 构造器初始化
      {
        from: 'public MusicManager(MusicService service) {',
        to: 'public MusicManager(MusicService service) {\n        initAudioSessionId(service); // LX 补丁: 初始化音频会话供频谱采集',
      },
      // 3b. ExoPlayer 构建后设置会话
      {
        from: 'player.setAudioSessionId(',
        to: 'player.setAudioSessionId(',  // 占位, 下面用真锚点
      },
    ]
    // 3b 用真实锚点: ExoPlayer.Builder 链式构建结束(.build();)之后插入
    const wakeAnchor = '.setWakeMode(WAKE_MODE_NONE)'
    if (str.includes(wakeAnchor)) {
      // 找到 setWakeMode 行末尾, 在其后的 .build(); 之后插入
      const buildAnchor = '.build();'
      const wakeIdx = str.indexOf(wakeAnchor)
      const buildIdx = str.indexOf(buildAnchor, wakeIdx)
      if (buildIdx > wakeIdx) {
        const insertAt = buildIdx + buildAnchor.length
        str = str.slice(0, insertAt) + '\n        // LX 补丁: 显式设置音频会话, 供 AudioSpectrum 频谱精确采集\n        player.setAudioSessionId(getOrCreateAudioSessionId());' + str.slice(insertAt)
      } else {
        console.error('[patchTrackPlayerFfmpeg] 未找到 .build(); 锚点(音频会话补丁 3b 失败)')
      }
    } else {
      console.error('[patchTrackPlayerFfmpeg] 未找到 setWakeMode 锚点(音频会话补丁 3b 失败)')
    }
    if (str.includes('public MusicManager(MusicService service) {')) {
      str = str.replace('public MusicManager(MusicService service) {', 'public MusicManager(MusicService service) {\n        initAudioSessionId(service); // LX 补丁: 初始化音频会话供频谱采集')
    }
    // 3c. 静态方法(文件末尾类闭合前)
    if (!str.includes('lxAudioSessionId')) {
      const lastBrace = str.lastIndexOf('}')
      if (lastBrace > 0) {
        const methods = `\n  private static volatile int lxAudioSessionId = 0;\n  private static volatile android.content.Context lxAppContext = null;\n  public static synchronized void initAudioSessionId(android.content.Context ctx) {\n    if (lxAppContext == null) lxAppContext = ctx.getApplicationContext();\n  }\n  public static synchronized int getOrCreateAudioSessionId() {\n    if (lxAudioSessionId == 0 && lxAppContext != null) {\n      android.media.AudioManager am = (android.media.AudioManager) lxAppContext.getSystemService(android.content.Context.AUDIO_SERVICE);\n      if (am != null) lxAudioSessionId = am.generateAudioSessionId();\n    }\n    return lxAudioSessionId;\n  }`
        str = str.slice(0, lastBrace) + methods + str.slice(lastBrace)
      }
    }
    fs.writeFileSync(musicManager, str, 'utf8')
    console.log('[patchTrackPlayerFfmpeg] MusicManager 音频会话补丁已打')
    changed = true
  }
} catch (e) {
  console.error('[patchTrackPlayerFfmpeg] 音频会话补丁失败:', e.message)
}

if (changed) console.log('[patchTrackPlayerFfmpeg] 补丁完成')
else console.log('[patchTrackPlayerFfmpeg] 无变更')

// Native audio effects. Support both a clean install and an already patched node_modules.
{
  for (const processor of ['LxLoudnessAudioProcessor.java', 'LxEqualizerAudioProcessor.java', 'LxSteeringInput.java']) {
    fs.copyFileSync(path.join(__dirname, 'scripts/android', processor), path.join(path.dirname(musicManager), processor))
  }
  const replace = (source, anchor, replacement) => {
    if (!anchor || !source.includes(anchor)) throw new Error('LX audio effects patch: TrackPlayer anchor changed')
    return source.replace(anchor, replacement)
  }
  let source = fs.readFileSync(musicManager, 'utf8')
  const configureEq = `    public static void setLxEqualizer(boolean enabled, double[] gains, double extraDb, boolean oem, boolean bassDynamics, double separation, double space) {
        boolean wasProcessing = lxNeedsPcm();
        LxLoudnessAudioProcessor.setBypass(oem);
        LxEqualizerAudioProcessor.configure(enabled && !oem, gains, extraDb, oem, bassDynamics && !oem, separation, space);
        boolean processing = lxNeedsPcm();
        boolean changed = wasProcessing != processing;`
  if (!source.includes('new LxEqualizerAudioProcessor()')) {
    const stockFactory = 'new DefaultRenderersFactory(service);'
    if (source.includes('new LxLoudnessAudioProcessor()')) {
      source = replace(source, /new DefaultRenderersFactory\(service\) \{[\s\S]*?\n        \};/.exec(source)?.[0], stockFactory)
    }
    source = replace(source, stockFactory, `new DefaultRenderersFactory(service) {
            @Override protected androidx.media3.exoplayer.audio.AudioSink buildAudioSink(
                    android.content.Context context, boolean floatOutput, boolean playbackParams) {
                androidx.media3.exoplayer.audio.AudioSink pcmSink = new androidx.media3.exoplayer.audio.DefaultAudioSink.Builder(context)
                    .setEnableFloatOutput(false)
                    .setEnableAudioTrackPlaybackParams(playbackParams)
                    .setAudioProcessors(new androidx.media3.common.audio.AudioProcessor[] {
                        new LxLoudnessAudioProcessor(), new LxEqualizerAudioProcessor()
                    })
                    .build();
                return new androidx.media3.exoplayer.audio.ForwardingAudioSink(pcmSink) {
                    @Override public boolean supportsFormat(androidx.media3.common.Format format) {
                        return getFormatSupport(format) != SINK_FORMAT_UNSUPPORTED;
                    }
                    @Override public int getFormatSupport(androidx.media3.common.Format format) {
                        return LxEqualizerAudioProcessor.isEnabled() && !isPcm(format)
                            ? SINK_FORMAT_UNSUPPORTED : super.getFormatSupport(format);
                    }
                    @Override public void configure(androidx.media3.common.Format format, int bufferSize, int[] outputChannels)
                            throws ConfigurationException {
                        super.configure(format, bufferSize, outputChannels);
                        lxEncodedOutput = !isPcm(format);
                    }
                    private boolean isPcm(androidx.media3.common.Format format) {
                        return androidx.media3.common.MimeTypes.AUDIO_RAW.equals(format.sampleMimeType);
                    }
                };
            }
        };`)
    source = replace(source, '    private final MusicService service;', `    private final MusicService service;
    private static java.lang.ref.WeakReference<MusicManager> lxCurrentManager = new java.lang.ref.WeakReference<>(null);
    private ExoPlayer lxPlayer;
    private boolean lxAllowOffload;
    private volatile boolean lxEncodedOutput;

${configureEq}
        MusicManager manager = lxCurrentManager.get();
        if (!changed || manager == null || manager.lxPlayer == null) return;
        ExoPlayer player = manager.lxPlayer;
        manager.updateLxOffload();
        // A running encoded passthrough renderer needs to select a PCM decoder.
        int state = player.getPlaybackState();
        if (processing && manager.lxEncodedOutput && (state == ExoPlayer.STATE_READY || state == ExoPlayer.STATE_BUFFERING)) {
            player.stop();
            player.prepare();
        }
    }

    private void updateLxOffload() {
        TrackSelectionParameters current = lxPlayer.getTrackSelectionParameters();
        TrackSelectionParameters.AudioOffloadPreferences preferences = new TrackSelectionParameters.AudioOffloadPreferences.Builder()
            .setAudioOffloadMode(lxAllowOffload && !LxEqualizerAudioProcessor.isEnabled()
                ? TrackSelectionParameters.AudioOffloadPreferences.AUDIO_OFFLOAD_MODE_ENABLED
                : TrackSelectionParameters.AudioOffloadPreferences.AUDIO_OFFLOAD_MODE_DISABLED)
            .setIsGaplessSupportRequired(true)
            .build();
        lxPlayer.setTrackSelectionParameters(current.buildUpon().setAudioOffloadPreferences(preferences).build());
    }`)
    source = replace(source, 'this.service = service;', 'this.service = service;\n        lxCurrentManager = new java.lang.ref.WeakReference<>(this);')
    const offloadStart = source.indexOf('        TrackSelectionParameters trackSelectionParameters =')
    const offloadEnd = source.indexOf('        // player.addAudioOffloadListener', offloadStart)
    if (offloadStart < 0 || offloadEnd < 0) throw new Error('LX audio effects patch: TrackPlayer offload anchor changed')
    source = source.slice(0, offloadStart) + `        lxPlayer = player;
        lxAllowOffload = shouldEnableAudioOffload;
        lxEncodedOutput = false;
        updateLxOffload();
` + source.slice(offloadEnd)
    source = replace(source, '    public void destroy() {', '    public void destroy() {\n        lxPlayer = null;\n        if (lxCurrentManager.get() == this) lxCurrentManager.clear();')
  }
  if (!source.includes('void setLxEqualizer(boolean enabled, double[] gains, double extraDb, boolean oem, boolean bassDynamics, double separation, double space)')) {
    const old = /    public static void setLxEqualizer\(boolean enabled, double\[\] gains(?:, double extraDb(?:, boolean oem(?:, boolean bassDynamics)?)?)?\) \{[\s\S]*?(?=\r?\n        MusicManager manager = lxCurrentManager\.get\(\);)/.exec(source)?.[0]
    source = replace(source, old, configureEq)
    source = source.replace('if (enabled && manager.lxEncodedOutput', 'if (processing && manager.lxEncodedOutput')
  }
  if (!source.includes('private static boolean lxNeedsPcm()')) {
    source = replace(source, '    private void updateLxOffload() {', `    private static boolean lxNeedsPcm() {
        return LxEqualizerAudioProcessor.isEnabled() || LxLoudnessAudioProcessor.isEnabled();
    }

    private void updateLxOffload() {`)
    source = replace(source, 'LxEqualizerAudioProcessor.isEnabled() && !isPcm(format)', 'lxNeedsPcm() && !isPcm(format)')
    source = replace(source, 'lxAllowOffload && !LxEqualizerAudioProcessor.isEnabled()', 'lxAllowOffload && !lxNeedsPcm()')
  }
  if (!source.includes('LxEqualizerAudioProcessor.startTrack()')) {
    const trackUpdate = '    public void onTrackUpdate(Integer prevIndex, long prevPos, Integer nextIndex, Track next) {'
    source = replace(source, trackUpdate, trackUpdate + '\n        if (next != null) LxEqualizerAudioProcessor.startTrack();')
  }
  if (!source.includes('public static void setLxDecoderOptions(')) {
    source = replace(source, '    private static boolean lxNeedsPcm() {', `    private static volatile boolean lxFloatAudioOutput;
    private static volatile boolean lxPreferSoftwareDecoder = true;

    public static void setLxDecoderOptions(boolean floatOutput, boolean softwareDecoder) {
        lxFloatAudioOutput = floatOutput;
        lxPreferSoftwareDecoder = softwareDecoder;
    }

    public static void setLxSpatial(double balance, double reverb) {
        boolean wasProcessing = lxNeedsPcm();
        LxEqualizerAudioProcessor.configureSpatial(balance, reverb);
        refreshLxProcessing(wasProcessing);
    }

    private static boolean lxNeedsPcm() {`)
    source = replace(source, 'return LxEqualizerAudioProcessor.isEnabled() || LxLoudnessAudioProcessor.isEnabled();',
      'return lxFloatAudioOutput || LxEqualizerAudioProcessor.isEnabled() || LxLoudnessAudioProcessor.isEnabled();')
    source = replace(source, '.setEnableFloatOutput(false)', '.setEnableFloatOutput(floatOutput)')
    source = replace(source, 'renderersFactory.setExtensionRendererMode(DefaultRenderersFactory.EXTENSION_RENDERER_MODE_PREFER);',
      `renderersFactory.setEnableAudioFloatOutput(lxFloatAudioOutput);
        renderersFactory.setEnableDecoderFallback(true);
        renderersFactory.setExtensionRendererMode(lxPreferSoftwareDecoder
            ? DefaultRenderersFactory.EXTENSION_RENDERER_MODE_PREFER
            : DefaultRenderersFactory.EXTENSION_RENDERER_MODE_ON);`)
    source = replace(source, '        lxCurrentManager = new java.lang.ref.WeakReference<>(this);',
      '        lxCurrentManager = new java.lang.ref.WeakReference<>(this);\n        LxLoudnessAudioProcessor.prepareStorage(service);')
    source = replace(source, '        if (next != null) LxEqualizerAudioProcessor.startTrack();', `        if (next != null) LxEqualizerAudioProcessor.startTrack();
        Bundle item = next == null ? null : next.originalItem;
        LxLoudnessAudioProcessor.startTrack(item == null ? null : item.getString("lxLoudnessTrack"),
            item == null ? null : item.getString("lxLoudnessSource"));`)
    source = replace(source, `        boolean processing = lxNeedsPcm();
        boolean changed = wasProcessing != processing;
        MusicManager manager = lxCurrentManager.get();`, `        refreshLxProcessing(wasProcessing);
    }

    private static void refreshLxProcessing(boolean wasProcessing) {
        boolean processing = lxNeedsPcm();
        boolean changed = wasProcessing != processing;
        MusicManager manager = lxCurrentManager.get();`)
  }
  if (!source.includes('player.setHandleAudioBecomingNoisy(true);')) {
    const anchor = '        return new LocalPlayback(service, this, player, cacheMaxSize, autoUpdateMetadata);'
    source = replace(source, anchor, '        player.setHandleAudioBecomingNoisy(true);\n' + anchor)
  }
  if (!source.includes('idleState.putInt("state", android.media.session.PlaybackState.STATE_NONE);')) {
    const anchor = '    public void destroy() {'
    source = replace(source, anchor, `${anchor}
        Bundle idleState = new Bundle();
        idleState.putInt("state", android.media.session.PlaybackState.STATE_NONE);
        service.emit(MusicEvents.PLAYBACK_STATE, idleState);`)
  }
  if (!source.includes('metadata.updatePlaybackStateAndNotification(playback, Utils.isPlaying(state));')) {
    const anchor = '        if (playback.shouldAutoUpdateMetadata()) handleUpdateMetadata();'
    source = replace(source, anchor, anchor + '\n        else metadata.updatePlaybackStateAndNotification(playback, Utils.isPlaying(state));')
  }
  if (!source.includes('void setLxClusterListener(')) {
    const anchor = '    public void destroy() {'
    source = replace(source, anchor, `    private static java.util.function.Consumer<Bundle> lxClusterListener;
    private boolean lxClusterActive;
    private final android.os.Handler lxClusterHandler = new android.os.Handler(android.os.Looper.getMainLooper());
    private final Runnable lxClusterProgress = this::publishLxCluster;

    public static void setLxClusterListener(java.util.function.Consumer<Bundle> listener) {
        lxClusterListener = listener;
    }

    public void updateLxClusterArtwork(Bundle data) {
        if (lxClusterListener == null || playback == null || data == null) return;
        Track track = playback.getCurrentTrack();
        String musicId = data.getString("lxClusterMusicId");
        String artwork = data.getString("lxClusterArtwork");
        if (track == null || musicId == null || artwork == null || artwork.isEmpty()
                || !musicId.equals(track.originalItem.getString("musicId"))
                || artwork.equals(track.originalItem.getString("lxClusterArtwork"))) return;
        track.originalItem.putString("lxClusterArtwork", artwork);
        publishLxCluster();
    }

    private void publishLxCluster() {
        lxClusterHandler.removeCallbacks(lxClusterProgress);
        if (lxClusterListener == null || playback == null || lxPlayer == null) return;
        Track track = playback.getCurrentTrack();
        int playerState = lxPlayer.getPlaybackState();
        if (track == null || playerState == ExoPlayer.STATE_IDLE || playerState == ExoPlayer.STATE_ENDED) {
            clearLxCluster();
            return;
        }
        String id = track.originalItem.getString("musicId");
        if (id == null || track.originalItem.getString("id", "").endsWith("__//default")) return;
        boolean playing = lxPlayer.isPlaying();
        if (!playing && !lxClusterActive) return;
        lxClusterActive = true;
        Bundle info = new Bundle();
        info.putString("id", id);
        info.putString("title", track.title);
        info.putString("artist", track.artist);
        info.putString("album", track.album);
        info.putString("artwork", track.originalItem.getString("lxClusterArtwork"));
        info.putLong("duration", playback.getDuration());
        info.putLong("position", playback.getPosition());
        info.putBoolean("playing", playing);
        lxClusterListener.accept(info);
        if (playing) lxClusterHandler.postDelayed(lxClusterProgress, 2000);
    }

    private void clearLxCluster() {
        lxClusterHandler.removeCallbacks(lxClusterProgress);
        if (lxClusterActive && lxClusterListener != null) lxClusterListener.accept(null);
        lxClusterActive = false;
    }

${anchor}
        clearLxCluster();`)
    const playerAnchor = '        return new LocalPlayback(service, this, player, cacheMaxSize, autoUpdateMetadata);'
    source = replace(source, playerAnchor, `        LocalPlayback result = new LocalPlayback(service, this, player, cacheMaxSize, autoUpdateMetadata);
        if (lxClusterListener != null) {
            player.addListener(new androidx.media3.common.Player.Listener() {
                @Override public void onEvents(androidx.media3.common.Player sender, androidx.media3.common.Player.Events events) {
                    if (lxPlayer == sender && playback == result) publishLxCluster();
                }
            });
        }
        return result;`)
  }
  if (!source.includes('void updateLxClusterLyric(')) {
    const anchor = '    public void updateLxClusterArtwork(Bundle data) {'
    source = replace(source, anchor, `    private static volatile boolean lxClusterLyricsAvailable;

    public static void setLxClusterLyricsAvailable(boolean available) {
        lxClusterLyricsAvailable = available;
    }

    public static boolean hasLxClusterLyrics() {
        return lxClusterLyricsAvailable;
    }

    public void updateLxClusterLyric(String musicId, String lyric) {
        if (!lxClusterLyricsAvailable || playback == null) return;
        Track track = playback.getCurrentTrack();
        if (track == null || !musicId.equals(track.originalItem.getString("musicId"))
                || lyric.equals(track.originalItem.getString("lxClusterLyric", ""))) return;
        track.originalItem.putString("lxClusterLyric", lyric);
        publishLxCluster();
    }

${anchor}`)
    const title = '        info.putString("title", track.title);'
    source = replace(source, title, title + '\n        info.putString("lyric", track.originalItem.getString("lxClusterLyric", ""));')
  }
  const factoryOwnershipMethods = `    public static boolean isLxFactoryMediaActive() {
        MusicManager manager = lxCurrentManager.get();
        if (manager != null && (manager.service.isLxAudioFocusLost() || manager.metadata.hasLxExternalMedia())) return true;
        return lxFactoryMediaActive && (manager == null || manager.playback == null
                || !lxNativePlaying && !lxPlaybackRequested);
    }

    public static void setLxFactoryMediaActive(boolean active) {
        if (lxFactoryMediaActive == active) return;
        lxFactoryMediaActive = active;
        MusicManager manager = lxCurrentManager.get();
        if (manager != null) {
            manager.service.syncLxSteering();
            manager.publishLxCluster();
        }
    }`
  if (!source.includes('void setLxFactoryMediaActive(')) {
    const anchor = '    private boolean lxClusterActive;'
    source = replace(source, anchor, `${anchor}\n    private static volatile boolean lxFactoryMediaActive;\n\n${factoryOwnershipMethods}\n`)
    source = replace(source, '        lxClusterHandler.removeCallbacks(lxClusterProgress);\n        if (lxClusterListener == null',
      `        lxClusterHandler.removeCallbacks(lxClusterProgress);
        if (isLxFactoryMediaActive()) {
            clearLxCluster();
            return;
        }
        if (lxClusterListener == null`)
    source = replace(source, '    public void onPlay() {', '    public void onPlay() {\n        service.onLxPlaybackStarted();')
    const focus = '    public void onAudioFocusChange(boolean permanent, boolean paused, boolean ducking) {'
    source = replace(source, focus, focus + '\n        if (paused && !ducking) service.onLxAudioFocusLost();')
    source = replace(source, '    private String playState = null;\n', '')
    source = replace(source, /        String playState = Utils\.isPlaying\(state\)[\s\S]+?(?=        \/\/ if \(playback.shouldAutoUpdateMetadata\(\)\))/.exec(source)?.[0], '')
  }
  // Migrate already-patched dependencies: an observation never pauses a player.
  const ownershipMethods = /    public static boolean isLxFactoryMediaActive\(\) \{[\s\S]*?\n    \}\n\n    public static void setLxFactoryMediaActive\(boolean active\) \{[\s\S]*?\n    \}/
  if (!ownershipMethods.test(source)) throw new Error('LX observation methods not found')
  source = source.replace(ownershipMethods, factoryOwnershipMethods)
  if (!source.includes('boolean handleLxSteeringKey(')) {
    const anchor = '    public static boolean isLxFactoryMediaActive() {'
    source = replace(source, anchor, `    public static boolean handleLxSteeringKey(android.view.KeyEvent event) {
        MusicManager manager = lxCurrentManager.get();
        return manager != null && manager.service.handleLxActivityKey(event);
    }

${anchor}`)
  }
  source = source.replace('        if (lxFactoryMediaActive) {', '        if (isLxFactoryMediaActive()) {')
  source = source.replace('if (permanent && paused) service.onLxAudioFocusLost();',
    'if (paused && !ducking) service.onLxAudioFocusLost();')
  if (!source.includes('volatile boolean lxNativePlaying;')) {
    source = replace(source, '    private static volatile boolean lxFactoryMediaActive;',
      '    private static volatile boolean lxFactoryMediaActive;\n    private static volatile boolean lxNativePlaying;')
    source = replace(source, '    public void onStateChange(int state) {',
      '    public void onStateChange(int state) {\n        lxNativePlaying = Utils.isPlaying(state);')
  }
  if (!source.includes('boolean isLxPlaybackActive()')) {
    source = replace(source, '    public static boolean isLxFactoryMediaActive() {',
      `    public static boolean isLxPlaybackActive() {
        MusicManager manager = lxCurrentManager.get();
        return (lxNativePlaying || lxPlaybackRequested) && manager != null && !manager.service.isLxAudioFocusLost();
    }

    public static boolean isLxFactoryMediaActive() {`)
  }
  if (!source.includes('boolean setLxExternalMedia(')) {
    const anchor = '    public static boolean isLxPlaybackActive() {'
    source = replace(source, anchor, `    private static volatile boolean lxPlaybackRequested;

    // One MediaSession/token, with metadata and transport owned by the current player.
    public static boolean setLxExternalMedia(android.support.v4.media.MediaMetadataCompat info,
            android.support.v4.media.session.PlaybackStateCompat state,
            java.util.function.Consumer<String> transport) {
        MusicManager manager = lxCurrentManager.get();
        if (manager == null || (info != null && isLxPlaybackActive())) return false;
        manager.metadata.setLxExternalMedia(info, state, transport);
        return info != null;
    }

    public void beginLxPlayback() {
        lxPlaybackRequested = true;
        service.onLxPlaybackStarted();
        metadata.setLxExternalMedia(null, null, null);
    }

${anchor}`)
    source = replace(source, '    public void onStateChange(int state) {',
      '    public void onStateChange(int state) {\n        if (!Utils.isPlaying(state)) lxPlaybackRequested = false;')
    source = replace(source, '    public void destroy() {',
      '    public void destroy() {\n        lxNativePlaying = false;\n        lxPlaybackRequested = false;')
  }
  // Upgrade the existing patch too: OEM ownership is not a user pause command.
  source = source.replace('manager.service.emit(MusicEvents.BUTTON_PAUSE, null);',
    'manager.service.emit("lx-factory-media-pause", null);')

  // A paused LX track retains its transport target. Playback state is not source selection.
  if (!source.includes('boolean isLxTransportOwner()')) {
    source = replace(source, '    private static volatile boolean lxPlaybackRequested;', `    private static volatile boolean lxPlaybackRequested;
    private static volatile boolean lxOwnsTransport;
    private static volatile long lxOwnerRevision;

    public static boolean isLxTransportOwner() { return lxOwnsTransport; }
    public static long getLxOwnerRevision() { return lxOwnerRevision; }

    private static void setLxTransportOwner(boolean owned) {
        if (lxOwnsTransport == owned) return;
        lxOwnsTransport = owned;
        lxOwnerRevision++;
        MusicManager manager = lxCurrentManager.get();
        if (manager != null && manager.service.handler != null) {
            Bundle state = new Bundle();
            state.putBoolean("owned", owned);
            state.putDouble("revision", lxOwnerRevision);
            manager.service.emit("lx-media-owner", state);
            manager.service.syncLxSteering();
        }
    }

    public static void yieldLxTransport() { setLxTransportOwner(false); }

    public static void onLxFactorySourceSelected() {
        MusicManager manager = lxCurrentManager.get();
        long revision = lxOwnerRevision;
        if (manager != null && manager.service.handler != null) manager.service.handler.post(() -> {
            if (revision == lxOwnerRevision && !lxNativePlaying && !lxPlaybackRequested) yieldLxTransport();
        });
    }`);
    source = replace(source, '    public void beginLxPlayback() {',
      '    public void beginLxPlayback() {\n        setLxTransportOwner(true);');
    source = replace(source, '    public void onPlay() {',
      '    public void onPlay() {\n        setLxTransportOwner(true);');
    source = replace(source, '    public void onStop() {',
      '    public void onStop() {\n        yieldLxTransport();');
    source = replace(source, '    public void destroy() {',
      '    public void destroy() {\n        yieldLxTransport();');
    source = replace(source, '        if (paused && !ducking) service.onLxAudioFocusLost();',
      '        if (paused && !ducking) { yieldLxTransport(); service.onLxAudioFocusLost(); }');
  }
  // Refresh this method after the older patch migration above, including repeat applications.
  source = replace(source, '        return lxFactoryMediaActive && (manager == null || manager.playback == null',
    '        if (isLxTransportOwner()) return false;\n        return lxFactoryMediaActive && (manager == null || manager.playback == null');
  source = source.replace('(info != null && isLxPlaybackActive())',
    '(info != null && (isLxPlaybackActive() || isLxTransportOwner()))');

  fs.writeFileSync(musicManager, source)

  const musicBinder = path.join(path.dirname(musicManager), 'MusicBinder.java')
  let binderSource = fs.readFileSync(musicBinder, 'utf8').replace(/\r\n/g, '\n')
  if (!binderSource.includes('void updateLxClusterArtwork(Bundle data)')) {
    const anchor = '    public void clearNowPlayingMetadata() {'
    binderSource = replace(binderSource, anchor, `    public void updateLxClusterArtwork(Bundle data) {
        manager.updateLxClusterArtwork(data);
    }

${anchor}`)
  }
  if (!binderSource.includes('void updateLxClusterLyric(')) {
    const anchor = '    public void updateLxClusterArtwork(Bundle data) {'
    binderSource = replace(binderSource, anchor, `    public void updateLxClusterLyric(String musicId, String lyric) {
        manager.updateLxClusterLyric(musicId, lyric);
    }

${anchor}`)
  }
  if (!binderSource.includes('void updateLxSessionLyrics(')) {
    const anchor = '    public void updateLxClusterLyric(String musicId, String lyric) {'
    binderSource = replace(binderSource, anchor, `    public void updateLxSessionLyrics(String musicId, String lyrics) {
        manager.getMetadata().updateLxSessionLyrics(musicId, lyrics);
    }

${anchor}`)
  }
  fs.writeFileSync(musicBinder, binderSource)
  const musicModule = path.join(path.dirname(musicManager), '../module/MusicModule.java')
  let bridge = fs.readFileSync(musicModule, 'utf8').replace(/\r\n/g, '\n')
  if (!bridge.includes('void getLxCurrentTrack(')) {
    const anchor = '    @ReactMethod\n    public void getCurrentTrack(final Promise callback) {'
    bridge = replace(bridge, anchor, `    @ReactMethod
    public void getLxCurrentTrack(final Promise callback) {
        waitForConnection(() -> {
            Track track = binder.getPlayback().getCurrentTrack();
            callback.resolve(track == null ? null : Arguments.fromBundle(track.originalItem));
        });
    }

${anchor}`)
    fs.writeFileSync(musicModule, bridge)
  }
  if (!bridge.includes('binder.updateLxClusterArtwork(data);')) {
    const anchor = '            binder.updateNowPlayingMetadata(metadata, isPlaying);'
    bridge = replace(bridge, anchor, anchor + '\n            binder.updateLxClusterArtwork(data);')
    fs.writeFileSync(musicModule, bridge)
  }
  if (!bridge.includes('void updateLxClusterLyric(')) {
    const imports = 'import com.guichaguri.trackplayer.service.MusicBinder;'
    bridge = replace(bridge, imports, imports + '\nimport com.guichaguri.trackplayer.service.MusicManager;')
    const anchor = '    @ReactMethod\n    public void updateNowPlayingTitles('
    bridge = replace(bridge, anchor, `    @ReactMethod
    public void hasLxClusterLyrics(Promise callback) {
        callback.resolve(MusicManager.hasLxClusterLyrics());
    }

    @ReactMethod
    public void updateLxClusterLyric(String musicId, String lyric, Promise callback) {
        if (!MusicManager.hasLxClusterLyrics()) {
            callback.resolve(false);
            return;
        }
        waitForConnection(() -> {
            binder.updateLxClusterLyric(musicId, lyric);
            callback.resolve(MusicManager.hasLxClusterLyrics());
        });
    }

${anchor}`)
    fs.writeFileSync(musicModule, bridge)
  }
  if (!bridge.includes('void updateLxSessionLyrics(')) {
    const anchor = '    @ReactMethod\n    public void updateNowPlayingTitles('
    bridge = replace(bridge, anchor, `    @ReactMethod
    public void updateLxSessionLyrics(String musicId, String lyrics, Promise callback) {
        waitForConnection(() -> {
            binder.updateLxSessionLyrics(musicId, lyrics);
            callback.resolve(null);
        });
    }

${anchor}`)
    fs.writeFileSync(musicModule, bridge)
  }
  const equalizerControls = `        int length = values.size();
        if (length != 10 && (length > 40 || length % 4 != 0)) {
            promise.reject("E_EQUALIZER", "Expected ten graphic gains or up to ten parametric bands");
            return;
        }
        double[] gains = new double[length];`
  if (bridge.includes('Expected ten EQ gains')) {
    bridge = replace(bridge, `        double[] gains = new double[10];
        if (values.size() != gains.length) {
            promise.reject("E_EQUALIZER", "Expected ten EQ gains");
            return;
        }`, equalizerControls)
    fs.writeFileSync(musicModule, bridge)
  }
  if (bridge.includes('void setLxEqualizer(') && !bridge.includes('double extraDb, boolean oem, boolean bassDynamics, double separation, double space, Promise promise)')) {
    bridge = replace(bridge, /void setLxEqualizer\(boolean enabled, ReadableArray values(?:, double extraDb(?:, boolean oem(?:, boolean bassDynamics)?)?)?, Promise promise\)/.exec(bridge)?.[0], 'void setLxEqualizer(boolean enabled, ReadableArray values, double extraDb, boolean oem, boolean bassDynamics, double separation, double space, Promise promise)')
    bridge = replace(bridge, /MusicManager\.setLxEqualizer\(enabled, gains(?:, extraDb(?:, oem(?:, bassDynamics)?)?)?\);/.exec(bridge)?.[0], 'MusicManager.setLxEqualizer(enabled, gains, extraDb, oem, bassDynamics, separation, space);')
    fs.writeFileSync(musicModule, bridge)
  }
  if (!bridge.includes('void setLxEqualizer(')) {
    const anchor = '    @ReactMethod\n    public void setupPlayer('
    fs.writeFileSync(musicModule, replace(bridge.replace(/\r\n/g, '\n'), anchor, `    @ReactMethod
    public void setLxEqualizer(boolean enabled, ReadableArray values, double extraDb, boolean oem, boolean bassDynamics, double separation, double space, Promise promise) {
${equalizerControls}
        for (int i = 0; i < gains.length; i++) {
            if (values.getType(i) == com.facebook.react.bridge.ReadableType.Number) gains[i] = values.getDouble(i);
        }
        com.facebook.react.bridge.UiThreadUtil.runOnUiThread(() -> {
            try {
                com.guichaguri.trackplayer.service.MusicManager.setLxEqualizer(enabled, gains, extraDb, oem, bassDynamics, separation, space);
                promise.resolve(null);
            } catch (RuntimeException error) {
                promise.reject("E_EQUALIZER", error);
            }
        });
    }

` + anchor))
  }
  let spatialBridge = fs.readFileSync(musicModule, 'utf8')
  if (!spatialBridge.includes('void setLxSpatial(')) {
    const anchor = '    @ReactMethod\n    public void setupPlayer('
    const method = `    @ReactMethod
    public void setLxSpatial(double balance, double reverb, Promise promise) {
        com.facebook.react.bridge.UiThreadUtil.runOnUiThread(() -> {
            try {
                com.guichaguri.trackplayer.service.MusicManager.setLxSpatial(balance, reverb);
                promise.resolve(null);
            } catch (RuntimeException error) {
                promise.reject("E_EQUALIZER", error);
            }
        });
    }

`
    fs.writeFileSync(musicModule, replace(spatialBridge.replace(/\r\n/g, '\n'), anchor, method + anchor))
  }
  let audioBridge = fs.readFileSync(musicModule, 'utf8').replace(/\r\n/g, '\n')
  audioBridge = audioBridge.replace('com.guichaguri.trackplayer.service.LxEqualizerAudioProcessor.configureSpatial(balance, reverb);',
    'com.guichaguri.trackplayer.service.MusicManager.setLxSpatial(balance, reverb);')
  if (!audioBridge.includes('void setLxDecoderOptions(')) {
    const anchor = '    @ReactMethod\n    public void setupPlayer('
    audioBridge = replace(audioBridge, anchor, `    @ReactMethod
    public void setLxDecoderOptions(boolean floatOutput, boolean softwareDecoder, Promise promise) {
        MusicManager.setLxDecoderOptions(floatOutput, softwareDecoder);
        promise.resolve(null);
    }

    @ReactMethod
    public void setLxLoudnessControls(double maxBoost, ReadableMap input, Promise promise) {
        java.util.Map<String, Double> offsets = new java.util.HashMap<>();
        com.facebook.react.bridge.ReadableMapKeySetIterator keys = input.keySetIterator();
        while (keys.hasNextKey()) {
            String source = keys.nextKey();
            if (input.getType(source) == com.facebook.react.bridge.ReadableType.Number) offsets.put(source, input.getDouble(source));
        }
        com.guichaguri.trackplayer.service.LxLoudnessAudioProcessor.setControls(maxBoost, offsets);
        promise.resolve(null);
    }

` + anchor)
  }
  fs.writeFileSync(musicModule, audioBridge)
  let bridgeWithEq = fs.readFileSync(musicModule, 'utf8').replace(/\r\n/g, '\n')
  if (bridgeWithEq.includes('void setLxEqualizerBypass(boolean bypass)')) {
    bridgeWithEq = replace(bridgeWithEq, 'void setLxEqualizerBypass(boolean bypass)', 'void setLxEqualizerBypass(boolean bypass, boolean matchLevel)')
    bridgeWithEq = replace(bridgeWithEq, 'LxEqualizerAudioProcessor.setBypass(bypass);', 'LxEqualizerAudioProcessor.setBypass(bypass, matchLevel);')
    fs.writeFileSync(musicModule, bridgeWithEq)
  }
  if (!bridgeWithEq.includes('void getLxAudioMeter(')) {
    const anchor = '    @ReactMethod\n    public void setupPlayer('
    fs.writeFileSync(musicModule, replace(bridgeWithEq, anchor, `    @ReactMethod
    public void getLxAudioMeter(boolean enabled, Promise promise) {
        com.guichaguri.trackplayer.service.LxEqualizerAudioProcessor.Meter meter =
                com.guichaguri.trackplayer.service.LxEqualizerAudioProcessor.readMeter(enabled);
        if (meter == null) {
            promise.resolve(null);
            return;
        }
        com.facebook.react.bridge.WritableArray data = com.facebook.react.bridge.Arguments.createArray();
        for (double value : meter.readings) data.pushDouble(value);
        promise.resolve(data);
    }

    @ReactMethod
    public void setLxEqualizerBypass(boolean bypass, boolean matchLevel) {
        com.guichaguri.trackplayer.service.LxEqualizerAudioProcessor.setBypass(bypass, matchLevel);
    }

    @ReactMethod
    public void isLxNetworkConnected(Promise promise) {
        android.net.ConnectivityManager connectivity = (android.net.ConnectivityManager)
                getReactApplicationContext().getSystemService(android.content.Context.CONNECTIVITY_SERVICE);
        promise.resolve(connectivity == null || connectivity.getActiveNetwork() != null);
    }

` + anchor))
  }
  let withMeter = fs.readFileSync(musicModule, 'utf8').replace(/\r\n/g, '\n')
  if (!withMeter.includes('void setLxFactoryMediaActive(')) {
    const anchor = '    @ReactMethod\n    public void setupPlayer('
    withMeter = replace(withMeter, anchor, `    @ReactMethod
    public void setLxFactoryMediaActive(boolean active) {
        com.facebook.react.bridge.UiThreadUtil.runOnUiThread(
                () -> MusicManager.setLxFactoryMediaActive(active));
    }

${anchor}`)
    fs.writeFileSync(musicModule, withMeter)
  }
  if (!withMeter.includes('void isLxAudioFullyCached(')) {
    const anchor = '    @ReactMethod\n    public void isCached('
    fs.writeFileSync(musicModule, replace(withMeter.replace(/\r\n/g, '\n'), anchor, `    @ReactMethod
    public void isLxAudioFullyCached(String url, Promise promise) {
        waitForConnection(() -> {
            if (binder.getPlayback() instanceof com.guichaguri.trackplayer.service.player.LocalPlayback) {
                ((com.guichaguri.trackplayer.service.player.LocalPlayback) binder.getPlayback()).isLxAudioFullyCached(url, promise);
            } else {
                promise.resolve(false);
            }
        });
    }

` + anchor))
  }
    let sourcePreload = fs.readFileSync(musicModule, 'utf8').replace(/\r\n/g, '\n')
    if (!sourcePreload.includes('void preloadLxAudio(')) {
      sourcePreload = replace(sourcePreload, '    @ReactMethod\n    public void isCached(', `    @ReactMethod
    public void preloadLxAudio(String url, ReadableMap headers, Promise promise) {
        waitForConnection(() -> {
            if (binder.getPlayback() instanceof com.guichaguri.trackplayer.service.player.LocalPlayback) {
                java.util.Map<String, String> values = new java.util.HashMap<>();
                for (java.util.Map.Entry<String, Object> entry : headers.toHashMap().entrySet()) values.put(entry.getKey(), String.valueOf(entry.getValue()));
                ((com.guichaguri.trackplayer.service.player.LocalPlayback) binder.getPlayback()).preloadLxAudio(url, values, promise);
            } else promise.resolve(false);
        });
    }

    @ReactMethod
    public void isCached(`)
      fs.writeFileSync(musicModule, sourcePreload)
    }
  let connectionBridge = fs.readFileSync(musicModule, 'utf8').replace(/\r\n/g, '\n')
  if (!connectionBridge.includes('private void readConnectedPlayer(')) {
    connectionBridge = replace(connectionBridge, `    /**
     * Waits for a connection to the service and/or runs the {@link Runnable} in the player thread
     */
    private void waitForConnection(Runnable r) {
        if(binder != null) {
            binder.post(r);
            return;
        } else {
            initCallbacks.add(r);
        }

        if(connecting) return;

        ReactApplicationContext context = getReactApplicationContext();

        // Binds the service to get a MediaWrapper instance
        Intent intent = new Intent(context, MusicService.class);
        context.startService(intent);
        intent.setAction(Utils.CONNECT_INTENT);
        context.bindService(intent, this, 0);

        connecting = true;
    }`, `    private void waitForConnection(Promise callback, Runnable action) {
        // The player and ServiceConnection callbacks share the main looper.
        com.facebook.react.bridge.UiThreadUtil.runOnUiThread(() -> {
            if (binder != null) {
                action.run();
                return;
            }

            if (!connecting) {
                ReactApplicationContext context = getReactApplicationContext();
                Intent intent = new Intent(context, MusicService.class);
                try {
                    if (context.startService(intent) == null) {
                        callback.reject("E_PLAYER_UNAVAILABLE", "Could not start the playback service");
                        return;
                    }
                    intent.setAction(Utils.CONNECT_INTENT);
                    connecting = context.bindService(intent, this, 0);
                } catch (IllegalStateException | SecurityException error) {
                    callback.reject("E_PLAYER_UNAVAILABLE", error);
                    return;
                }
                if (!connecting) {
                    callback.reject("E_PLAYER_UNAVAILABLE", "Could not bind to the playback service");
                    return;
                }
            }

            initCallbacks.add(() -> {
                if (binder == null) {
                    callback.reject("E_PLAYER_UNAVAILABLE", "The playback service disconnected");
                    return;
                }
                action.run();
            });
        });
    }

    private void readConnectedPlayer(Promise callback, int disconnectedValue, Runnable action) {
        com.facebook.react.bridge.UiThreadUtil.runOnUiThread(() -> {
            if (binder == null) {
                callback.resolve(disconnectedValue);
                return;
            }
            action.run();
        });
    }`)
    connectionBridge = replace(connectionBridge, '            binder.post(initCallbacks.remove());',
      '            initCallbacks.remove().run();')
    for (const method of ['getPosition', 'getDuration', 'getBufferedPosition']) {
      const signature = `    public void ${method}(final Promise callback) {\n`
      connectionBridge = replace(connectionBridge, signature + '        waitForConnection(() -> {',
        signature + '        readConnectedPlayer(callback, 0, () -> {')
    }
    connectionBridge = replace(connectionBridge, `    public void getState(final Promise callback) {
        if (binder == null) {
            callback.resolve(PlaybackStateCompat.STATE_NONE);
        } else {
            waitForConnection(() -> callback.resolve(binder.getPlayback().getState()));
        }
    }`, `    public void getState(final Promise callback) {
        readConnectedPlayer(callback, PlaybackStateCompat.STATE_NONE,
                () -> callback.resolve(binder.getPlayback().getState()));
    }`)
    const promiseMethod = /(^    public void \w+\([^\n]*\bPromise (\w+)\) \{\n)([\s\S]*?)(?=^    \})/gm
    connectionBridge = connectionBridge.replace(promiseMethod, (method, signature, promise, body) =>
      signature + body.replaceAll('waitForConnection(() ->', `waitForConnection(${promise}, () ->`))
    if (connectionBridge.includes('waitForConnection(() ->')) {
      throw new Error('LX playback service patch could not locate the promise for a bridge call')
    }
    fs.writeFileSync(musicModule, connectionBridge)
  }
  const exoPlayback = path.join(path.dirname(musicManager), 'player/ExoPlayback.java')
  let exoSource = fs.readFileSync(exoPlayback, 'utf8').replace(/\r\n/g, '\n')
  // Media3 can echo AUDIO_FOCUS_LOSS when pause is repeated after losing focus.
  // An already-paused engine needs no second playWhenReady update.
  if (!exoSource.includes('manager.beginLxPlayback();')) {
    exoSource = replace(exoSource, '    public void play() {',
      '    public void play() {\n        manager.beginLxPlayback();');
    fs.writeFileSync(exoPlayback, exoSource)
  }
  const pauseBody = '    public void pause() {\n        player.setPlayWhenReady(false);\n    }'
  if (exoSource.includes(pauseBody)) {
    fs.writeFileSync(exoPlayback, replace(exoSource, pauseBody,
      '    public void pause() {\n        if (player.getPlayWhenReady()) player.setPlayWhenReady(false);\n    }'))
  } else if (!exoSource.includes('if (player.getPlayWhenReady()) player.setPlayWhenReady(false);')) {
    throw new Error('LX playback pause patch: upstream method changed')
  }
  const localPlayback = path.join(path.dirname(musicManager), 'player/LocalPlayback.java')
  let playback = fs.readFileSync(localPlayback, 'utf8')
  if (!playback.includes('void isLxAudioFullyCached(')) {
    const anchor = '    public void isCached('
    playback = replace(playback, anchor, `    public void isLxAudioFullyCached(String url, Promise promise) {
        long length = cache == null ? C.LENGTH_UNSET :
                androidx.media3.datasource.cache.ContentMetadata.getContentLength(cache.getContentMetadata(url));
        promise.resolve(length > 0 && cache.isCached(url, 0, length));
    }

` + anchor)
  }
    if (!playback.includes('void preloadLxAudio(')) {
      playback = replace(playback, '    public void isCached(', `    private final java.util.concurrent.atomic.AtomicReference<androidx.media3.datasource.cache.CacheWriter> lxPreload = new java.util.concurrent.atomic.AtomicReference<>();
    public void preloadLxAudio(String url, java.util.Map<String, String> headers, Promise promise) {
        if (cache == null || !url.startsWith("https://") && !url.startsWith("http://")) { promise.resolve(false); return; }
        final long count = 128 * 1024;
        if (cache.isCached(url, 0, count)) { promise.resolve(true); return; }
        androidx.media3.datasource.DefaultHttpDataSource.Factory http = new androidx.media3.datasource.DefaultHttpDataSource.Factory()
            .setConnectTimeoutMs(3000).setReadTimeoutMs(3000).setAllowCrossProtocolRedirects(true).setDefaultRequestProperties(headers);
        CacheDataSource source = new CacheDataSource.Factory().setCache(cache).setUpstreamDataSourceFactory(http)
            .setFlags(CacheDataSource.FLAG_IGNORE_CACHE_ON_ERROR).createDataSource();
        androidx.media3.datasource.cache.CacheWriter writer = new androidx.media3.datasource.cache.CacheWriter(source,
            new androidx.media3.datasource.DataSpec.Builder().setUri(url).setLength(count).build(), null, null);
        androidx.media3.datasource.cache.CacheWriter previous = lxPreload.getAndSet(writer);
        if (previous != null) previous.cancel();
        new Thread(() -> {
            try { writer.cache(); promise.resolve(true); }
            catch (Exception ignored) { promise.resolve(false); }
            finally { lxPreload.compareAndSet(writer, null); }
        }, "lx-audio-preload").start();
    }

    public void isCached(`)
    }
    if (!playback.includes('if(!prepared || player.getPlaybackState() == Player.STATE_IDLE)')) {
    playback = replace(playback, 'if(!prepared) {', 'if(!prepared || player.getPlaybackState() == Player.STATE_IDLE) {')
  }
  fs.writeFileSync(localPlayback, playback)

  // LX already registers media callbacks during app initialization. Running that registration
  // as a Headless JS task holds React Native's process-wide wake lock until service destruction.
  const musicService = path.join(path.dirname(musicManager), 'MusicService.java')
  let service = fs.readFileSync(musicService, 'utf8').replace(/\r\n/g, '\n')
  if (service.includes('class MusicService extends HeadlessJsTaskService')) {
    service = replace(service, 'import android.content.Intent;', 'import android.app.Service;\nimport android.content.Intent;')
    service = replace(service, 'class MusicService extends HeadlessJsTaskService', 'class MusicService extends Service')
    service = service.replace(/import com\.facebook\.react\.[^\n]+;\n/g, '')
    service = service.replace('import androidx.media.session.MediaButtonReceiver;\n', '')
    service = replace(service, /    @Nullable\n    @Override\n    protected HeadlessJsTaskConfig[\s\S]+?(?=    public void emit)/.exec(service)?.[0], '')
    service = replace(service, /    private void onStartForeground\(\) \{[\s\S]+?(?=    @Nullable)/.exec(service)?.[0], '')
    service = replace(service, /        if\(intent != null && Intent.ACTION_MEDIA_BUTTON[\s\S]+?(?=    @Override\n    public void onDestroy)/.exec(service)?.[0], `        if (intent != null && Intent.ACTION_MEDIA_BUTTON.equals(intent.getAction())) {
            if (manager == null) {
                // The receiver may use startForegroundService even after LX was closed.
                String channel = Utils.getNotificationChannel(this);
                startForeground(1, new NotificationCompat.Builder(this, channel).build());
                stopSelf(startId);
            } else {
                manager.getMetadata().handleMediaButton(intent);
            }
        } else if (manager == null) {
            manager = new MusicManager(this);
            handler = new Handler();
        }
        return START_NOT_STICKY;
    }

`)
  }
  service = service.replace('return super.onBind(intent);', 'return null;')
  if (!service.includes('extends androidx.media.MediaBrowserServiceCompat')) {
    service = replace(service, 'public class MusicService extends Service',
      'public class MusicService extends androidx.media.MediaBrowserServiceCompat')
    service = replace(service, 'return null;\n    }\n\n    @Override\n    public int onStartCommand',
      'return super.onBind(intent);\n    }\n\n    @Override\n    public int onStartCommand')
    service = replace(service, 'public class MusicService extends androidx.media.MediaBrowserServiceCompat {', `public class MusicService extends androidx.media.MediaBrowserServiceCompat {

    private static final String LX_ROOT = "lx_music";
    private static final String LX_OPEN = "lx_music_open";

    @Override public void onCreate() {
        super.onCreate();
        handler = new Handler(android.os.Looper.getMainLooper());
        manager = new MusicManager(this);
        setSessionToken(manager.getMetadata().getSession().getSessionToken());
    }

    @Override public BrowserRoot onGetRoot(String clientPackageName, int clientUid, Bundle rootHints) {
        String[] packages = getPackageManager().getPackagesForUid(clientUid);
        if (packages == null || !java.util.Arrays.asList(packages).contains(clientPackageName)) return null;
        return new BrowserRoot(LX_ROOT, null);
    }

    @Override public void onLoadChildren(String parentId,
            Result<java.util.List<android.support.v4.media.MediaBrowserCompat.MediaItem>> result) {
        if (!LX_ROOT.equals(parentId)) {
            result.sendResult(java.util.Collections.emptyList());
            return;
        }
        android.support.v4.media.MediaDescriptionCompat item =
            new android.support.v4.media.MediaDescriptionCompat.Builder()
                .setMediaId(LX_OPEN).setTitle("LX Music")
                .setIconUri(android.net.Uri.parse("android.resource://" + getPackageName() + "/mipmap/ic_launcher"))
                .build();
        result.sendResult(java.util.Collections.singletonList(new android.support.v4.media.MediaBrowserCompat.MediaItem(
            item, android.support.v4.media.MediaBrowserCompat.MediaItem.FLAG_PLAYABLE)));
    }

    public boolean openLxSource(String mediaId) {
        if (!LX_OPEN.equals(mediaId)) return false;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, android.net.Uri.parse("lxmusic://player/open"))
                .setPackage(getPackageName()).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP));
        } catch (RuntimeException error) {
            android.util.Log.w("LXMediaSource", "Host could not open LX", error);
        }
        return true;
    }
`)
    service = service.replace('import android.app.Service;\n', '')
    // The browser shares the playback session. Keep its token valid until onDestroy.
    service = service.replace('            destroy();\n            stopSelf();', '            stopSelf();')
  } else {
    service = service.replace('return null;\n    }\n\n    @Override\n    public int onStartCommand', 'return super.onBind(intent);\n    }\n\n    @Override\n    public int onStartCommand')
  }
  if (!service.includes('private void startLxSteering()')) {
    service = service.replace(/    private LxSteeringInput steering;[\s\S]*?(?=    @Override public BrowserRoot)/, '')
    const anchor = '    @Override public BrowserRoot onGetRoot'
    service = replace(service, anchor, `    private LxSteeringInput steering;

    private void startLxSteering() {
        steering = new LxSteeringInput(this, key -> {
            if (key == LxSteeringInput.MODE) {
                emit("lx-media-mode", null);
                return;
            }
            if (manager == null || manager.getPlayback() == null) return;
            String event;
            switch (key) {
                case 85:
                    event = Utils.isPlaying(manager.getPlayback().getState())
                        ? com.guichaguri.trackplayer.module.MusicEvents.BUTTON_PAUSE
                        : com.guichaguri.trackplayer.module.MusicEvents.BUTTON_PLAY;
                    break;
                case 87: event = com.guichaguri.trackplayer.module.MusicEvents.BUTTON_SKIP_NEXT; break;
                case 88: event = com.guichaguri.trackplayer.module.MusicEvents.BUTTON_SKIP_PREVIOUS; break;
                default: return;
            }
            emit(event, null);
        });
        steering.start();
    }

    public void syncLxSteering(boolean playing) {
        if (steering == null) startLxSteering();
        if (steering != null) steering.setTransportEnabled(playing);
    }

${anchor}`)
    service = service.replace('        syncLxSteering(false);\n', '')
    service = replace(service, '    public void destroy() {', `    public void destroy() {
        if (steering != null) {
            steering.close();
            steering = null;
        }`)
  }
  service = service.replace('        startLxSteering();\n    }', '    }')
  if (!service.includes('emit("lx-media-source", null);')) {
    service = replace(service, '        if (!LX_OPEN.equals(mediaId)) return false;',
      '        if (!LX_OPEN.equals(mediaId)) return false;\n        emit("lx-media-source", null);')
    service = replace(service, 'android.net.Uri.parse("lxmusic://player/open")',
      'android.net.Uri.parse("lxmusic://player/source")')
  }
  if (!service.includes('boolean lxFocusLost;')) {
    const start = '    private LxSteeringInput steering;'
    const end = '    @Override public BrowserRoot onGetRoot'
    service = replace(service, /    private LxSteeringInput steering;[\s\S]*?(?=    @Override public BrowserRoot onGetRoot)/.exec(service)?.[0],
      `${start}
    private boolean lxFocusLost;

    private void startLxSteering() {
        steering = new LxSteeringInput(this, key -> {
            switch (key) {
                case LxSteeringInput.MODE: emit("lx-media-mode", null); break;
                case 85: emit("lx-media-toggle", null); break;
                case 87: emit(com.guichaguri.trackplayer.module.MusicEvents.BUTTON_SKIP_NEXT, null); break;
                case 88: emit(com.guichaguri.trackplayer.module.MusicEvents.BUTTON_SKIP_PREVIOUS, null); break;
                default: break;
            }
        });
        steering.start();
    }

    public void onLxPlaybackStarted() {
        lxFocusLost = false;
    }

    public void onLxAudioFocusLost() {
        lxFocusLost = true;
        syncLxSteering();
    }

    public void syncLxSteering() {
        if (manager == null || manager.getPlayback() == null) return;
        if (steering == null) startLxSteering();
        steering.setTransportEnabled(!lxFocusLost && !MusicManager.isLxFactoryMediaActive()
                && manager.getMetadata().getSession().isActive()
                && manager.getPlayback().getCurrentTrack() != null);
    }

`)
    if (!service.includes(end)) throw new Error('LX steering patch: media browser anchor changed')
  }
  service = service.replace('private boolean lxFocusLost;', 'private volatile boolean lxFocusLost;')
  service = service.replace('steering.setTransportEnabled(!lxFocusLost &&',
    'steering.setTransportEnabled(MusicManager.isLxTransportOwner() && !lxFocusLost &&')
  if (!service.includes('boolean isLxAudioFocusLost()')) {
    service = replace(service, '    public void syncLxSteering() {',
      '    public boolean isLxAudioFocusLost() { return lxFocusLost; }\n\n    public void syncLxSteering() {')
  }
  if (!service.includes('boolean handleLxMediaSessionKey(')) {
    const anchor = '    @Override public BrowserRoot onGetRoot'
    service = replace(service, anchor, `    public boolean handleLxMediaSessionKey(android.view.KeyEvent key) {
        return steering != null && steering.handleMediaSessionKey(key);
    }

${anchor}`)
  }
  if (!service.includes('boolean handleLxActivityKey(')) {
    const anchor = '    public boolean handleLxMediaSessionKey(android.view.KeyEvent key) {'
    service = replace(service, anchor, `    public boolean handleLxActivityKey(android.view.KeyEvent key) {
        return steering != null && steering.handleActivityKey(key);
    }

${anchor}`)
  }
  if (!binderSource.includes('LX keep browser session')) {
    binderSource = replace(binderSource, '        service.destroy();\n        service.stopSelf();',
      '        // LX keep browser session valid until the service actually stops.\n        if (manager.getPlayback() != null) manager.getPlayback().stop();\n        manager.getMetadata().setActive(false);\n        service.stopSelf();')
    fs.writeFileSync(musicBinder, binderSource)
  }
  fs.writeFileSync(musicService, service)

  const metadataManager = path.join(path.dirname(musicManager), 'metadata/MetadataManager.java')
  let metadata = fs.readFileSync(metadataManager, 'utf8').replace(/\r\n/g, '\n')
  if (!metadata.includes('void updatePlaybackStateAndNotification(')) {
    const update = '        if (prevMetadata != null) session.setMetadata(prevMetadata.build());'
    metadata = replace(metadata, update, update + `
        updatePlaybackStateAndNotification(playback, playing);
    }

    public void updatePlaybackStateAndNotification(ExoPlayback playback, boolean playing) {`)
    metadata = replace(metadata, '        session.setActive(false);\n        session.release();',
      '        service.getSystemService(NotificationManager.class).cancel(1);\n        session.setActive(false);\n        session.release();')
    metadata = replace(metadata, /    private void updateNotification\(\) \{[\s\S]+?(?=    private int getIcon)/.exec(metadata)?.[0], `    public void handleMediaButton(Intent intent) {
        // A notification action can arrive through a foreground service start.
        service.startForeground(1, builder.build());
        MediaButtonReceiver.handleIntent(session, intent);
        updateNotification();
    }

    private void updateNotification() {
        NotificationManager notifications = service.getSystemService(NotificationManager.class);
        if (!session.isActive()) {
            service.stopForeground(true);
            notifications.cancel(1);
            return;
        }

        ExoPlayback playback = manager.getPlayback();
        if (playback != null && Utils.isPlaying(playback.getState())) {
            try {
                service.startForeground(1, builder.build());
                return;
            } catch (IllegalStateException e) {
                android.util.Log.w(Utils.LOG, "Playback foreground start was denied", e);
            }
        }
        service.stopForeground(false);
        notifications.notify(1, builder.build());
    }

`)
    metadata = metadata.replace('        if (active && MusicManager.isLxFactoryMediaActive()) return;\n', '')
  fs.writeFileSync(metadataManager, metadata)
  }
  if (!metadata.includes('session.setSessionActivity(')) {
    const anchor = '        builder.setContentIntent(PendingIntent.getActivity(context, 0, openApp, PendingIntent.FLAG_CANCEL_CURRENT | PendingIntent.FLAG_IMMUTABLE));'
    metadata = replace(metadata, anchor, anchor + `
        Intent openLx = new Intent(openApp).setData(Uri.parse("lxmusic://player/open"));
        session.setSessionActivity(PendingIntent.getActivity(context, 4, openLx,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));`)
  }
  if (!metadata.includes('PlaybackStateCompat.ACTION_PLAY_PAUSE;')) {
    metadata = metadata.replace('        service.syncLxSteering(playing);\n', '')
      .replace('        if (!active) service.syncLxSteering(false);\n', '')
    metadata = replace(metadata, '        session.setRatingType(ratingType);',
      '        session.setRatingType(ratingType);\n        service.syncLxSteering();')
    metadata = replace(metadata, '            for(int cap : capabilities) actions |= cap;', `            for(int cap : capabilities) actions |= cap;
            long playPause = PlaybackStateCompat.ACTION_PLAY | PlaybackStateCompat.ACTION_PAUSE;
            if ((actions & playPause) == playPause) actions |= PlaybackStateCompat.ACTION_PLAY_PAUSE;`)
    metadata = replace(metadata, '        pb.setState(playback.getState(), playback.getPosition(), playback.getRate());',
      `        int state = playback.getState();
        pb.setState(state, playback.getPosition(), Utils.isPlayingState(state) ? playback.getRate() : 0);`)
    metadata = replace(metadata, '        session.setPlaybackState(pb.build());',
      '        session.setPlaybackState(pb.build());\n        service.syncLxSteering();')
    metadata = replace(metadata, '        this.session.setActive(active);',
      '        this.session.setActive(active);\n        service.syncLxSteering();')
    metadata = replace(metadata, '    public void setActive(boolean active) {',
      '    public void setActive(boolean active) {\n        if (active && MusicManager.isLxFactoryMediaActive()) return;')
  }
  // Migrate the old activation suppression: factory information uses this same session.
  metadata = metadata.replace('        if (active && MusicManager.isLxFactoryMediaActive()) return;\n', '')
  if (!metadata.includes('boolean hasLxExternalMedia()')) {
    // All ordinary writers (including late artwork) cache LX data while the OEM owns the session.
    metadata = metadata.replaceAll('session.setMetadata(', 'writeLxMetadata(')
    metadata = metadata.replace('        session.setPlaybackState(pb.build());', '        writeLxPlaybackState(pb.build());')
    metadata = replace(metadata, '    public void setActive(boolean active) {',
      '    public void setActive(boolean active) {\n        lxOwnSessionActive = active;\n        if (hasLxExternalMedia()) active = true;')
    metadata = replace(metadata, '    public void updatePlayback(boolean playing) {',
      '    public void updatePlayback(boolean playing) {\n        if (hasLxExternalMedia()) playing = lxExternalState.getState() == PlaybackStateCompat.STATE_PLAYING;')
    for (const action of ['rewindAction', 'stopAction', 'forwardAction']) {
      metadata = metadata.replace(new RegExp('^(        )(addAction\\(' + action + ',[^\\n]+)', 'm'),
        '$1if (!hasLxExternalMedia()) $2')
    }
    metadata = replace(metadata, '    private void updateNotification() {',
      `    private void updateNotification() {
        if (hasLxExternalMedia()) {
            applyLxSessionMetadata(lxExternalMetadata);
            updatePlayback(lxExternalState.getState() == PlaybackStateCompat.STATE_PLAYING);
        }`)
    metadata = replace(metadata, '        if (playback != null && Utils.isPlaying(playback.getState())) {',
      `        if (hasLxExternalMedia() && lxExternalState.getState() == PlaybackStateCompat.STATE_PLAYING
                || !hasLxExternalMedia() && playback != null && Utils.isPlaying(playback.getState())) {`)
    metadata = replace(metadata, '    public MediaSessionCompat getSession() {', `    private MediaMetadataCompat lxOwnMetadata;
    private PlaybackStateCompat lxOwnState;
    private MediaMetadataCompat lxExternalMetadata;
    private PlaybackStateCompat lxExternalState;
    private java.util.function.Consumer<String> lxExternalTransport;
    private boolean lxOwnSessionActive;

    public boolean hasLxExternalMedia() { return lxExternalMetadata != null; }

    public boolean dispatchLxExternalTransport(String command) {
        if (!hasLxExternalMedia()) return false;
        if (lxExternalTransport != null) lxExternalTransport.accept(command);
        return true;
    }

    private void applyLxSessionMetadata(MediaMetadataCompat value) {
        session.setMetadata(value);
        builder.setContentTitle(value == null ? null : value.getString(METADATA_KEY_TITLE));
        builder.setContentText(value == null ? null : value.getString(METADATA_KEY_ARTIST));
        builder.setSubText(value == null ? null : value.getString(METADATA_KEY_ALBUM));
        builder.setLargeIcon(value == null ? (Bitmap) null : value.getBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART));
    }

    private void writeLxMetadata(MediaMetadataCompat value) {
        lxOwnMetadata = value;
        if (!hasLxExternalMedia()) applyLxSessionMetadata(value);
    }

    private void writeLxPlaybackState(PlaybackStateCompat value) {
        lxOwnState = value;
        if (!hasLxExternalMedia()) session.setPlaybackState(value);
    }

    public void setLxExternalMedia(MediaMetadataCompat info, PlaybackStateCompat state,
            java.util.function.Consumer<String> transport) {
        boolean wasExternal = hasLxExternalMedia();
        if (info == null && !wasExternal) return;
        lxExternalMetadata = info;
        lxExternalState = state;
        lxExternalTransport = transport;
        Bundle extras = new Bundle();
        extras.putString("com.lxmusic.car.ORIGIN", info == null ? "lx" : "oneos");
        session.setExtras(extras);
        if (info == null) {
            applyLxSessionMetadata(lxOwnMetadata);
            session.setPlaybackState(lxOwnState);
            session.setActive(lxOwnSessionActive);
            updatePlayback(lxOwnState != null && Utils.isPlayingState(lxOwnState.getState()));
        } else {
            applyLxSessionMetadata(info);
            session.setPlaybackState(state);
            session.setActive(true);
        }
        service.syncLxSteering();
        updateNotification();
    }

    public MediaSessionCompat getSession() {`)
  }

  if (!metadata.includes('void updateLxSessionLyrics(')) {
    const anchor = '    private void writeLxMetadata(MediaMetadataCompat value) {\n        lxOwnMetadata = value;'
    metadata = replace(metadata, anchor, `    // Use the existing LX / TrackPlayer timed lyrics metadata key for external displays.
    private static final String LX_SESSION_LYRICS = "android.media.metadata.LYRICS";
    private String lxLyricsMusicId = "";
    private String lxSessionLyrics = "";

    public void updateLxSessionLyrics(String musicId, String lyrics) {
        String text = lyrics.substring(0, Math.min(lyrics.length(), 16384));
        if (musicId.equals(lxLyricsMusicId) && text.equals(lxSessionLyrics)) return;
        lxLyricsMusicId = musicId;
        lxSessionLyrics = text;
        if (lxOwnMetadata != null && musicId.equals(lxOwnMetadata.getString(MediaMetadataCompat.METADATA_KEY_MEDIA_ID))) {
            writeLxMetadata(lxOwnMetadata);
        }
    }

    private void writeLxMetadata(MediaMetadataCompat value) {
        ExoPlayback playback = manager.getPlayback();
        Track track = playback == null ? null : playback.getCurrentTrack();
        if (value != null && track != null) {
            String id = track.originalItem.getString("musicId", "");
            boolean currentLyrics = id.equals(lxLyricsMusicId) &&
                    !track.originalItem.getString("id", "").endsWith("__//default");
            value = new MediaMetadataCompat.Builder(value)
                    .putString(MediaMetadataCompat.METADATA_KEY_MEDIA_ID, id)
                    .putString(LX_SESSION_LYRICS, currentLyrics ? lxSessionLyrics : "")
                    .build();
        }
        lxOwnMetadata = value;`)
  }

  // Keep the standard session extras, and offer an opt-in, versioned transport handshake.
  if (!metadata.includes('Bundle getLxControlCapabilities()')) {
    metadata = replace(metadata, '    public MediaSessionCompat getSession() {', `    public Bundle getLxControlCapabilities() {
        Bundle result = new Bundle();
        String owner = hasLxExternalMedia() ? "oneos:" + lxExternalMetadata.getString(MediaMetadataCompat.METADATA_KEY_MEDIA_ID).split(":")[1]
                : MusicManager.isLxTransportOwner() ? "lx" : "none";
        PlaybackStateCompat state = session.getController().getPlaybackState();
        result.putString("owner", owner);
        result.putLong("revision", MusicManager.getLxOwnerRevision());
        result.putLong("actions", "none".equals(owner) || state == null ? 0 : state.getActions());
        result.putInt("state", state == null ? PlaybackStateCompat.STATE_NONE : state.getState());
        result.putBoolean("hardwareExclusive", false);
        return result;
    }

    public MediaSessionCompat getSession() {`);
  }

  fs.writeFileSync(metadataManager, metadata)
  const buttonEvents = path.join(path.dirname(metadataManager), 'ButtonEvents.java')
  let buttons = fs.readFileSync(buttonEvents, 'utf8').replace(/\r\n/g, '\n')
  if (!buttons.includes('service.openLxSource(mediaId)')) {
    buttons = replace(buttons, '    public void onPlayFromMediaId(String mediaId, Bundle extras) {',
      '    public void onPlayFromMediaId(String mediaId, Bundle extras) {\n        if (service.openLxSource(mediaId)) return;')
  }
  if (!buttons.includes('service.handleLxMediaSessionKey(key)')) {
    const previous = /    @Override\n    public boolean onMediaButtonEvent\(android\.content\.Intent intent\) \{[\s\S]*?(?=    @Override\n    public void onPlay\(\))/.exec(buttons)?.[0]
    if (previous) buttons = replace(buttons, previous, '')
    const anchor = '    @Override\n    public void onPlay() {'
    buttons = replace(buttons, anchor, `    @Override
    public boolean onMediaButtonEvent(android.content.Intent intent) {
        android.view.KeyEvent key = intent.getParcelableExtra(android.content.Intent.EXTRA_KEY_EVENT);
        return (key != null && service.handleLxMediaSessionKey(key)) || super.onMediaButtonEvent(intent);
    }

${anchor}`)
  }
  if (!buttons.includes('dispatchLxExternalTransport("PLAY")')) {
    buttons = replace(buttons, '        return (key != null && service.handleLxMediaSessionKey(key))',
      '        if (manager.getMetadata().hasLxExternalMedia()) return super.onMediaButtonEvent(intent);\n        return (key != null && service.handleLxMediaSessionKey(key))')
    for (const [method, command] of [['onPlay()', 'PLAY'], ['onPause()', 'PAUSE'], ['onSkipToNext()', 'NEXT'], ['onSkipToPrevious()', 'PREVIOUS']]) {
      const anchor = '    public void ' + method + ' {'
      buttons = replace(buttons, anchor, anchor + '\n        if (manager.getMetadata().dispatchLxExternalTransport("' + command + '")) return;')
    }
    for (const method of ['onStop()', 'onSkipToQueueItem(long id)', 'onRewind()', 'onFastForward()', 'onSeekTo(long pos)', 'onSetRating(RatingCompat rating)']) {
      const anchor = '    public void ' + method + ' {'
      buttons = replace(buttons, anchor, anchor + '\n        if (manager.getMetadata().hasLxExternalMedia()) return;')
    }
  }
  // Hardware ownership is checked before factory forwarding. Controller TransportControls remain explicit.
  buttons = buttons.replace('        if (manager.getMetadata().hasLxExternalMedia()) return super.onMediaButtonEvent(intent);\n', '')

  if (!buttons.includes('LxMediaHandshake handshake')) {
    buttons = replace(buttons, '    private final MusicManager manager;', `    private final MusicManager manager;
    private final com.guichaguri.trackplayer.service.LxMediaHandshake handshake = new com.guichaguri.trackplayer.service.LxMediaHandshake();

    @Override public void onCommand(String command, Bundle extras, android.os.ResultReceiver reply) {
        if (handshake.handle(command, extras, reply, manager.getMetadata()::getLxControlCapabilities, action -> {
            switch (action) {
                case "PLAY": onPlay(); break;
                case "PAUSE": onPause(); break;
                case "NEXT": onSkipToNext(); break;
                case "PREVIOUS": onSkipToPrevious(); break;
                default: break;
            }
        })) return;
        super.onCommand(command, extras, reply);
    }`);
  }
  fs.copyFileSync(path.join(__dirname, 'scripts/android/LxMediaHandshake.java'),
    path.join(path.dirname(musicManager), 'LxMediaHandshake.java'));

  fs.writeFileSync(buttonEvents, buttons)
}
