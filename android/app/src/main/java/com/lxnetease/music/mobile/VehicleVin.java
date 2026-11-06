package com.lxnetease.music.mobile;

import android.content.Context;
import dalvik.system.PathClassLoader;
import java.io.File;
import java.util.Locale;

final class VehicleVin {
    private static final String DEVICE_API = "com.ecarx.xui.adaptapi.device.Device";
    private static final String[] SDK_JARS = {
        "/system/framework/ecarx.car.jar",
        "/system/framework/ecarx.adaptapi.jar",
        "/system/framework/ecarx.xui.adaptapi.jar"
    };
    private static final String[] VIN_PROPERTIES = {
        "persist.ecarx.device.vin", "ro.ecarx.device.vin", "persist.device.vin"
    };

    private VehicleVin() {}

    static String read(Context context) {
        String vin = readEcarx(context);
        if (vin != null) return vin;
        vin = readCarInfo(context);
        return vin == null ? readProperties() : vin;
    }

    private static String normalize(Object value) {
        if (!(value instanceof String)) return null;
        String vin = ((String) value).trim().toUpperCase(Locale.ROOT);
        if (!vin.matches("[A-HJ-NPR-Z0-9]{17}") || vin.matches("(.)\\1{16}")) return null;
        return vin;
    }

    private static String readEcarx(Context context) {
        try {
            StringBuilder paths = new StringBuilder();
            for (String path : SDK_JARS) {
                if (!new File(path).canRead()) continue;
                if (paths.length() > 0) paths.append(File.pathSeparator);
                paths.append(path);
            }
            ClassLoader loader = paths.length() == 0 ? context.getClassLoader()
                : new PathClassLoader(paths.toString(), context.getClassLoader());
            Class<?> api = Class.forName(DEVICE_API, true, loader);
            Object device = api.getMethod("create", Context.class).invoke(null, context.getApplicationContext());
            return normalize(api.getMethod("getVin").invoke(device));
        } catch (ReflectiveOperationException | RuntimeException | LinkageError ignored) {
            return null;
        }
    }

    private static String readCarInfo(Context context) {
        Object car = null;
        Class<?> api = null;
        try {
            api = Class.forName("android.car.Car");
            car = api.getMethod("createCar", Context.class).invoke(null, context);
            if (car == null) return null;
            Object info = api.getMethod("getCarManager", String.class).invoke(car, "info");
            return info == null ? null : normalize(info.getClass().getMethod("getVehicleId").invoke(info));
        } catch (ReflectiveOperationException | RuntimeException | LinkageError ignored) {
            return null;
        } finally {
            if (car != null) {
                try {
                    api.getMethod("disconnect").invoke(car);
                } catch (ReflectiveOperationException | RuntimeException ignored) {}
            }
        }
    }

    private static String readProperties() {
        try {
            Class<?> properties = Class.forName("android.os.SystemProperties");
            for (String name : VIN_PROPERTIES) {
                String vin = normalize(properties.getMethod("get", String.class, String.class).invoke(null, name, ""));
                if (vin != null) return vin;
            }
        } catch (ReflectiveOperationException | RuntimeException ignored) {}
        return null;
    }
}
