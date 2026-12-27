package com.lxnetease.music.mobile;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.GeneralSecurityException;
import java.util.Locale;

/** ANDROID_ID is scoped to signing key, user and device; the raw value stays on the device. */
final class TestDeviceIdentity {
    static String derive(String packageName, String androidId) throws GeneralSecurityException {
        if (androidId == null) return null;
        String normalized = androidId.toLowerCase(Locale.ROOT);
        if (!normalized.matches("[0-9a-f]{1,16}") || normalized.matches("0+") || normalized.equals("9774d56d682e549c")) return null;
        String value = "LX-TEST-DEVICE-1\n" + packageName + "\n" + normalized;
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
        StringBuilder hex = new StringBuilder(64);
        for (byte b : digest) hex.append(Character.forDigit((b >>> 4) & 15, 16)).append(Character.forDigit(b & 15, 16));
        return hex.toString();
    }
}
