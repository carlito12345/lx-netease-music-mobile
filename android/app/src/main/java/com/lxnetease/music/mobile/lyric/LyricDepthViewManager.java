package com.lxnetease.music.mobile.lyric;

import com.facebook.react.uimanager.SimpleViewManager;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.annotations.ReactProp;
import com.facebook.react.bridge.ReadableArray;

public class LyricDepthViewManager extends SimpleViewManager<LyricDepthView> {
  @Override public String getName() { return "LyricDepthText"; }
  @Override protected LyricDepthView createViewInstance(ThemedReactContext context) { return new LyricDepthView(context); }
  @ReactProp(name = "text") public void setText(LyricDepthView view, String value) { view.setText(value); }
  @ReactProp(name = "textAlign") public void setAlignment(LyricDepthView view, String value) { view.setAlignment(value); }
  @ReactProp(name = "fontFamily") public void setFontFamily(LyricDepthView view, String value) { view.setFontFamily(value); }
  @ReactProp(name = "fontSize", defaultFloat = 28) public void setFontSize(LyricDepthView view, float value) { view.setFontSize(value); }
  @ReactProp(name = "lineHeight", defaultFloat = 42) public void setLineHeight(LyricDepthView view, float value) { view.setLineHeight(value); }
  @ReactProp(name = "blurRadius", defaultFloat = 3) public void setBlurRadius(LyricDepthView view, float value) { view.setBlurRadius(value); }
  @ReactProp(name = "textColor", customType = "Color") public void setTextColor(LyricDepthView view, Integer value) { view.setTextColor(value == null ? android.graphics.Color.WHITE : value); }
  @ReactProp(name = "fontWeight", defaultInt = 400) public void setFontWeight(LyricDepthView view, int value) { view.setFontWeight(value); }
  @ReactProp(name = "ink") public void setInk(LyricDepthView view, boolean value) { view.setInk(value); }
  @ReactProp(name = "inkProgress") public void setInkProgress(LyricDepthView view, float value) { view.setInkProgress(value); }
  @ReactProp(name = "inkBaseColor", customType = "Color") public void setInkBaseColor(LyricDepthView view, Integer value) { view.setInkBaseColor(value == null ? android.graphics.Color.WHITE : value); }
  @ReactProp(name = "inkGlow") public void setInkGlow(LyricDepthView view, boolean value) { view.setInkGlow(value); }
  @ReactProp(name = "inkColors") public void setInkColors(LyricDepthView view, ReadableArray value) {
    int[] colors = new int[value == null ? 0 : value.size()];
    for (int i = 0; i < colors.length; i++) colors[i] = value.getInt(i);
    view.setInkColors(colors);
  }
}
