package com.lxnetease.music.mobile.miniplayer;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.PixelFormat;
import android.graphics.Point;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.provider.Settings;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.WindowManager;
import android.widget.ImageButton;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.bumptech.glide.Glide;
import com.lxnetease.music.mobile.MainActivity;
import com.lxnetease.music.mobile.R;

final class PlaybackIsland {
  private final Context context;
  private final WindowManager windows;
  private final MiniPlayerEvent events;
  private final SharedPreferences position;
  private boolean enabled;
  private boolean outside;
  private boolean playing;
  private boolean expanded;
  private String title = "";
  private String artist = "";
  private String artwork = "";
  private String shownArtwork;
  private LinearLayout panel;
  private LinearLayout heading;
  private LinearLayout controls;
  private TextView titleView;
  private TextView artistView;
  private ImageView coverView;
  private WindowManager.LayoutParams params;
  private float horizontal;
  private float vertical;
  private float touchX;
  private float touchY;
  private int startX;
  private int startY;
  private boolean dragging;

  PlaybackIsland(Context context, MiniPlayerEvent events) {
    this.context = context;
    this.events = events;
    windows = (WindowManager) context.getSystemService(Context.WINDOW_SERVICE);
    position = context.getSharedPreferences("lx_playback_island", Context.MODE_PRIVATE);
    horizontal = position.getFloat("x", 0.5f);
    vertical = position.getFloat("y", 0f);
  }

  void configure(boolean value, boolean inBackground) {
    enabled = value;
    outside = inBackground;
    refresh();
  }

  void setOutside(boolean value) {
    outside = value;
    refresh();
  }

  void setPlaying(boolean value) {
    playing = value;
    refresh();
  }

  void updateTrack(String name, String singer, String image) {
    String nextTitle = name == null ? "" : name;
    String nextArtist = singer == null ? "" : singer;
    String nextArtwork = image == null ? "" : image;
    if (title.equals(nextTitle) && artist.equals(nextArtist) && artwork.equals(nextArtwork)) return;
    title = nextTitle;
    artist = nextArtist;
    artwork = nextArtwork;
    refresh();
  }

  void refresh() {
    if (!enabled || !outside || !playing || title.isEmpty() || windows == null
        || MiniPlayerService.isRequested() || !Settings.canDrawOverlays(context)) {
      remove();
      return;
    }
    if (panel == null) add();
    if (panel == null) return;
    titleView.setText(title);
    artistView.setText(artist);
    artistView.setVisibility(artist.isEmpty() ? View.GONE : View.VISIBLE);
    if (!artwork.equals(shownArtwork)) {
      shownArtwork = artwork;
      Glide.with(context).load(artwork.isEmpty() ? null : artwork).centerCrop()
          .placeholder(R.drawable.widget_ic_play).fallback(R.drawable.widget_ic_play)
          .error(R.drawable.widget_ic_play).into(coverView);
    }
    heading.setContentDescription("灵动岛，" + title + (artist.isEmpty() ? "" : "，" + artist)
        + (expanded ? "，收起播放控制" : "，展开播放控制"));
  }

  private int dp(float size) {
    return Math.round(size * context.getResources().getDisplayMetrics().density);
  }

  private GradientDrawable shape(int color, int radius) {
    GradientDrawable background = new GradientDrawable();
    background.setColor(color);
    background.setCornerRadius(dp(radius));
    return background;
  }

  private TextView line(int size, int color) {
    TextView text = new TextView(context);
    text.setTextSize(size);
    text.setTextColor(color);
    text.setSingleLine(true);
    text.setEllipsize(TextUtils.TruncateAt.END);
    return text;
  }

  private void add() {
    panel = new LinearLayout(context) {
      @Override protected void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        post(() -> place());
      }
    };
    panel.setOrientation(LinearLayout.VERTICAL);
    panel.setPadding(dp(6), dp(4), dp(6), dp(4));
    GradientDrawable surface = shape(0xff101925, 22);
    surface.setStroke(dp(1), 0xff394557);
    panel.setBackground(surface);
    panel.setElevation(dp(6));

    heading = new LinearLayout(context);
    heading.setGravity(Gravity.CENTER_VERTICAL);
    heading.setMinimumHeight(dp(48));
    heading.setOnClickListener(view -> toggleControls());
    heading.setOnTouchListener(this::dragHeading);
    heading.setFocusable(true);
    panel.addView(heading, new LinearLayout.LayoutParams(-1, -2));

    coverView = new ImageView(context);
    coverView.setScaleType(ImageView.ScaleType.CENTER_CROP);
    coverView.setBackground(shape(0xff263142, 11));
    coverView.setClipToOutline(true);
    heading.addView(coverView, new LinearLayout.LayoutParams(dp(42), dp(42)));

    LinearLayout lines = new LinearLayout(context);
    lines.setOrientation(LinearLayout.VERTICAL);
    LinearLayout.LayoutParams textSpace = new LinearLayout.LayoutParams(0, -2, 1);
    textSpace.setMarginStart(dp(9));
    heading.addView(lines, textSpace);
    titleView = line(14, 0xfff3f5f8);
    titleView.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
    artistView = line(12, 0xffa0adbf);
    lines.addView(titleView);
    lines.addView(artistView);
    ImageButton open = button(R.drawable.island_open_player, "返回 LX Music", 0xffe8b94f);
    open.setOnClickListener(view -> openPlayer());
    heading.addView(open, new LinearLayout.LayoutParams(dp(48), dp(48)));

