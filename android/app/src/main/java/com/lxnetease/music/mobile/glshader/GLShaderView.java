package com.lxnetease.music.mobile.glshader;

import android.content.Context;
import android.database.ContentObserver;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.opengl.GLSurfaceView;
import android.view.MotionEvent;
import android.view.Choreographer;
import android.net.Uri;
import com.facebook.drawee.backends.pipeline.Fresco;
import com.facebook.imagepipeline.common.ResizeOptions;
import com.facebook.imagepipeline.request.ImageRequestBuilder;
import com.facebook.imagepipeline.datasource.BaseBitmapDataSubscriber;
import com.facebook.imagepipeline.image.CloseableImage;
import com.facebook.common.references.CloseableReference;
import com.facebook.datasource.DataSource;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import com.facebook.react.bridge.LifecycleEventListener;
import com.facebook.react.bridge.ReactContext;

import java.io.File;
import java.io.FileWriter;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * GLShaderView - GLES20 全屏 shader 渲染 View (Mineradio 同架构)
 * 原生 GLSurfaceView + renderer, 触摸在原生内部处理
 */
public class GLShaderView extends GLSurfaceView implements LifecycleEventListener {

  private final GLShaderRenderer renderer;
  private boolean interactive = false;
  private int maxRenderWidth = 0;
  private boolean lifecycleRegistered = false;
  private boolean requestedAnimating = true, hostActive = true, animationRunning = true;
  private final ContentObserver motionSettings = new ContentObserver(new Handler(Looper.getMainLooper())) {
    @Override public void onChange(boolean selfChange) { updateAnimation(); }
  };
  private int maxFps = 0, artworkGeneration = 0;
  private long lastFrameNs = 0;
  private String artwork = "";
  private DataSource<CloseableReference<CloseableImage>> artworkRequest;
  private static final ExecutorService COLORS = Executors.newSingleThreadExecutor(r -> {
    Thread t = new Thread(r, "LXCoverColors"); t.setDaemon(true); return t;
  });
  private final Choreographer.FrameCallback frame = new Choreographer.FrameCallback() {
    @Override public void doFrame(long now) {
      if (!isAttachedToWindow() || !animationRunning || maxFps <= 0) return;
      if (now - lastFrameNs >= 1000000000L / maxFps) { lastFrameNs = now; requestRender(); }
      Choreographer.getInstance().postFrameCallback(this);
    }
  };

  public static void fileLog(String msg) {
    com.lxnetease.music.mobile.logger.NativeLoggerModule.write("GLShader", "DEBUG", msg);
  }

  public GLShaderView(Context context) {
    super(context);
    setEGLContextClientVersion(2);
    setPreserveEGLContextOnPause(true);
    // 支持 alpha 通道(半透明背景)
    setEGLConfigChooser(8, 8, 8, 8, 16, 0);
    renderer = new GLShaderRenderer();
    setRenderer(renderer);
    setRenderMode(GLSurfaceView.RENDERMODE_CONTINUOUSLY);
    // 确保能接收触摸事件
    setClickable(false);
    setFocusable(false);
  }

  public GLShaderRenderer getRenderer() {
    return renderer;
  }

  public void setInteractive(boolean interactive) {
    this.interactive = interactive;
    setClickable(interactive);
  }

  public void setAnimating(boolean animate) {
    requestedAnimating = animate;
    updateAnimation();
  }
  private void updateAnimation() {
    boolean reduced = Settings.Global.getFloat(getContext().getContentResolver(), Settings.Global.TRANSITION_ANIMATION_SCALE, 1f) == 0f;
    boolean animate = requestedAnimating && hostActive && !reduced;
    animationRunning = animate;
    renderer.setAnimating(animate);
    Choreographer.getInstance().removeFrameCallback(frame);
    setRenderMode(animate && maxFps <= 0 ? RENDERMODE_CONTINUOUSLY : RENDERMODE_WHEN_DIRTY);
    if (animate && maxFps > 0 && isAttachedToWindow()) Choreographer.getInstance().postFrameCallback(frame);
    requestRender();
  }

  public void setMaxFps(int value) { maxFps = value <= 0 ? 0 : Math.max(10, Math.min(60, value)); updateAnimation(); }

