package com.carlito.lx.immersive.surface;

import android.os.Bundle;
import com.carlito.lx.immersive.surface.IImmersiveSurfaceListener;

interface IImmersiveSurface {
    Bundle getCapabilities();
    void openSurface(long requestId, in Bundle target, IImmersiveSurfaceListener listener);
    void resizeSurface(long requestId, int width, int height, IImmersiveSurfaceListener listener);
    void closeSurface(long requestId, IImmersiveSurfaceListener listener);
    oneway void updateOutput(long requestId, in Bundle options, IImmersiveSurfaceListener listener);
}
