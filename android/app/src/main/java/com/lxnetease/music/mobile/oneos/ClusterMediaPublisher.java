package com.lxnetease.music.mobile.oneos;

import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.SystemClock;
import android.util.Log;
import androidx.core.content.FileProvider;
import com.bumptech.glide.Glide;
import com.bumptech.glide.RequestManager;
import com.bumptech.glide.request.FutureTarget;
import com.guichaguri.trackplayer.service.MusicManager;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Comparator;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

/** Sends LX's native playback session to the factory instrument display. */
public final class ClusterMediaPublisher {
    private static final String TAG = "LxClusterMedia";
    private static final String SDK = "com.ecarx.xui.adaptapi.diminteraction.";
    private static final String FACTORY_MEDIA = "ecarx.fw.api.diminteraction.EcarxMediaInteraction";
    private static final int SOURCE_LOCAL = 0;
    private static final int SOURCE_ONLINE = 6;
    private static final String[] READERS = {"com.geely.dimservice", "com.autolink.diminteraction"};

    private final Context context;
    private final Class<?> sdk;
    private final Class<?> factoryMedia;
    private final Handler worker;
    private volatile Bundle latest;
    private final ExecutorService images = Executors.newSingleThreadExecutor();
    private final Runnable publish = this::publishLatest;
    private final Runnable afterConnect = () -> send(latest, true);
    private Bundle published;
    private Uri publishedCover;
    private Object interaction;
    private Class<?> infoType;
    private Method updateInfo;
    private Method updateProgress;
    private long retryAfter;
    private String coverTrackId;
    private String coverSource;
    private Future<?> coverJob;
    private Uri cover;
    private boolean disabled;
    private boolean useFactoryMedia;
    private boolean triedAlternate;

    public static void install(Context context) {
        try {
            Class<?> sdk = find(context, SDK + "DimInteraction");
            Class<?> factoryMedia = find(context, FACTORY_MEDIA);
            if (sdk == null && factoryMedia == null) {
                Log.d(TAG, "No factory MediaInteraction API on this firmware");
                return;
            }
            ClusterMediaPublisher publisher = new ClusterMediaPublisher(context.getApplicationContext(), sdk, factoryMedia);
            MusicManager.setLxClusterListener(publisher::submit);
            Class<?> playbackInfo = find(context, publisher.useFactoryMedia
                    ? FACTORY_MEDIA + "$EcarxPlaybackInfo" : SDK + "IMediaInteraction$IPlaybackInfo");
            MusicManager.setLxClusterLyricsAvailable(supportsLyrics(playbackInfo));
            // The DIM and audio-status services both bind asynchronously inside the SDK.
            publisher.worker.post(publisher.publish);
        } catch (RuntimeException | LinkageError ignored) {
            // Phones and firmware without the factory SDK have no cluster playback listener.
        }
    }

    private static Class<?> find(Context context, String name) {
        try {
            return VehicleSdk.load(context, name);
        } catch (ClassNotFoundException | LinkageError error) {
            return null;
        }
    }

    private static boolean supportsLyrics(Class<?> playbackInfo) {
        try {
            return playbackInfo != null && playbackInfo.getMethod("getCurrentLyricSentence").getReturnType() == String.class;
        } catch (NoSuchMethodException error) {
            return false;
        }
    }

    private ClusterMediaPublisher(Context context, Class<?> sdk, Class<?> factoryMedia) {
        this.context = context;
        this.sdk = sdk;
        this.factoryMedia = factoryMedia;
        // G636's DIM endpoint is served by this factory adapter. Other firmware can use XUI.
        useFactoryMedia = factoryMedia != null && (sdk == null
                || systemPackagePresent(context, "com.autolink.diminteraction"));
        HandlerThread thread = new HandlerThread("lx-cluster-media");
        thread.start();
        worker = new Handler(thread.getLooper());
    }

    private static boolean systemPackagePresent(Context context, String packageName) {
        try {
            int flags = context.getPackageManager().getApplicationInfo(packageName, 0).flags;
            return (flags & (ApplicationInfo.FLAG_SYSTEM | ApplicationInfo.FLAG_UPDATED_SYSTEM_APP)) != 0;
        } catch (PackageManager.NameNotFoundException | SecurityException error) {
            return false;
        }
    }

    private void submit(Bundle info) {
        OemPlaybackStatus.lx(context, info);
        latest = info;
        worker.removeCallbacks(publish);
        worker.post(publish);
    }

    private void publishLatest() {
        Bundle info = latest;
        if (disabled) return;
        String trackId = info == null ? null : info.getString("id");
        String artwork = info == null ? null : info.getString("artwork");
        if (!Objects.equals(trackId, coverTrackId) || !Objects.equals(artwork, coverSource)) {
            if (coverJob != null) coverJob.cancel(true);
            coverTrackId = trackId;
            coverSource = artwork;
            cover = null;
            if (trackId != null && artwork != null && !artwork.isEmpty()) {
                coverJob = images.submit(() -> loadCover(trackId, artwork));
            }
        }
        send(info, false);
    }

