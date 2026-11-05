package com.lxnetease.music.mobile.lyric;

import android.content.Context;
import android.graphics.BlurMaskFilter;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Build;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.view.View;
import com.facebook.react.uimanager.PixelUtil;

/** Static peripheral lyrics; native glyph blur also works before Android 12. */
public class LyricDepthView extends View {
  private final TextPaint paint = new TextPaint(TextPaint.ANTI_ALIAS_FLAG);
  private String text = "";
  private float fontSize = 28, lineHeight = 42, blurRadius = 3;
  private StaticLayout layout;
  private Layout.Alignment alignment = Layout.Alignment.ALIGN_NORMAL;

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
  public void setFontFamily(String value) { paint.setTypeface(Typeface.create("serif".equals(value) ? "serif" : "sans-serif", Typeface.NORMAL)); reset(); }
  private void reset() { layout = null; invalidate(); }

  @Override protected void onSizeChanged(int w, int h, int oldw, int oldh) { reset(); }

  @Override protected void onDraw(Canvas canvas) {
    super.onDraw(canvas);
    if (getWidth() <= 0 || text.isEmpty()) return;
    if (layout == null) {
      paint.setTextSize(PixelUtil.toPixelFromDIP(fontSize));
      paint.setMaskFilter(new BlurMaskFilter(Math.max(0.5f, PixelUtil.toPixelFromDIP(blurRadius)), BlurMaskFilter.Blur.NORMAL));
      float leading = Math.max(0, PixelUtil.toPixelFromDIP(lineHeight) - (paint.descent() - paint.ascent()));
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        layout = StaticLayout.Builder.obtain(text, 0, text.length(), paint, getWidth())
            .setAlignment(alignment).setIncludePad(false)
            .setBreakStrategy(Layout.BREAK_STRATEGY_HIGH_QUALITY).setLineSpacing(leading, 1).build();
      } else {
        // The app still supports API 21–22, before StaticLayout.Builder existed.
        layout = new StaticLayout(text, paint, getWidth(), alignment, 1, leading, false);
      }
    }
    canvas.save();
    canvas.translate(0, Math.max(0, (PixelUtil.toPixelFromDIP(lineHeight) - (paint.descent() - paint.ascent())) / 2));
    layout.draw(canvas);
    canvas.restore();
  }
}
