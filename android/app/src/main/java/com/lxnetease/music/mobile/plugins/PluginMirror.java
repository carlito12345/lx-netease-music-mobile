package com.lxnetease.music.mobile.plugins;

import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CancellationException;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

final class PluginMirror {
  private static final String OWNER = "carlito12345";
  private static final String BASE = "https://raw.githubusercontent.com/" + OWNER + "/lx-netease-music-mobile/main/plugins/";
  private static final long ROUTE_TTL = TimeUnit.MINUTES.toNanos(4);
  private static final ExecutorService PROBES = Executors.newFixedThreadPool(4, work -> {
    Thread thread = new Thread(work, "lx-plugin-mirror-probe");
    thread.setDaemon(true);
    return thread;
  });
  private final Map<String, Route> routes = new ConcurrentHashMap<>();

  private static final class Route {
    final boolean github;
    final long expires;
    Route(boolean github) { this.github = github; expires = System.nanoTime() + ROUTE_TTL; }
  }

  static String githubUrl(String source) {
    final URI uri;
    try { uri = URI.create(source); } catch (IllegalArgumentException ignored) { return null; }
    String host = uri.getRawAuthority();
    String path = uri.getRawPath();
    if (!"https".equals(uri.getScheme()) || !("gitee.com".equals(host) || "raw.giteeusercontent.com".equals(host))
        || uri.getRawQuery() != null || uri.getRawFragment() != null || path == null || !path.startsWith("/")) return null;
    String[] parts = path.substring(1).split("/", 5);
    if (parts.length != 5 || !OWNER.equals(parts[0]) || !"lx-music-plugins".equals(parts[1]) || !"raw".equals(parts[2])) return null;
    for (String segment : (parts[3] + "/" + parts[4]).split("/", -1)) {
      if (!segment.matches("[A-Za-z0-9_.-]+") || ".".equals(segment) || "..".equals(segment)) return null;
    }
    return BASE + parts[3] + "/" + parts[4];
  }

  interface Transfer { void download(String source) throws Exception; }

  void download(String id, String original, String mirror, long bytes, Transfer transfer) throws Exception {
    if (mirror == null) {
      transfer.download(original);
      return;
    }
    boolean githubFirst = preferGithub(id, original, mirror, bytes);
    try {
      transfer.download(githubFirst ? mirror : original);
      routes.put(id, new Route(githubFirst));
    } catch (IOException firstFailure) {
      if (Thread.currentThread().isInterrupted()) throw firstFailure;
      try {
        transfer.download(githubFirst ? original : mirror);
        routes.put(id, new Route(!githubFirst));
      } catch (IOException secondFailure) {
        secondFailure.addSuppressed(firstFailure);
        throw secondFailure;
      }
    }
  }

  private boolean preferGithub(String id, String original, String mirror, long bytes) throws InterruptedException {
    Route known = routes.get(id);
    if (known != null && known.expires > System.nanoTime()) return known.github;
    int length = (int) Math.min(bytes / 4, 32768);
    if (length <= 0) return false;
    List<Future<Long>> measurements = PROBES.invokeAll(Arrays.asList(
        () -> sample(original, length, bytes), () -> sample(mirror, length, bytes)), 2200, TimeUnit.MILLISECONDS);
    return elapsed(measurements.get(1)) < elapsed(measurements.get(0));
  }

  private static long elapsed(Future<Long> result) throws InterruptedException {
    try { return result.get(); }
    catch (CancellationException | ExecutionException ignored) { return Long.MAX_VALUE; }
  }

  private static long sample(String source, int length, long expected) throws IOException {
    long start = System.nanoTime();
    HttpURLConnection connection = open(source, 1800, 1800, "bytes=0-" + (length - 1));
    try {
      int response = connection.getResponseCode();
      if (response == 206) {
        if (!("bytes 0-" + (length - 1) + "/" + expected).equals(connection.getHeaderField("Content-Range"))) return Long.MAX_VALUE;
      } else if (response == 200) {
        String size = connection.getHeaderField("Content-Length");
        if (size != null && !Long.toString(expected).equals(size)) return Long.MAX_VALUE;
      } else return Long.MAX_VALUE;
      try (InputStream input = connection.getInputStream()) {
        byte[] buffer = new byte[8192];
        for (int remaining = length; remaining > 0;) {
          int count = input.read(buffer, 0, Math.min(remaining, buffer.length));
          if (count < 1) return Long.MAX_VALUE;
          remaining -= count;
        }
      }
      return System.nanoTime() - start;
    } finally { connection.disconnect(); }
  }

  static HttpURLConnection open(String source, int connectTimeout, int readTimeout, String range) throws IOException {
    return open(source, connectTimeout, readTimeout, range, null);
  }

  static HttpURLConnection open(String source, int connectTimeout, int readTimeout, String range, String accept) throws IOException {
    URL target = new URL(source);
    for (int redirect = 0; redirect < 6; redirect++) {
      if (!"https".equals(target.getProtocol()) || target.getUserInfo() != null) throw new IOException("插件下载地址必须为 HTTPS");
      HttpURLConnection connection = (HttpURLConnection) target.openConnection();
      connection.setConnectTimeout(connectTimeout);
      connection.setReadTimeout(readTimeout);
      connection.setInstanceFollowRedirects(false);
      connection.setRequestProperty("User-Agent", "LX-Music-Plugin/1");
      connection.setRequestProperty("Accept-Encoding", "identity");
      if (accept != null) connection.setRequestProperty("Accept", accept);
      if (range != null) connection.setRequestProperty("Range", range);
      boolean redirected = false;
      try {
        int status = connection.getResponseCode();
        if (status < 300 || status >= 400) return connection;
        redirected = true;
        String next = connection.getHeaderField("Location");
        if (next == null || next.isEmpty()) throw new IOException("插件下载跳转缺少地址");
        target = new URL(target, next);
      } catch (IOException error) {
        if (!redirected) connection.disconnect();
        throw error;
      } finally { if (redirected) connection.disconnect(); }
    }
    throw new IOException("插件下载跳转过多");
  }
}
