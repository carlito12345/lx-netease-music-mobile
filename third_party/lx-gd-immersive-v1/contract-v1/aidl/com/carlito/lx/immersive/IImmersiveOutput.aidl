package com.carlito.lx.immersive;

import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import com.carlito.lx.immersive.IImmersiveListener;

interface IImmersiveOutput {
    int getProtocolVersion();
    Bundle getCapabilities();
    Bundle getSnapshot();
    void subscribe(IImmersiveListener listener);
    void unsubscribe(IImmersiveListener listener);
    Bundle getLyricsPage(long sessionGeneration, long trackRevision, long lyricsRevision,
        int start, int maxRows);
    ParcelFileDescriptor openArtwork(long sessionGeneration, long trackRevision,
        long artworkRevision);
}
