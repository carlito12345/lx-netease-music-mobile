package com.lxnetease.music.mobile;

import android.app.Activity;
import android.content.Context;
import android.content.res.Configuration;
import android.content.res.Resources;
import android.graphics.Rect;
import android.os.Build;
import android.view.WindowManager;

/** App-local sizing for large, low-density windows. Never changes system display settings. */
public final class ComfortDisplay {
    private ComfortDisplay() {}
    private static volatile float runningScale = Float.NaN;
    public static boolean validScale(double value) { return Double.isFinite(value) && value >= 0.85 && value <= 1.30; }
    public static float savedScale(Context context) {
        try {
            float value = context.getSharedPreferences("lx_display", Context.MODE_PRIVATE).getFloat("scale", 1f);
            return validScale(value) ? value : 1f;
        } catch (RuntimeException ignored) { return 1f; }
    }
    public static float runningScale(Context context) {
        if (Float.isNaN(runningScale)) runningScale = savedScale(context);
        return runningScale;
    }
    public static boolean saveScale(Context context, double value) {
        if (!validScale(value)) throw new IllegalArgumentException("Invalid display scale");
        return context.getSharedPreferences("lx_display", Context.MODE_PRIVATE).edit().putFloat("scale", (float)value).commit();
    }
    static int densityFor(int systemDpi, float shortPx, float scale) {
        int automatic = Math.max(systemDpi, Math.min(Math.round(systemDpi * 1.8f), Math.round(shortPx * 160f / 720f)));
        return Math.max(1, Math.round(automatic * scale));
    }

    static Configuration configuration(Context context, Configuration source) {
        Configuration result = new Configuration(source);
        int sourceDpi = source.densityDpi;
        int systemDpi = Resources.getSystem().getDisplayMetrics().densityDpi;
        if (sourceDpi <= 0 || systemDpi <= 0) return result;
        float widthPx = source.screenWidthDp * sourceDpi / 160f;
        float heightPx = source.screenHeightDp * sourceDpi / 160f;
        float shortPx = source.smallestScreenWidthDp * sourceDpi / 160f;
        // Window bounds exclude neither IME nor system bars, keeping control size stable
        // while the keyboard opens. Activity metrics also support split-screen resizing.
        if (Build.VERSION.SDK_INT >= 30 && context instanceof Activity) {
            WindowManager manager = (WindowManager) context.getSystemService(Context.WINDOW_SERVICE);
            Rect bounds = manager.getCurrentWindowMetrics().getBounds();
            widthPx = bounds.width();
            heightPx = bounds.height();
            shortPx = Math.min(widthPx, heightPx);
        }
        if (shortPx <= 0) shortPx = Math.min(widthPx, heightPx);
        float shortDp = shortPx * 160f / systemDpi;
        // Continuous onset at the existing 720 dp tablet canvas, capped at 1.8x.
        // A tiny resize must not suddenly enlarge every control by a full step.
        int density = densityFor(systemDpi, shortPx, runningScale(context));
        result.densityDpi = density;
        result.screenWidthDp = Math.round(widthPx * 160f / density);
        result.screenHeightDp = Math.round(heightPx * 160f / density);
        result.smallestScreenWidthDp = Math.round(shortPx * 160f / density);
        // Keep the user's fontScale; Android derives scaledDensity from this configuration.
        return result;
    }

    static Context wrap(Context base) {
        return base.createConfigurationContext(configuration(base, base.getResources().getConfiguration()));
    }

    @SuppressWarnings("deprecation") // Resources has no replacement for updating a live RN context.
    static Configuration refresh(Activity activity, Configuration source) {
        Configuration adjusted = configuration(activity, source);
        activity.getResources().updateConfiguration(adjusted, null);
        activity.getApplication().getResources().updateConfiguration(adjusted, null);
        return adjusted;
    }
}
