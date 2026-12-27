package com.lxnetease.music.mobile.crypto;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.zip.GZIPInputStream;
import javax.net.ssl.HttpsURLConnection;
import org.schabi.newpipe.extractor.MediaFormat;
import org.schabi.newpipe.extractor.InfoItem;
import org.schabi.newpipe.extractor.NewPipe;
import org.schabi.newpipe.extractor.ServiceList;
import org.schabi.newpipe.extractor.downloader.Downloader;
import org.schabi.newpipe.extractor.downloader.Request;
import org.schabi.newpipe.extractor.downloader.Response;
import org.schabi.newpipe.extractor.stream.AudioStream;
import org.schabi.newpipe.extractor.stream.DeliveryMethod;
import org.schabi.newpipe.extractor.stream.StreamExtractor;
import org.schabi.newpipe.extractor.stream.StreamInfoItem;
import org.schabi.newpipe.extractor.search.SearchExtractor;
import static org.schabi.newpipe.extractor.services.youtube.linkHandler.YoutubeSearchQueryHandlerFactory.MUSIC_SONGS;

/** Native audio extraction; account cookies never accompany CDN media requests. */
final class YouTubeAudio {
  static final String USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:153.0) Gecko/20100101 Firefox/153.0";
  private static final int MAX_TEXT = 12 * 1024 * 1024;
  private static final ThreadLocal<Session> session = new ThreadLocal<>();
  private static final LinkedHashMap<String, Result> cache = new LinkedHashMap<>();
  private static boolean initialized;

  static final class Result {
    final String url;
    final long duration, expiresAt;
    Result(String url, long duration, long expiresAt) { this.url = url; this.duration = duration; this.expiresAt = expiresAt; }
  }
  static final class Song {
    final String id, name, singer;
    final long duration;
    Song(String id, String name, String singer, long duration) { this.id = id; this.name = name; this.singer = singer; this.duration = duration; }
  }
  private static final class Session {
    final String cookie;
    final long deadline = System.nanoTime() + 18_000_000_000L;
    Session(String cookie) { this.cookie = cookie; }
  }

  private static synchronized void initialize() {
    if (!initialized) { NewPipe.init(new AudioDownloader()); initialized = true; }
  }
  static synchronized void clearCache() { cache.clear(); }

  static boolean trusted(String address, boolean mediaOnly) {
    try {
      URI uri = new URI(address);
      String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);
      if (!"https".equals(uri.getScheme()) || uri.getPort() != -1 || uri.getRawUserInfo() != null || uri.getFragment() != null) return false;
      boolean media = host.equals("googlevideo.com") || host.endsWith(".googlevideo.com");
      return media || !mediaOnly && (host.equals("youtubei.googleapis.com") || host.equals("youtube.com") || host.endsWith(".youtube.com")
          || host.equals("youtube-nocookie.com") || host.endsWith(".youtube-nocookie.com")
          || host.equals("google.com") || host.endsWith(".google.com"));
    } catch (Exception invalid) { return false; }
  }

  static String cleanCookie(String raw) throws IOException {
    if (raw == null || raw.length() > 32768 || raw.indexOf('\r') >= 0 || raw.indexOf('\n') >= 0 || raw.indexOf('\0') >= 0) throw new IOException("Invalid YouTube session");
    List<String> output = new ArrayList<>();
    for (String pair : raw.split(";")) {
      int equals = pair.indexOf('='); if (equals <= 0) continue;
      String name = pair.substring(0, equals).trim(), value = pair.substring(equals + 1).trim();
      if (!value.isEmpty() && name.matches("SID|HSID|SSID|APISID|SAPISID|LSID|LOGIN_INFO|SIDCC|PREF|SOCS|CONSENT|YSC|VISITOR_INFO1_LIVE|VISITOR_PRIVACY_METADATA|__Secure-[13]P(?:APISID|SID)(?:TS|CC)?")) output.add(name + "=" + value);
    }
    return String.join("; ", output);
  }

  static Result resolve(String videoId, String rawCookie, boolean refresh) throws Exception {
    if (videoId == null || !videoId.matches("[A-Za-z0-9_-]{11}")) throw new IOException("Invalid YouTube video");
    String cookie = cleanCookie(rawCookie);
    String key = videoId + java.util.Base64.getEncoder().encodeToString(MessageDigest.getInstance("SHA-256").digest(cookie.getBytes(StandardCharsets.UTF_8)));
    synchronized (YouTubeAudio.class) {
      Result saved = cache.get(key);
      if (!refresh && saved != null && saved.expiresAt > System.currentTimeMillis() + 30000) return saved;
      cache.remove(key);
    }
    initialize(); session.set(new Session(cookie));
    try {
      StreamExtractor extractor = ServiceList.YouTube.getStreamExtractor("https://www.youtube.com/watch?v=" + videoId);
      extractor.fetchPage();
      List<AudioStream> streams = new ArrayList<>(extractor.getAudioStreams());
      streams.removeIf(stream -> !stream.isUrl() || stream.getDeliveryMethod() != DeliveryMethod.PROGRESSIVE_HTTP || !trusted(stream.getContent(), true));
      streams.sort(Comparator.<AudioStream>comparingInt(stream -> stream.getFormat() == MediaFormat.M4A ? 0 : 1)
          .thenComparing(Comparator.comparingInt(AudioStream::getAverageBitrate).reversed()));
      int attempts = 0;
      for (AudioStream stream : streams) {
        if (++attempts > 3) break;
        try {
          probe(stream.getContent());
          long expiry = System.currentTimeMillis() + 5 * 60_000;
          String query = new URI(stream.getContent()).getRawQuery();
          if (query != null) for (String part : query.split("&")) {
            if (part.matches("expire=[0-9]{9,12}")) expiry = Math.min(expiry, Long.parseLong(part.substring(7)) * 1000 - 30000);
          }
          Result result = new Result(stream.getContent(), extractor.getLength(), expiry);
          synchronized (YouTubeAudio.class) {
            if (cache.size() >= 8) cache.remove(cache.keySet().iterator().next());
            cache.put(key, result);
          }
          return result;
        } catch (IOException unavailable) { /* Try the next audio codec before returning to LX sources. */ }
      }
      throw new IOException("No playable YouTube audio");
    } finally { session.remove(); }
  }

  static List<Song> search(String query, String rawCookie) throws Exception {
    if (query == null || query.trim().isEmpty() || query.length() > 256 || query.indexOf('\r') >= 0 || query.indexOf('\n') >= 0 || query.indexOf('\0') >= 0) throw new IOException("Invalid music query");
    String cookie = cleanCookie(rawCookie);
    initialize(); session.set(new Session(cookie));
    try {
      // The music catalog supplies song/artist/duration separately, rather than video-title guesses.
      SearchExtractor extractor = ServiceList.YouTube.getSearchExtractor(query.trim(), List.of(MUSIC_SONGS), "");
      extractor.fetchPage();
      List<Song> songs = new ArrayList<>();
      for (InfoItem item : extractor.getInitialPage().getItems()) {
        if (!(item instanceof StreamInfoItem) || !trusted(item.getUrl(), false)) continue;
        StreamInfoItem stream = (StreamInfoItem)item;
        String id = ServiceList.YouTube.getStreamLHFactory().getId(item.getUrl());
        if (id.matches("[A-Za-z0-9_-]{11}") && stream.getDuration() > 0 && stream.getName() != null && stream.getUploaderName() != null) {
          songs.add(new Song(id, stream.getName(), stream.getUploaderName(), stream.getDuration()));
        }
        if (songs.size() >= 30) break;
      }
      return songs;
    } finally { session.remove(); }
  }

  private static int remaining() throws IOException {
    Session current = session.get();
    long milliseconds = current == null ? 0 : (current.deadline - System.nanoTime()) / 1_000_000;
    if (milliseconds <= 0 || Thread.currentThread().isInterrupted()) throw new IOException("YouTube audio timeout");
    return (int)Math.min(milliseconds, 6500);
  }

  private static HttpsURLConnection open(String address, String method, Map<String, List<String>> headers, byte[] body, boolean media) throws IOException {
    if (!trusted(address, media)) throw new IOException("Unexpected YouTube endpoint");
    HttpsURLConnection connection = (HttpsURLConnection)new URL(address).openConnection();
    connection.setInstanceFollowRedirects(false); connection.setUseCaches(false);
    connection.setConnectTimeout(remaining()); connection.setReadTimeout(remaining()); connection.setRequestMethod(method);
    connection.setRequestProperty("User-Agent", USER_AGENT); connection.setRequestProperty("Accept-Encoding", "identity");
    if (headers != null) for (Map.Entry<String, List<String>> header : headers.entrySet()) {
      if (header.getKey() == null || header.getKey().matches("(?i)cookie|authorization|accept-encoding|host")) continue;
      for (String value : header.getValue()) {
        if (value.indexOf('\r') >= 0 || value.indexOf('\n') >= 0) throw new IOException("Invalid YouTube header");
        connection.addRequestProperty(header.getKey(), value);
      }
    }
    String host = connection.getURL().getHost().toLowerCase(Locale.ROOT);
    Session current = session.get();
    if (!media && current != null && !current.cookie.isEmpty() && (host.equals("youtube.com") || host.endsWith(".youtube.com"))) connection.setRequestProperty("Cookie", current.cookie);
    if (body != null) {
      connection.setDoOutput(true);
      try (java.io.OutputStream output = connection.getOutputStream()) { output.write(body); }
    }
    return connection;
  }

  private static void probe(String address) throws IOException {
    HttpsURLConnection connection = open(address, "GET", Map.of("Range", List.of("bytes=0-1023"),
        "Origin", List.of("https://www.youtube.com"), "Referer", List.of("https://www.youtube.com/")), null, true);
    try {
      int code = connection.getResponseCode(); String mime = connection.getContentType();
      if (code != 200 && code != 206 || mime == null || !(mime.startsWith("audio/") || mime.startsWith("video/") || mime.startsWith("application/octet-stream"))) throw new IOException("YouTube media unavailable");
      try (InputStream input = connection.getInputStream()) { if (input.read() < 0) throw new IOException("Empty YouTube audio"); }
    } finally { connection.disconnect(); }
  }

  private static final class AudioDownloader extends Downloader {
    @Override public Response execute(Request request) throws IOException {
      String address = request.url();
      for (int redirect = 0; redirect < 4; redirect++) {
        HttpsURLConnection connection = open(address, request.httpMethod(), request.headers(), request.dataToSend(), false);
        try {
          int code = connection.getResponseCode();
          if (code >= 300 && code < 400 && connection.getHeaderField("Location") != null) {
            address = new URL(new URL(address), connection.getHeaderField("Location")).toExternalForm(); continue;
          }
          InputStream raw = code >= 400 ? connection.getErrorStream() : connection.getInputStream();
          ByteArrayOutputStream bytes = new ByteArrayOutputStream();
          if (raw != null) try (InputStream input = "gzip".equalsIgnoreCase(connection.getContentEncoding()) ? new GZIPInputStream(raw) : raw) {
            byte[] buffer = new byte[16384]; int length;
            while ((length = input.read(buffer)) != -1) {
              remaining(); if (bytes.size() + length > MAX_TEXT) throw new IOException("YouTube response too large");
              bytes.write(buffer, 0, length);
            }
          }
          return new Response(code, connection.getResponseMessage(), connection.getHeaderFields(), bytes.toString("UTF-8"), address);
        } finally { connection.disconnect(); }
      }
      throw new IOException("Too many YouTube redirects");
    }
  }
}
