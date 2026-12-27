package com.lxnetease.music.mobile.crypto;

import java.nio.file.Files;
import java.nio.file.Path;

public final class YouTubeAudioCheck {
  public static void main(String[] args) throws Exception {
    for (String address : new String[]{"https://youtubei.googleapis.com/youtubei/v1/player", "https://rr1---sn-test.googlevideo.com/videoplayback?expire=2000000000", "https://www.youtube.com/watch?v=BaW_jenozKc"}) {
      if (!YouTubeAudio.trusted(address, false)) throw new AssertionError("Official endpoint rejected");
    }
    for (String address : new String[]{"http://www.youtube.com/", "https://youtube.com.evil.test/", "https://notgooglevideo.com/a", "https://user@www.youtube.com/", "https://www.youtube.com:443/", "https://127.0.0.1/", "https://www.youtube.com/#fragment"}) {
      if (YouTubeAudio.trusted(address, false)) throw new AssertionError("Unsafe endpoint accepted");
    }
    if (YouTubeAudio.trusted("https://www.youtube.com/watch?v=BaW_jenozKc", true)) throw new AssertionError("Webpage accepted as audio");
    if (!"SAPISID=fixture; __Secure-3PSID=fixture".equals(YouTubeAudio.cleanCookie("sp_dc=must-not-leak; SAPISID=fixture; __Secure-3PSID=fixture"))) throw new AssertionError("Cookie scope failed");
    for (String raw : new String[]{"SID=x\r\nAuthorization: secret", "SID=x\0z", "x".repeat(32769)}) {
      try { YouTubeAudio.cleanCookie(raw); throw new AssertionError("Invalid cookie accepted"); } catch (java.io.IOException expected) { }
    }
    for (String id : new String[]{"../private", "https://evil.test/", "short"}) {
      try { YouTubeAudio.resolve(id, "", false); throw new AssertionError("Invalid video accepted"); } catch (java.io.IOException expected) { }
    }
    for (String query : new String[]{"", "x".repeat(257), "song\r\nCookie: secret", "song\0"}) {
      try { YouTubeAudio.search(query, ""); throw new AssertionError("Invalid music query accepted"); } catch (java.io.IOException expected) { }
    }
    System.out.println("PASS actual native YouTube endpoint, media host, cookie scope, header-injection and video-ID boundaries");
    if (args.length > 0 && args[0].equals("--live")) {
      String videoId = args.length > 2 ? args[2] : "jNQXAC9IVRw";
      YouTubeAudio.Result result = YouTubeAudio.resolve(videoId, "", true);
      if (result.duration < 5 || result.expiresAt <= System.currentTimeMillis()) throw new AssertionError("Invalid live audio metadata");
      if (YouTubeAudio.resolve(videoId, "", false) != result) throw new AssertionError("Audio URL cache missed");
      Files.writeString(Path.of(args[1]), result.url + "\n" + result.duration + "\n");
      System.out.println("PASS live public YouTube original-audio extraction, media response probe and unexpired URL reuse; duration=" + result.duration);
    }
    if (args.length > 0 && args[0].equals("--search")) {
      var songs = YouTubeAudio.search("怪物 Eason Chan", "");
      if (songs.isEmpty()) throw new AssertionError("Music search returned no songs");
      for (var song : songs) System.out.println(song.id + " | " + song.name + " | " + song.singer + " | " + song.duration);
      var candidate = songs.stream().filter(song -> song.name.equals("怪物") && song.singer.equals("Eason Chan") && Math.abs(song.duration - 192) < 5).findFirst().orElseThrow();
      var audio = YouTubeAudio.resolve(candidate.id, "", true);
      if (Math.abs(audio.duration - 192) >= 5) throw new AssertionError("Resolved song recording length changed");
      System.out.println("PASS reported Spotify 怪物 / Eason Chan has a matching full-length music-catalog recording and a playable audio response; duration=" + audio.duration);
    }
  }
}
