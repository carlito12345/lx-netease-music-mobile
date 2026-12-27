package com.lxnetease.music.mobile.crypto;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.zip.GZIPInputStream;
import javax.net.ssl.*;

/** 波点桌面协议使用带 JSON 正文的 GET：https://github.com/Mintcolour/bodian-music-api 。 */
final class BodianTransport {
  static final int LIMIT = 4 * 1024 * 1024;
  static final class Response {
    final int status; final String body;
    Response(int status, String body) { this.status = status; this.body = body; }
  }
  static Response request(String address, String method, String text, Map<String, String> headers) throws Exception {
    URI url = new URI(address);
    String host = url.getHost();
    if (!"https".equals(url.getScheme()) || !Arrays.asList("bd-api.kuwo.cn", "mlyric.kuwo.cn").contains(host)
        || url.getUserInfo() != null || url.getPort() != -1 || url.getFragment() != null || !url.getPath().startsWith("/api/")
        || !("GET".equals(method) || "POST".equals(method))) throw new IOException("波点请求地址无效");
    byte[] body = (text == null ? "" : text).getBytes(StandardCharsets.UTF_8);
    if (body.length > 65536) throw new IOException("波点请求内容过长");
    Socket connection = new Socket();
    try {
      connection.connect(new InetSocketAddress(host, 443), 10000);
      try (SSLSocket socket = (SSLSocket)((SSLSocketFactory)SSLSocketFactory.getDefault()).createSocket(connection, host, 443, true)) {
        socket.setSoTimeout(15000);
        SSLParameters parameters = socket.getSSLParameters(); parameters.setEndpointIdentificationAlgorithm("HTTPS"); socket.setSSLParameters(parameters);
        socket.startHandshake();
        String path = url.getRawPath() + (url.getRawQuery() == null ? "" : "?" + url.getRawQuery());
        StringBuilder request = new StringBuilder(method).append(' ').append(path).append(" HTTP/1.1\r\nHost: ").append(host).append("\r\nConnection: close\r\nContent-Length: ").append(body.length).append("\r\n");
        for (Map.Entry<String, String> header : headers.entrySet()) {
          if (!header.getKey().matches("[A-Za-z0-9-]+") || header.getValue().indexOf('\r') >= 0 || header.getValue().indexOf('\n') >= 0) throw new IOException("波点请求头无效");
          if (Arrays.asList("host", "connection", "content-length", "transfer-encoding").contains(header.getKey().toLowerCase(Locale.ROOT))) continue;
          request.append(header.getKey()).append(": ").append(header.getValue()).append("\r\n");
        }
        OutputStream output = socket.getOutputStream(); output.write(request.append("\r\n").toString().getBytes(StandardCharsets.UTF_8)); output.write(body); output.flush();
        return readResponse(new BufferedInputStream(socket.getInputStream()));
      }
    } finally { connection.close(); }
  }
  static String line(InputStream input) throws IOException {
    ByteArrayOutputStream buffer = new ByteArrayOutputStream(); int value;
    while ((value = input.read()) != -1) {
      if (value == '\n') return new String(buffer.toByteArray(), StandardCharsets.US_ASCII).replace("\r", "");
      if (buffer.size() >= 8192) throw new IOException("波点响应头过长");
      buffer.write(value);
    }
    throw new EOFException("波点响应中断");
  }
  static void copy(InputStream input, OutputStream output, long count) throws IOException {
    byte[] buffer = new byte[8192]; long total = 0;
    while (count < 0 || total < count) {
      int size = input.read(buffer, 0, (int)Math.min(buffer.length, count < 0 ? buffer.length : count - total));
      if (size == -1) { if (count >= 0) throw new EOFException("波点响应不完整"); break; }
      total += size; if (total > LIMIT || output instanceof ByteArrayOutputStream && ((ByteArrayOutputStream)output).size() + size > LIMIT) throw new IOException("波点响应过大");
      output.write(buffer, 0, size);
    }
  }
  static Response readResponse(InputStream input) throws IOException {
    String first = line(input); String[] status = first.split(" ", 3);
    if (status.length < 2 || !status[0].startsWith("HTTP/1.")) throw new IOException("波点响应格式无效");
    int code; try { code = Integer.parseInt(status[1]); } catch (NumberFormatException error) { throw new IOException("波点响应状态无效"); }
    Map<String, String> headers = new HashMap<>();
    for (int i = 0; ; i++) {
      if (i >= 100) throw new IOException("波点响应头过多");
      String header = line(input); if (header.isEmpty()) break;
      int split = header.indexOf(':'); if (split <= 0) throw new IOException("波点响应头无效");
      headers.put(header.substring(0, split).toLowerCase(Locale.ROOT), header.substring(split + 1).trim().toLowerCase(Locale.ROOT));
    }
    ByteArrayOutputStream bytes = new ByteArrayOutputStream();
    if (headers.getOrDefault("transfer-encoding", "").contains("chunked")) {
      for (;;) {
        String size = line(input).split(";", 2)[0].trim(); long length;
        try { length = Long.parseLong(size, 16); } catch (NumberFormatException error) { throw new IOException("波点响应分块无效"); }
        if (length < 0 || length > LIMIT) throw new IOException("波点响应分块过大");
        if (length == 0) break;
        copy(input, bytes, length); if (!line(input).isEmpty()) throw new IOException("波点响应分块不完整");
      }
    } else {
      long length = -1;
      if (headers.containsKey("content-length")) {
        try { length = Long.parseLong(headers.get("content-length")); } catch (NumberFormatException error) { throw new IOException("波点响应长度无效"); }
        if (length < 0 || length > LIMIT) throw new IOException("波点响应过大");
      }
      copy(input, bytes, length);
    }
    byte[] raw = bytes.toByteArray();
    if (headers.getOrDefault("content-encoding", "").contains("gzip")) {
      ByteArrayOutputStream decoded = new ByteArrayOutputStream();
      try (InputStream gzip = new GZIPInputStream(new ByteArrayInputStream(raw))) { copy(gzip, decoded, -1); }
      raw = decoded.toByteArray();
    }
    return new Response(code, new String(raw, StandardCharsets.UTF_8));
  }
}
