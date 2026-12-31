package com.carlito.lx.immersive;

import android.os.Bundle;

oneway interface IImmersiveListener {
    void onState(in Bundle snapshot);
}
