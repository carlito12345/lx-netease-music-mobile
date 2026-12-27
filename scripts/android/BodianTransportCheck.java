package com.lxnetease.music.mobile.crypto;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.zip.GZIPOutputStream;
public final class BodianTransportCheck {
  private static void check(String message, boolean result) { if (!result) throw new IllegalStateException(message); }
  public static void main(String[] args) throws Exception {
    byte[] json = "{\"code\":200,\"message\":\"波点\"}".getBytes(StandardCharsets.UTF_8);
    ByteArrayOutputStream plain = new ByteArrayOutputStream();
    plain.write(("HTTP/1.1 200 OK\r\nContent-Length: "+json.length+"\r\n\r\n").getBytes(StandardCharsets.US_ASCII)); plain.write(json);
    check("UTF-8 body", BodianTransport.readResponse(new ByteArrayInputStream(plain.toByteArray())).body.contains("波点"));
    ByteArrayOutputStream zipped = new ByteArrayOutputStream();
    try (GZIPOutputStream output = new GZIPOutputStream(zipped)) { output.write(json); }
    ByteArrayOutputStream chunked = new ByteArrayOutputStream();
    chunked.write(("HTTP/1.1 200 OK\r\nContent-Encoding: gzip\r\nTransfer-Encoding: chunked\r\n\r\n"+Integer.toHexString(zipped.size())+"\r\n").getBytes(StandardCharsets.US_ASCII));
    chunked.write(zipped.toByteArray()); chunked.write("\r\n0\r\n\r\n".getBytes(StandardCharsets.US_ASCII));
    check("Chunked gzip", BodianTransport.readResponse(new ByteArrayInputStream(chunked.toByteArray())).body.contains("波点"));
    try { BodianTransport.readResponse(new ByteArrayInputStream("HTTP/1.1 200 OK\r\nContent-Length: 60\r\n\r\nshort".getBytes(StandardCharsets.US_ASCII))); throw new IllegalStateException("Truncated body accepted"); } catch (EOFException expected) { }
    System.out.println("PASS: native UTF-8, chunked gzip and interrupted response handling");
  }
}
