package com.lxnetease.music.mobile.lyric;

import android.content.Context;
import android.graphics.BlurMaskFilter;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.os.Build;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.view.View;
import com.facebook.react.uimanager.PixelUtil;
import java.util.Arrays;

/** 原生歌词绘制：景深模糊与逐字渐变共用字体和布局。 */
public class LyricDepthView extends View {
  private final TextPaint paint = new TextPaint(TextPaint.ANTI_ALIAS_FLAG);
  private String text = "";
  private float fontSize = 28, lineHeight = 42, blurRadius = 3;
  private StaticLayout layout;
  private Layout.Alignment alignment = Layout.Alignment.ALIGN_NORMAL;
  private String fontFamily = "sans-serif";
  private int fontWeight = 400;
  private boolean ink, inkGlow;
  private float inkProgress;
  private int inkBaseColor = Color.WHITE;
  private int[] inkColors = new int[0];
  private LinearGradient inkShader;

  public LyricDepthView(Context context) {
    super(context);
    setLayerType(View.LAYER_TYPE_SOFTWARE, null);
    setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
    paint.setColor(Color.WHITE);
  }

  public void setText(String value) { text = value == null ? "" : value; reset(); }
  public void setFontSize(float value) { fontSize = value; reset(); }
  public void setLineHeight(float value) { lineHeight = value; reset(); }
  public void setBlurRadius(float value) { blurRadius = value; reset(); }
  public void setTextColor(int value) { paint.setColor(value); reset(); }
  public void setAlignment(String value) { alignment = "center".equals(value) ? Layout.Alignment.ALIGN_CENTER : Layout.Alignment.ALIGN_NORMAL; reset(); }
  public void setFontFamily(String value) {
    fontFamily = value == null ? "sans-serif" : value;
    updateTypeface();
  }
  public void setFontWeight(int value) { fontWeight = value; updateTypeface(); }
  private void updateTypeface() {
    paint.setTypeface(com.facebook.react.views.text.ReactFontManager.getInstance().getTypeface(
        fontFamily, fontWeight >= 600 ? Typeface.BOLD : Typeface.NORMAL, getContext().getAssets()));
    reset();
  }
  public void setInk(boolean value) {
    if (ink == value) return;
    ink = value;
    setLayerType(value ? View.LAYER_TYPE_NONE : View.LAYER_TYPE_SOFTWARE, null);
    reset();
  }
  public void setInkProgress(float value) { if (inkProgress != value) { inkProgress = value; invalidate(); } }
  public void setInkBaseColor(int value) { inkBaseColor = value; invalidate(); }
  public void setInkGlow(boolean value) { inkGlow = value; invalidate(); }
  public void setInkColors(int[] value) {
    if (Arrays.equals(inkColors, value)) return;
    inkColors = value; inkShader = null; invalidate();
  }
  private void reset() { layout = null; inkShader = null; invalidate(); }

  @Override protected void onSizeChanged(int w, int h, int oldw, int oldh) { reset(); }

  @Override protected void onDraw(Canvas canvas) {
    super.onDraw(canvas);
    if (getWidth() <= 0 || text.isEmpty()) return;
    float padding = ink ? PixelUtil.toPixelFromDIP(6) : 0;
    int contentWidth = Math.max(1, (int) (getWidth() - padding * 2));
    if (layout == null) {
      paint.setTextSize(PixelUtil.toPixelFromDIP(fontSize));
      paint.setMaskFilter(ink ? null : new BlurMaskFilter(Math.max(0.5f, PixelUtil.toPixelFromDIP(blurRadius)), BlurMaskFilter.Blur.NORMAL));
      float leading = ink ? 0 : Math.max(0, PixelUtil.toPixelFromDIP(lineHeight) - (paint.descent() - paint.ascent()));
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        StaticLayout.Builder builder = StaticLayout.Builder.obtain(text, 0, text.length(), paint, contentWidth)
            .setAlignment(alignment).setIncludePad(false)
            .setBreakStrategy(Layout.BREAK_STRATEGY_HIGH_QUALITY).setLineSpacing(leading, 1);
        if (ink) builder.setMaxLines(1);
        layout = builder.build();
      } else {
        // The app still supports API 21–22, before StaticLayout.Builder existed.
        layout = new StaticLayout(text, paint, contentWidth, alignment, 1, leading, false);
      }
    }
    if (ink) {
      // StaticLayout 共用字体与字形布局；每帧只改变高亮裁切范围。
      int normalColor = paint.getColor();
      float y = (getHeight() - layout.getHeight()) / 2f;
      canvas.save(); canvas.translate(padding, y);
      paint.setShader(null); paint.clearShadowLayer(); paint.setColor(inkBaseColor);
      layout.draw(canvas);
      if (inkProgress > 0) {
        if (inkShader == null && inkColors.length > 1) inkShader = new LinearGradient(0, 0, contentWidth, 0, inkColors, null, Shader.TileMode.CLAMP);
        int highlight = inkColors.length > 0 ? inkColors[0] : Color.WHITE;
        paint.setColor(highlight); paint.setShader(inkShader);
        if (inkGlow) paint.setShadowLayer(PixelUtil.toPixelFromDIP(4), 0, 0, (highlight & 0x00ffffff) | 0x8c000000);
        canvas.save(); canvas.clipRect(0, -y, contentWidth * inkProgress, getHeight() - y);
        layout.draw(canvas); canvas.restore();
      }
      paint.setShader(null); paint.clearShadowLayer(); paint.setColor(normalColor);
      canvas.restore();
      return;
    }
    canvas.save();
    canvas.translate(0, Math.max(0, (PixelUtil.toPixelFromDIP(lineHeight) - (paint.descent() - paint.ascent())) / 2));
    layout.draw(canvas);
    canvas.restore();
  }
}
