package com.lxnetease.music.mobile.crypto;
import java.util.Map;

public final class WebAccountCheck {
  private static void reject(String url, String body, Map<String,Object> headers) throws Exception {
    try { WebMusicAccount.validate(url,body,headers); }
    catch (IllegalArgumentException expected) { return; }
    throw new AssertionError("Unexpected endpoint/header accepted: "+url);
  }
  public static void main(String[] args) throws Exception {
    WebMusicAccount.validate("https://music.youtube.com/",null,Map.of("Cookie","SAPISID=test"));
    WebMusicAccount.validate("https://music.youtube.com/youtubei/v1/browse?key=test","{}",Map.of("Authorization","SAPISIDHASH test"));
    WebMusicAccount.validate("https://open.spotify.com/api/token?totp=123456",null,Map.of("Cookie","sp_dc=test"));
    WebMusicAccount.validate("https://api-partner.spotify.com/pathfinder/v2/query","{}",Map.of("Authorization","Bearer test"));
    WebMusicAccount.validate(WebMusicAccount.TOKEN_CONFIG,null,Map.of());
    for(String url:new String[]{"http://music.youtube.com/","https://music.youtube.com.evil.test/","https://user@music.youtube.com/","https://music.youtube.com:443/","https://music.youtube.com/#fragment","https://127.0.0.1/","https://music.youtube.com/youtubei/v1/player","https://open.spotify.com/evil"}) reject(url,null,Map.of());
    reject("https://api-partner.spotify.com/pathfinder/v2/query","{}",Map.of("Cookie","sp_dc=test"));
    reject(WebMusicAccount.TOKEN_CONFIG,null,Map.of("Cookie","sp_dc=test"));
    reject(WebMusicAccount.HASH_SOURCE,null,Map.of("Authorization","Bearer test"));
    reject(WebMusicAccount.HASH_SOURCE,"{}",Map.of());
    reject("https://music.youtube.com/",null,Map.of("Cookie","a\r\nX-Test: b"));
    reject("https://music.youtube.com/",null,Map.of("Cookie","a\0b"));
    reject("https://music.youtube.com/",null,Map.of("X-Arbitrary","test"));
    reject("https://music.youtube.com/",null,Map.of("Cookie",true));
    reject("https://music.youtube.com/youtubei/v1/browse","x".repeat(1024*1024+1),Map.of());
    String secret="GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
    long[] times={59L,1111111109L,1111111111L,1234567890L,2000000000L,20000000000L};
    String[] codes={"287082","081804","050471","005924","279037","353130"};
    for(int i=0;i<times.length;i++) if(!codes[i].equals(WebMusicAccount.totp(secret,times[i]))) throw new AssertionError("RFC 6238 mismatch");
    for(double time:new double[]{-1,Double.NaN,Double.POSITIVE_INFINITY}) {
      try { WebMusicAccount.totp(secret,time); throw new AssertionError("Invalid clock accepted"); }
      catch(IllegalArgumentException expected) {}
    }
    try { WebMusicAccount.origins("other"); throw new AssertionError("Unknown provider accepted"); }
    catch(IllegalArgumentException expected) {}
    System.out.println("PASS actual native HTTPS endpoint/header boundaries, public metadata receives no credentials, RFC 6238 HMAC-SHA1 vectors and invalid clock rejection");
  }
}