    private boolean connect() throws ReflectiveOperationException {
        if (interaction != null) return true;
        long now = SystemClock.elapsedRealtime();
        if (now < retryAfter) return false;
        retryAfter = now + 10000;
        Class<?> type;
        if (useFactoryMedia) {
            type = factoryMedia;
            Class<?> api = VehicleSdk.load(context, "ecarx.fw.api.ECarXAPI");
            Class<?> creatorType = VehicleSdk.load(context, "ecarx.fw.api.ICreator");
            Object creator = VehicleSdk.invoke(api.getMethod("creator", Class.class), null, type);
            interaction = VehicleSdk.invoke(creatorType.getMethod("create", Context.class), creator, context);
        } else {
            type = VehicleSdk.load(context, SDK + "IMediaInteraction");
            Object dim = VehicleSdk.invoke(sdk.getMethod("create", Context.class), null, context);
            interaction = VehicleSdk.invoke(sdk.getMethod("getMediaInteraction"), dim);
        }
        if (interaction == null) return false;
        infoType = Class.forName(type.getName() + (useFactoryMedia ? "$EcarxPlaybackInfo" : "$IPlaybackInfo"), true, type.getClassLoader());
        updateInfo = type.getMethod("updatePlaybackInfo", infoType);
        updateProgress = type.getMethod("updateCurrentProgress", long.class);
        MusicManager.setLxClusterLyricsAvailable(supportsLyrics(infoType));
        // The SDK binds to DIM asynchronously. Resend once after the initial connection.
        worker.postDelayed(afterConnect, 1500);
        return true;
    }

    private void send(Bundle info, boolean resend) {
        if (disabled || info != latest) return;
        if (MusicManager.isLxFactoryMediaActive()) {
            published = null;
            publishedCover = null;
            return;
        }
        try {
            if (info == null && published == null) return;
            if (!connect()) return;
            if (info != latest || MusicManager.isLxFactoryMediaActive()) return;
            boolean playing = info != null && info.getBoolean("playing");
            Uri artwork = info != null && Objects.equals(info.getString("id"), coverTrackId)
                    && Objects.equals(info.getString("artwork"), coverSource) ? cover : null;
            // The adapter may drop an update before its binder connects. Progress alone only
            // resends its cached metadata, so keep publishing the complete playing snapshot.
            if (playing || resend || !sameMetadata(info, published) || !Objects.equals(artwork, publishedCover)) {
                Object payload = Proxy.newProxyInstance(infoType.getClassLoader(), new Class<?>[] {infoType},
                        (proxy, method, args) -> value(info, artwork, proxy, method, args));
                VehicleSdk.invoke(updateInfo, interaction, payload);
                if (published == null || playing != published.getBoolean("playing")) {
                    Log.d(TAG, "MediaInteraction state submitted via "
                            + (useFactoryMedia ? "factory adapter" : "XUI") + ", playing=" + playing);
                }
            }
            if (info != latest || MusicManager.isLxFactoryMediaActive()) return;
            long position = info == null ? 0 : Math.max(0, info.getLong("position"));
            if (resend || info == null || published == null || position != published.getLong("position")) {
                VehicleSdk.invoke(updateProgress, interaction, position);
            }
            published = info;
            publishedCover = artwork;
        } catch (ReflectiveOperationException | RuntimeException | LinkageError error) {
            if (!triedAlternate && sdk != null && factoryMedia != null) {
                Log.w(TAG, "Trying the other MediaInteraction API after a publication failure", error);
                triedAlternate = true;
                useFactoryMedia = !useFactoryMedia;
                interaction = null;
                retryAfter = 0;
                worker.removeCallbacks(afterConnect);
                send(info, true);
                return;
            }
            if (error instanceof ReflectiveOperationException || error instanceof SecurityException || error instanceof LinkageError) {
                disabled = true;
                MusicManager.setLxClusterLyricsAvailable(false);
                Log.w(TAG, "Factory MediaInteraction unavailable", error);
                return;
            }
            if (SystemClock.elapsedRealtime() >= retryAfter) {
                retryAfter = SystemClock.elapsedRealtime() + 10000;
                Log.w(TAG, "Factory MediaInteraction update failed", error);
            }
        }
    }

    private static boolean sameMetadata(Bundle a, Bundle b) {
        if (a == null || b == null) return a == b;
        return a.getBoolean("playing") == b.getBoolean("playing")
                && a.getLong("duration") == b.getLong("duration")
                && Objects.equals(a.getString("id"), b.getString("id"))
                && Objects.equals(a.getString("title"), b.getString("title"))
                && Objects.equals(a.getString("artist"), b.getString("artist"))
                && Objects.equals(a.getString("album"), b.getString("album"))
                && Objects.equals(a.getString("lyric"), b.getString("lyric"))
                && Objects.equals(a.getString("artwork"), b.getString("artwork"));
    }

