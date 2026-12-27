package com.lxnetease.music.mobile.oneos;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.PlaybackStateCompat;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Base64;
import androidx.localbroadcastmanager.content.LocalBroadcastManager;
import com.guichaguri.trackplayer.module.MusicEvents;
import com.guichaguri.trackplayer.service.MusicManager;
import com.guichaguri.trackplayer.service.Utils;
import java.util.Objects;

/** Publishes factory information through the existing TrackPlayer session, without owning audio. */
final class OneOsMediaSession implements AutoCloseable {
  interface Transport { void send(int source, String command); }
  private static final long ACTIONS = PlaybackStateCompat.ACTION_PLAY | PlaybackStateCompat.ACTION_PAUSE
      | PlaybackStateCompat.ACTION_PLAY_PAUSE | PlaybackStateCompat.ACTION_SKIP_TO_NEXT | PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS;
  private final Context context;
  private final Handler main = new Handler(Looper.getMainLooper());
  private final Transport transport;
  private Bundle latest;
  private String metadataKey;
  private MediaMetadataCompat cachedMetadata;
  private int publishedSource;
  private boolean active;
  private boolean closed;
  private final BroadcastReceiver ownPlayback = new BroadcastReceiver() {
    @Override public void onReceive(Context sender, Intent intent) {
      String event = intent.getStringExtra("event");
      // Do not reactivate from an old factory snapshot after LX pauses. Wait for a fresh read.
      if (MusicEvents.PLAYBACK_STATE.equals(event) && MusicManager.isLxPlaybackActive()) {
        active = false;
        MusicManager.setLxExternalMedia(null, null, null);
      }
    }
  };

  OneOsMediaSession(Context context, Transport transport) {
    this.context = context.getApplicationContext();
    this.transport = transport;
    LocalBroadcastManager.getInstance(this.context).registerReceiver(ownPlayback, new IntentFilter(Utils.EVENT_INTENT));
  }

  void submit(Bundle value) {
    Bundle copy = value == null ? null : new Bundle(value);
    main.post(() -> { if (!closed) { latest = copy; publish(); } });
  }

  private void command(String value) {
    if (!closed && active && !MusicManager.isLxPlaybackActive() && !MusicManager.isLxTransportOwner() && latest != null
        && latest.getBoolean("controlsAvailable")) transport.send((int) number(latest, "source"), value);
  }

  private void publish() {
    if (closed) return;
    Bundle info = latest;
    int source = info == null ? 0 : (int) number(info, "source");
    boolean valid = info != null && info.getBoolean("connected") && info.containsKey("playing")
        && (source == 1 || source == 2 || source == 3 || source == 6);
    boolean playing = valid && info.getBoolean("playing");
    boolean visible = valid && !MusicManager.isLxPlaybackActive() && !MusicManager.isLxTransportOwner()
        && (playing || active && publishedSource == source);
    if (!visible) {
      if (active) MusicManager.setLxExternalMedia(null, null, null);
      active = false;
      return;
    }
    String label = source == 1 ? "原车 U 盘" : source == 2 ? "蓝牙音乐" : source == 3 ? "原车收音机" : "网络电台";
    String title = text(info, "title");
    if (title.isEmpty() && source == 3 && number(info, "frequency") > 0) {
      long frequency = number(info, "frequency");
      title = number(info, "band") == 1 ? "FM " + (frequency / 1000.0) + " MHz" : "AM " + frequency + " kHz";
    }
    if (title.isEmpty()) title = label;
    String artist = text(info, "subtitle"), artwork = text(info, "artwork");
    long duration = Math.max(0, number(info, "duration"));
    String identity = "oneos:" + source + ":" + text(info, "id");
    String key = identity + "\n" + title + "\n" + artist + "\n" + duration + "\n" + artwork;
    if (!Objects.equals(key, metadataKey)) {
      MediaMetadataCompat.Builder metadata = new MediaMetadataCompat.Builder()
          .putString(MediaMetadataCompat.METADATA_KEY_MEDIA_ID, identity)
          .putString(MediaMetadataCompat.METADATA_KEY_TITLE, title)
          .putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_TITLE, title)
          .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, artist)
          .putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_SUBTITLE, artist)
          .putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_DESCRIPTION, label)
          .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, duration);
      if (artwork.startsWith("data:image/") && artwork.length() <= 524288) {
        try {
          byte[] bytes = Base64.decode(artwork.substring(artwork.indexOf(',') + 1), Base64.DEFAULT);
          Bitmap bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
          if (bitmap != null) metadata.putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, bitmap);
        } catch (RuntimeException ignored) { }
      }
      cachedMetadata = metadata.build();
      metadataKey = key;
    }
    PlaybackStateCompat state = new PlaybackStateCompat.Builder()
        .setActions(info.getBoolean("controlsAvailable") ? ACTIONS : 0)
        .setState(playing ? PlaybackStateCompat.STATE_PLAYING : PlaybackStateCompat.STATE_PAUSED,
            Math.max(0, number(info, "position")), playing ? 1f : 0f, SystemClock.elapsedRealtime()).build();
    publishedSource = source;
    active = MusicManager.setLxExternalMedia(cachedMetadata, state, this::command);
  }

  private static long number(Bundle info, String key) {
    Object value = info.get(key);
    return value instanceof Number ? ((Number) value).longValue() : 0;
  }
  private static String text(Bundle info, String key) {
    String value = info.getString(key);
    return value == null ? "" : value;
  }

  @Override public void close() {
    LocalBroadcastManager.getInstance(context).unregisterReceiver(ownPlayback);
    main.post(() -> {
      if (closed) return;
      closed = true;
      main.removeCallbacksAndMessages(null);
      if (active) MusicManager.setLxExternalMedia(null, null, null);
      active = false;
      latest = null;
    });
  }
}