  public void setArtwork(String value) {
    String next = value == null ? "" : value;
    if (next.equals(artwork)) return;
    artwork = next; artworkGeneration++;
    if (artworkRequest != null) { artworkRequest.close(); artworkRequest = null; }
    if (next.isEmpty()) { renderer.setCoverColors(CoverPalette.defaults()); requestRender(); return; }
    final int generation = artworkGeneration;
    try {
      Uri uri = next.startsWith("/") ? Uri.fromFile(new File(next)) : Uri.parse(next);
      artworkRequest = Fresco.getImagePipeline().fetchDecodedImage(ImageRequestBuilder.newBuilderWithSource(uri)
        .setResizeOptions(new ResizeOptions(64, 64)).build(), this);
      artworkRequest.subscribe(new BaseBitmapDataSubscriber() {
        @Override protected void onNewResultImpl(android.graphics.Bitmap bitmap) {
          if (bitmap == null) return;
          try {
            android.graphics.Bitmap small = android.graphics.Bitmap.createScaledBitmap(bitmap, 64, 64, true);
            int[] pixels = new int[4096];
            try { small.getPixels(pixels, 0, 64, 0, 0, 64, 64); }
            finally { if (small != bitmap) small.recycle(); }
            final float[] colors = CoverPalette.fromPixels(pixels);
            post(() -> { if (generation == artworkGeneration) { renderer.setCoverColors(colors); requestRender(); } });
          } catch (RuntimeException failure) {
            post(() -> { if (generation == artworkGeneration) { renderer.setCoverColors(CoverPalette.defaults()); requestRender(); } });
          }
        }
        @Override protected void onFailureImpl(DataSource<CloseableReference<CloseableImage>> source) {
          post(() -> { if (generation == artworkGeneration) { renderer.setCoverColors(CoverPalette.defaults()); requestRender(); } });
        }
      }, COLORS);
    } catch (RuntimeException failure) { renderer.setCoverColors(CoverPalette.defaults()); requestRender(); }
  }

  public void setMaxRenderWidth(int width) { maxRenderWidth = Math.max(0, width); resizeSurface(); }
  private void resizeSurface() {
    if (maxRenderWidth > 0 && getWidth() > 0 && getHeight() > 0) {
      float scale = Math.min(1f, maxRenderWidth / (float) getWidth());
      getHolder().setFixedSize(Math.max(1, Math.round(getWidth() * scale)), Math.max(1, Math.round(getHeight() * scale)));
    }
  }
  @Override protected void onSizeChanged(int w, int h, int oldw, int oldh) { super.onSizeChanged(w, h, oldw, oldh); resizeSurface(); }
  @Override protected void onAttachedToWindow() {
    super.onAttachedToWindow();
    getContext().getContentResolver().registerContentObserver(Settings.Global.getUriFor(Settings.Global.TRANSITION_ANIMATION_SCALE), false, motionSettings);
    if (!artwork.isEmpty() && artworkRequest == null) {
      String reload = artwork; artwork = ""; setArtwork(reload);
    }
    if (!lifecycleRegistered && getContext() instanceof ReactContext) {
      lifecycleRegistered = true;
      ((ReactContext) getContext()).addLifecycleEventListener(this);
    }
    updateAnimation();
  }
  @Override protected void onDetachedFromWindow() {
    getContext().getContentResolver().unregisterContentObserver(motionSettings);
    Choreographer.getInstance().removeFrameCallback(frame);
    artworkGeneration++;
    if (artworkRequest != null) { artworkRequest.close(); artworkRequest = null; }
    if (lifecycleRegistered) { ((ReactContext) getContext()).removeLifecycleEventListener(this); lifecycleRegistered = false; }
    super.onDetachedFromWindow();
  }

  @Override public void onHostResume() { hostActive = true; updateAnimation(); onResume(); }
  @Override public void onHostPause() { hostActive = false; updateAnimation(); onPause(); }
  @Override public void onHostDestroy() { hostActive = false; updateAnimation(); onPause(); }

  public void setShaderSource(String source) {
    renderer.setShaderSource(source);
  }

  public void setBands(float[] bands) {
    renderer.setBands(bands);
  }

  public void setVolume(float volume) {
    renderer.setVolume(volume);
  }

  public void setPresence(float v) {
    renderer.setPresence(v);
  }

  public void setBrilliance(float v) {
    renderer.setBrilliance(v);
  }

  public void setBaseColor(float r, float g, float b) {
    renderer.setBaseColor(r, g, b);
  }

  public void setParams(float amplitude, float frequencyX, float frequencyY) {
    renderer.setParams(amplitude, frequencyX, frequencyY);
  }

  @Override
  public boolean onTouchEvent(MotionEvent event) {
    if (!interactive) return super.onTouchEvent(event);
    // 用屏幕绝对坐标(视图可能被 zIndex/偏移), 除以屏幕尺寸归一化
    float x = event.getRawX();
    float y = event.getRawY();
    float w = getResources().getDisplayMetrics().widthPixels;
    float h = getResources().getDisplayMetrics().heightPixels;
    if (w > 0 && h > 0) {
      renderer.setMouse(x / w, y / h);
    }
    return true;
  }


  @Override
  public void onPause() {
    super.onPause();
  }

  @Override
  public void onResume() {
    super.onResume();
  }
}