    controls = new LinearLayout(context);
    controls.setGravity(Gravity.CENTER);
    controls.setVisibility(View.GONE);
    panel.addView(controls);
    control(R.drawable.widget_ic_prev, "上一首", "previous");
    control(R.drawable.widget_ic_pause, "暂停", "playPause");
    control(R.drawable.widget_ic_next, "下一首", "next");

    params = new WindowManager.LayoutParams(width(), -2, WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE, PixelFormat.TRANSLUCENT);
    params.gravity = Gravity.TOP | Gravity.LEFT;
    params.setTitle("LXPlaybackIsland");
    locate();
    try {
      windows.addView(panel, params);
      panel.addOnLayoutChangeListener((view, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom) -> {
        if (!dragging && bottom - top != oldBottom - oldTop) place();
      });
    } catch (RuntimeException ignored) {
      panel = null;
    }
  }

  private int width() {
    return Math.min(Math.max(1, displaySize().x - dp(16)), dp(expanded ? 306 : 260));
  }

  private ImageButton button(int icon, String label, int color) {
    ImageButton button = new ImageButton(context);
    button.setImageResource(icon);
    button.setContentDescription(label);
    button.setColorFilter(color);
    android.util.TypedValue selectable = new android.util.TypedValue();
    if (context.getTheme().resolveAttribute(android.R.attr.selectableItemBackgroundBorderless, selectable, true)) {
      button.setBackgroundResource(selectable.resourceId);
    }
    return button;
  }

  private void control(int icon, String label, String action) {
    ImageButton button = button(icon, label, "playPause".equals(action) ? 0xffe8b94f : 0xfff3f5f8);
    button.setOnClickListener(view -> {
      com.facebook.react.bridge.WritableMap data = com.facebook.react.bridge.Arguments.createMap();
      data.putString("action", action);
      events.sendEvent("onMiniPlayerAction", data);
    });
    controls.addView(button, new LinearLayout.LayoutParams(0, dp(48), 1));
  }

  private void toggleControls() {
    if (panel == null) return;
    expanded = !expanded;
    controls.setVisibility(expanded ? View.VISIBLE : View.GONE);
    place();
    refresh();
  }

  private void openPlayer() {
    Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse("lxmusic://player/open"), context, MainActivity.class)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
    try { context.startActivity(intent); } catch (RuntimeException ignored) {}
  }

  private Point displaySize() {
    Point size = new Point();
    windows.getDefaultDisplay().getSize(size);
    return size;
  }

  private Point travel() {
    Point size = displaySize();
    int height = panel.getHeight() > 0 ? panel.getHeight() : dp(expanded ? 104 : 56);
    return new Point(Math.max(0, size.x - params.width - dp(16)), Math.max(0, size.y - height - dp(16)));
  }

  private void locate() {
    params.width = width();
    Point travel = travel();
    params.x = dp(8) + Math.round(horizontal * travel.x);
    params.y = dp(8) + Math.round(vertical * travel.y);
  }

  private void place() {
    if (panel == null) return;
    locate();
    try { windows.updateViewLayout(panel, params); } catch (RuntimeException ignored) { remove(); }
  }

  private boolean dragHeading(View view, MotionEvent event) {
    if (panel == null) return false;
    switch (event.getActionMasked()) {
      case MotionEvent.ACTION_DOWN:
        touchX = event.getRawX();
        touchY = event.getRawY();
        startX = params.x;
        startY = params.y;
        dragging = false;
        view.setPressed(true);
        return true;
      case MotionEvent.ACTION_MOVE:
        float deltaX = event.getRawX() - touchX;
        float deltaY = event.getRawY() - touchY;
        if (!dragging && Math.hypot(deltaX, deltaY) < ViewConfiguration.get(context).getScaledTouchSlop()) return true;
        dragging = true;
        view.setPressed(false);
        Point travel = travel();
        if (travel.x > 0) horizontal = Math.max(0f, Math.min(1f, (startX - dp(8) + deltaX) / travel.x));
        if (travel.y > 0) vertical = Math.max(0f, Math.min(1f, (startY - dp(8) + deltaY) / travel.y));
        place();
        return true;
      case MotionEvent.ACTION_UP:
        view.setPressed(false);
        if (dragging) position.edit().putFloat("x", horizontal).putFloat("y", vertical).apply();
        else view.performClick();
        dragging = false;
        return true;
      case MotionEvent.ACTION_CANCEL:
        view.setPressed(false);
        dragging = false;
        return true;
      default: return true;
    }
  }

  private void remove() {
    if (coverView != null) Glide.with(context).clear(coverView);
    if (panel != null) {
      try { windows.removeViewImmediate(panel); } catch (IllegalArgumentException ignored) {}
    }
    panel = null;
    heading = null;
    controls = null;
    titleView = null;
    artistView = null;
    coverView = null;
    shownArtwork = null;
    expanded = false;
  }
}
