package com.geely.desktop.vehicle.ambient;

import android.os.Bundle;
import android.os.IBinder;

interface ILxAmbientBridge {
    Bundle snapshot();
    // For operation 1 and frame: KX uses 0..71, EX uses -1..-64 when snapshot reports exPalette.
    boolean command(int operation, int value);
    boolean frame(IBinder owner, int colorIndex);
    void release(IBinder owner);
}
