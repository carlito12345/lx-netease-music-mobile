package com.lxnetease.music.mobile.plugins;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLConnection;
import java.net.URLStreamHandler;
import java.util.ArrayList;
import java.util.List;

public final class PluginMirrorCheck {
  public static void main(String[] args) throws Exception {
    String original = "https://gitee.com/carlito12345/lx-music-plugins/raw/master/catalog-v1.json";
    String catalogue = "https://raw.githubusercontent.com/carlito12345/lx-netease-music-mobile/main/plugins/master/catalog-v1.json";
    if (!catalogue.equals(PluginMirror.githubUrl(original))) throw new AssertionError("Catalogue mirror path");

    String part = "https://raw.giteeusercontent.com/carlito12345/lx-music-fonts-05/raw/master/fonts/pack.lxpart";
    if (PluginMirror.githubUrl(part) != null) throw new AssertionError("Font shards stay outside the plugin mirror");
    for (String unrelated : new String[] {original + "?token=value", original.replace("gitee.com", "example.org"),
        original.replace("master/", "master/../"), original.replace("carlito12345", "other-owner")}) {
      if (PluginMirror.githubUrl(unrelated) != null) throw new AssertionError("Unexpected mirrored URL");
    }

    URL.setURLStreamHandlerFactory(protocol -> "https".equals(protocol) ? new URLStreamHandler() {
      @Override protected URLConnection openConnection(URL url) { return new Probe(url); }
    } : null);
    PluginMirror mirror = new PluginMirror();
    List<String> attempts = new ArrayList<>();
    mirror.download("theme.ember", original, catalogue, 128, attempts::add);
    if (!attempts.equals(List.of(catalogue))) throw new AssertionError("Complete download used one faster route");

    attempts.clear();
    mirror.download("theme.ember", original, catalogue, 128, source -> {
      attempts.add(source);
      if (source.equals(catalogue)) throw new IOException("Simulated download or digest failure");
    });
    if (!attempts.equals(List.of(catalogue, original))) throw new AssertionError("Failed download used the alternate route");
    attempts.clear();
    mirror.download("theme.ember", original, catalogue, 128, attempts::add);
    if (!attempts.equals(List.of(original))) throw new AssertionError("The working route was remembered");
  }

  private static final class Probe extends HttpURLConnection {
    Probe(URL url) { super(url); }
    @Override public void connect() {}
    @Override public void disconnect() {}
    @Override public boolean usingProxy() { return false; }
    @Override public int getResponseCode() {
      if (!"bytes=0-31".equals(getRequestProperty("Range"))) throw new AssertionError("Probes should request a partial body");
      return 206;
    }
    @Override public String getHeaderField(String name) {
      return "Content-Range".equals(name) ? "bytes 0-31/128" : null;
    }
    @Override public InputStream getInputStream() throws IOException {
      if (url.getHost().equals("gitee.com")) {
        try { Thread.sleep(100); }
        catch (InterruptedException error) { Thread.currentThread().interrupt(); throw new IOException(error); }
      }
      return new ByteArrayInputStream(new byte[32]);
    }
  }
}
