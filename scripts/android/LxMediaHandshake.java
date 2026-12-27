package com.guichaguri.trackplayer.service;

import android.os.Bundle;
import android.os.ResultReceiver;
import java.util.LinkedHashMap;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.function.Supplier;

/** Session-scoped capability negotiation. Acknowledges dispatch, never pretends audio has started. */
public final class LxMediaHandshake {
    public static final String HELLO = "com.lxmusic.car.media.HELLO";
    public static final String CONTROL = "com.lxmusic.car.media.CONTROL";
    private final String session = UUID.randomUUID().toString();
    private final LinkedHashMap<String, Long> sequences = new LinkedHashMap<>();

    public boolean handle(String command, Bundle request, ResultReceiver reply,
            Supplier<Bundle> current, Consumer<String> dispatch) {
        if (!HELLO.equals(command) && !CONTROL.equals(command)) return false;
        if (reply == null) return true; // Negotiated commands always require a receipt.
        Bundle state = current.get();
        state.putInt("version", 1);
        state.putString("session", session);
        state.putString("receipt", "capabilities");
        int result = 0;
        if (request == null || !(request.get("version") instanceof Integer) || request.getInt("version") != 1) {
            result = -1; state.putString("receipt", "unsupported-version");
        } else if (CONTROL.equals(command)) {
            String client = request.get("client") instanceof String ? request.getString("client") : "";
            String action = request.get("action") instanceof String ? request.getString("action") : "";
            Object sequence = request.get("sequence");
            Object revision = request.get("revision");
            long seq = sequence instanceof Long ? (Long) sequence : -1;
            long rev = revision instanceof Long ? (Long) revision : -1;
            long capability = "PLAY".equals(action) ? 4 : "PAUSE".equals(action) ? 2
                    : "NEXT".equals(action) ? 32 : "PREVIOUS".equals(action) ? 16 : 0;
            if (!session.equals(request.get("session")) || !state.getString("owner", "none").equals(request.get("owner"))
                    || rev != state.getLong("revision")) {
                result = -2; state.putString("receipt", "stale-owner");
            } else if (client.isEmpty() || client.length() > 96 || seq < 1 || capability == 0
                    || (state.getLong("actions") & capability) == 0) {
                result = -1; state.putString("receipt", "invalid-or-unsupported");
            } else if (seq <= sequences.getOrDefault(client, 0L)) {
                state.putString("receipt", "duplicate");
            } else {
                if (!sequences.containsKey(client) && sequences.size() >= 32) {
                    result = -3; state.putString("receipt", "client-limit");
                } else {
                    // Bound memory without evicting IDs that could otherwise replay an old command.
                    sequences.put(client, seq);
                    try {
                        dispatch.accept(action);
                        state.putString("receipt", "dispatched");
                    } catch (RuntimeException error) {
                        result = -4; state.putString("receipt", "dispatch-failed");
                    }
                }
            }
        }
        reply.send(result, state);
        return true;
    }
}