    private static Object value(Bundle info, Uri artwork, Object proxy, Method method, Object[] args) {
        switch (method.getName()) {
            case "getSourceType": return info != null ? SOURCE_ONLINE : SOURCE_LOCAL;
            case "getUUID": return artworkId(info, artwork);
            case "getTitle": return string(info, "title");
            case "getCurrentLyricSentence": return string(info, "lyric");
            case "getArtist": return string(info, "artist");
            case "getAlbum": return string(info, "album");
            case "getArtwork":
            case "getNextArtwork": return artwork;
            case "getDuration": return info == null ? 0L : Math.max(0, info.getLong("duration"));
            case "getPlaybackStatus": return info != null && info.getBoolean("playing") ? 1 : 0;
            case "hashCode": return System.identityHashCode(proxy);
            case "equals": return proxy == args[0];
            case "toString": return TAG;
            default:
                if (method.getReturnType() == String.class) return "";
                if (method.getReturnType() == int.class) return 0;
                return null;
        }
    }

    private static String artworkId(Bundle info, Uri artwork) {
        String filename = artwork == null ? null : artwork.getLastPathSegment();
        if (filename != null && filename.endsWith(".jpg")) return filename.substring(0, filename.length() - 4);
        String trackId = string(info, "id");
        return trackId.isEmpty() ? "" : UUID.nameUUIDFromBytes(trackId.getBytes(StandardCharsets.UTF_8)).toString();
    }

    private static String string(Bundle info, String key) {
        if (info == null) return "";
        String value = info.getString(key);
        return value == null ? "" : value;
    }

    private void loadCover(String trackId, String source) {
        Uri uri = source.startsWith("/") ? Uri.fromFile(new File(source)) : Uri.parse(source);
        String scheme = uri.getScheme();
        if (!"file".equals(scheme) && !"content".equals(scheme) && !"http".equals(scheme) && !"https".equals(scheme)) return;
        RequestManager glide = Glide.with(context);
        FutureTarget<Bitmap> target = glide.asBitmap().load(uri).centerInside().submit(480, 480);
        try {
            Bitmap bitmap = target.get(8, TimeUnit.SECONDS);
            if (Thread.currentThread().isInterrupted()) return;
            Uri stored = exportCover(bitmap);
            worker.post(() -> {
                Bundle info = latest;
                if (info == null || MusicManager.isLxFactoryMediaActive()
                        || !trackId.equals(info.getString("id")) || !trackId.equals(coverTrackId)
                        || !source.equals(info.getString("artwork")) || !source.equals(coverSource)) return;
                cover = stored;
                send(info, false);
            });
        } catch (InterruptedException ignored) {
            Thread.currentThread().interrupt();
        } catch (Exception error) {
            Log.d(TAG, "Instrument artwork unavailable", error);
        } finally {
            glide.clear(target);
        }
    }

    private Uri exportCover(Bitmap bitmap) throws IOException {
        File shared = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS),
                "LX Music/instrument-covers");
        File file;
        try {
            file = writeCover(shared, bitmap);
            return Uri.fromFile(file);
        } catch (IOException | SecurityException ignored) {
            file = writeCover(new File(context.getCacheDir(), "instrument-covers"), bitmap);
        }
        Uri uri = FileProvider.getUriForFile(context, context.getPackageName() + ".provider", file);
        for (String name : READERS) {
            try {
                ApplicationInfo app = context.getPackageManager().getApplicationInfo(name, 0);
                if ((app.flags & (ApplicationInfo.FLAG_SYSTEM | ApplicationInfo.FLAG_UPDATED_SYSTEM_APP)) != 0) {
                    context.grantUriPermission(name, uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                }
            } catch (PackageManager.NameNotFoundException | SecurityException ignored) {}
        }
        return uri;
    }

    private static File writeCover(File directory, Bitmap bitmap) throws IOException {
        if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException("Cover directory unavailable");
        File file = new File(directory, UUID.randomUUID() + ".jpg");
        File temporary = File.createTempFile(".cover-", ".tmp", directory);
        try {
            try (FileOutputStream output = new FileOutputStream(temporary)) {
                if (!bitmap.compress(Bitmap.CompressFormat.JPEG, 85, output)) throw new IOException("JPEG encode failed");
            }
            if (!temporary.renameTo(file)) throw new IOException("Cover publish failed");
        } finally {
            temporary.delete();
        }
        File[] previous = directory.listFiles((dir, name) -> name.matches("[a-f0-9-]{36}\\.jpg") && !name.equals(file.getName()));
        if (previous != null) {
            Arrays.sort(previous, Comparator.comparingLong(File::lastModified).reversed());
            for (int i = 2; i < previous.length; i++) previous[i].delete();
        }
        return file;
    }
}
