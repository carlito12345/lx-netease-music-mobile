package com.lxnetease.music.mobile.plugins;

public final class PluginMirrorCheck {
  public static void main(String[] args) {
    String original = "https://gitee.com/carlito12345/lx-music-plugins/raw/master/catalog-v1.json";
    String catalogue = "https://raw.githubusercontent.com/carlito12345/lx-music-plugins/mirror/lx-music-plugins/master/catalog-v1.json";
    if (!catalogue.equals(PluginMirror.githubUrl(original))) throw new AssertionError("Catalogue mirror path");

    String part = "https://raw.giteeusercontent.com/carlito12345/lx-music-fonts-05/raw/master/fonts/pack.lxpart";
    if (PluginMirror.githubUrl(part) != null) throw new AssertionError("Font shards stay outside the plugin mirror");
    for (String unrelated : new String[] {original + "?token=value", original.replace("gitee.com", "example.org"),
        original.replace("master/", "master/../"), original.replace("carlito12345", "other-owner")}) {
      if (PluginMirror.githubUrl(unrelated) != null) throw new AssertionError("Unexpected mirrored URL");
    }
  }
}
