package com.lxnetease.music.mobile;

import androidx.annotation.NonNull;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.common.MapBuilder;
import com.facebook.react.uimanager.SimpleViewManager;
import com.facebook.react.uimanager.ThemedReactContext;
import com.facebook.react.uimanager.annotations.ReactProp;
import java.util.Map;

public final class ImmersiveEffectsManager extends SimpleViewManager<ImmersiveEffectsView> {
    @NonNull @Override public String getName() { return "ImmersiveEffectsView"; }

    @NonNull @Override protected ImmersiveEffectsView createViewInstance(@NonNull ThemedReactContext context) {
        return new ImmersiveEffectsView(context);
    }

    @ReactProp(name = "scene") public void setScene(ImmersiveEffectsView view, String value) { view.setScene(value); }
    @ReactProp(name = "pluginId") public void setPluginId(ImmersiveEffectsView view, String value) { view.setPluginId(value); }
    @ReactProp(name = "artwork") public void setArtwork(ImmersiveEffectsView view, String value) { view.setArtwork(value); }
    @ReactProp(name = "externalBackground") public void setExternalBackground(ImmersiveEffectsView view, boolean value) { view.setExternalBackground(value); }
    @ReactProp(name = "snapshot") public void setSnapshot(ImmersiveEffectsView view, String value) { view.setSnapshot(value); }
    @ReactProp(name = "active") public void setActive(ImmersiveEffectsView view, boolean value) { view.setActive(value); }
    @ReactProp(name = "reduced") public void setReduced(ImmersiveEffectsView view, boolean value) { view.setReduced(value); }

    @Override public Map<String, Integer> getCommandsMap() { return MapBuilder.of("spectrum", 1, "pointer", 2); }
    @Override public void receiveCommand(@NonNull ImmersiveEffectsView view, int id, ReadableArray args) {
        if (id == 1 && args != null && args.size() == 1) view.sendFrame(args.getString(0));
        if (id == 2 && args != null && args.size() == 3) view.sendPointer(args.getString(0), args.getDouble(1), args.getDouble(2));
    }

    @Override public Map<String, Object> getExportedCustomDirectEventTypeConstants() {
        return MapBuilder.of("topImmersiveEffectState", MapBuilder.of("registrationName", "onEffectState"));
    }

    @Override public void onDropViewInstance(@NonNull ImmersiveEffectsView view) {
        view.dispose();
        super.onDropViewInstance(view);
    }
}
