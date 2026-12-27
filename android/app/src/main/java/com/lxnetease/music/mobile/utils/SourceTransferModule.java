package com.lxnetease.music.mobile.utils;

import com.facebook.react.bridge.*;
import com.facebook.react.modules.core.DeviceEventManagerModule;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

/** A short-lived LAN receiver, opened only while the source-import screen is visible. */
public final class SourceTransferModule extends ReactContextBaseJavaModule {
    private static final int MAX_SCRIPT = 2 * 1024 * 1024;
    private volatile ServerSocket server;
    private volatile Socket connection;
    private String token;
    private final ReactApplicationContext context;

    public SourceTransferModule(ReactApplicationContext context) { super(context); this.context = context; }
    @Override public String getName() { return "SourceTransfer"; }
    @ReactMethod public void addListener(String name) {}
    @ReactMethod public void removeListeners(double count) {}

    @ReactMethod public synchronized void start(Promise promise) {
        stop();
        try {
            String address = null;
            for (NetworkInterface network : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!network.isUp() || network.isLoopback()) continue;
                for (InetAddress ip : Collections.list(network.getInetAddresses())) {
                    if (ip instanceof Inet4Address && ip.isSiteLocalAddress()) {
                        address = ip.getHostAddress();
                        if (network.getName().startsWith("wlan")) break;
                    }
                }
                if (address != null && network.getName().startsWith("wlan")) break;
            }
            if (address == null) throw new IOException("请先连接 Wi-Fi 或有线局域网");
            ServerSocket current = new ServerSocket();
            current.bind(new InetSocketAddress(InetAddress.getByName(address), 0));
            current.setSoTimeout(1000);
            server = current;
            token = UUID.randomUUID().toString().replace("-", "");
            final String sessionToken = token;
            String url = "http://" + address + ":" + current.getLocalPort() + "/" + token;
            Thread thread = new Thread(() -> serve(current, sessionToken), "LX-source-transfer");
            thread.setDaemon(true); thread.start();
            promise.resolve(url);
        } catch (Exception error) { stop(); promise.reject("TRANSFER_START", error.getMessage()); }
    }

    private void serve(ServerSocket current, String sessionToken) {
        long expires = System.currentTimeMillis() + 10 * 60 * 1000;
        try {
            while (server == current && System.currentTimeMillis() < expires) {
                try (Socket socket = current.accept()) {
                    connection = socket;
                    socket.setSoTimeout(8000);
                    handle(socket, sessionToken);
                } catch (SocketTimeoutException ignored) {
                } catch (IOException ignored) {
                } finally { connection = null; }
            }
        } finally {
            synchronized (this) { if (server == current) { stop(); emit("expired", ""); } }
        }
    }

    private void handle(Socket socket, String sessionToken) throws IOException {
        InputStream input = new BufferedInputStream(socket.getInputStream());
        ByteArrayOutputStream headers = new ByteArrayOutputStream();
        int matched = 0;
        byte[] end = {13, 10, 13, 10};
        while (headers.size() < 16384 && matched < 4) {
            int next = input.read(); if (next < 0) return;
            headers.write(next); matched = next == end[matched] ? matched + 1 : (next == 13 ? 1 : 0);
        }
        if (matched != 4) { reply(socket, 400, "text/plain", "请求头过长"); return; }
        String[] lines = new String(headers.toByteArray(), StandardCharsets.US_ASCII).split("\r\n");
        String[] request = lines[0].split(" ");
        if (request.length < 2 || !request[1].equals("/" + sessionToken)) { reply(socket, 404, "text/plain", "连接已失效"); return; }
        if (request[0].equals("GET")) { reply(socket, 200, "text/html", page()); return; }
        if (!request[0].equals("POST")) { reply(socket, 405, "text/plain", "不支持此请求"); return; }
        int length = -1;
        String host = "", origin = "";
        for (String line : lines) {
            int separator = line.indexOf(':'); if (separator < 0) continue;
            String key = line.substring(0, separator).toLowerCase(Locale.ROOT);
            String value = line.substring(separator + 1).trim();
            if (key.equals("content-length")) { try { length = Integer.parseInt(value); } catch (NumberFormatException ignored) {} }
            if (key.equals("host")) host = value;
            if (key.equals("origin")) origin = value;
        }
        if (!origin.isEmpty() && !origin.equals("http://" + host)) { reply(socket, 403, "text/plain", "请使用扫码页面上传"); return; }
        if (length <= 0 || length > MAX_SCRIPT) { reply(socket, 413, "text/plain", "请选择小于 2 MB 的 JS 音源文件"); return; }
        byte[] bytes = new byte[length];
        int received = 0;
        while (received < length) {
            int count = input.read(bytes, received, length - received); if (count < 0) return; received += count;
        }
        emit("received", new String(bytes, StandardCharsets.UTF_8));
        reply(socket, 200, "text/plain", "发送成功，请在播放器上确认导入。");
    }

    private void reply(Socket socket, int status, String type, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        String headers = "HTTP/1.1 " + status + " OK\r\nContent-Type: " + type + "; charset=utf-8\r\nContent-Length: " + bytes.length + "\r\nConnection: close\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nContent-Security-Policy: default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'\r\n\r\n";
        OutputStream output = socket.getOutputStream();
        output.write(headers.getBytes(StandardCharsets.US_ASCII)); output.write(bytes); output.flush();
    }

    private String page() {
        return "<!doctype html><html lang=zh-CN><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>LX-N 音源传送</title>"
            + "<style>body{background:#080d13;color:#f3f5f8;font:18px system-ui;padding:30px;max-width:600px;margin:auto}h1{font-size:28px}p{color:#aeb8c6;line-height:1.7}input,button{display:block;margin:24px 0;max-width:100%;font:inherit}button{background:#e8b94f;color:#14100a;border:0;border-radius:14px;padding:16px 24px}button:disabled{opacity:.5}</style>"
            + "<h1>添加洛雪音源</h1><p>选择手机上的 .js 音源文件，发送后在播放器确认导入。请保持播放器的扫码页面打开。</p><input id=file type=file accept='.js,text/javascript,application/javascript'><button id=send>发送到播放器</button><p id=status role=status></p>"
            + "<script>document.getElementById('send').onclick=async function(){const file=document.getElementById('file').files[0],status=document.getElementById('status');if(!file||!file.name.toLowerCase().endsWith('.js')||file.size>2097152){status.textContent='请选择小于 2 MB 的 .js 文件';return}this.disabled=true;status.textContent='正在发送…';try{const result=await fetch(location.pathname,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:await file.text()});status.textContent=await result.text()}catch(e){status.textContent='发送失败，请检查设备是否在同一 Wi-Fi'}finally{this.disabled=false}}</script></html>";
    }

    private void emit(String status, String script) {
        if (!context.hasActiveReactInstance()) return;
        WritableMap data = Arguments.createMap(); data.putString("status", status); data.putString("script", script);
        context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class).emit("sourceTransfer", data);
    }
    @ReactMethod public synchronized void stop() {
        ServerSocket current = server; server = null;
        try { if (current != null) current.close(); } catch (IOException ignored) {}
        try { if (connection != null) connection.close(); } catch (IOException ignored) {}
    }
    @Override public void invalidate() { stop(); super.invalidate(); }
}
