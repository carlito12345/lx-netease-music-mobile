package com.lxnetease.music.mobile;

import com.reactnativenavigation.NavigationActivity;
import android.content.Intent;
import android.os.Bundle;

public class MainActivity extends NavigationActivity {
    @Override
    protected void attachBaseContext(android.content.Context base) {
        super.attachBaseContext(ComfortDisplay.wrap(base));
    }

    @Override
    public void onConfigurationChanged(android.content.res.Configuration configuration) {
        super.onConfigurationChanged(ComfortDisplay.refresh(this, configuration));
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        setIntent(PlayerControlIntent.normalize(getIntent()));
        ComfortDisplay.refresh(this, getResources().getConfiguration());
        super.onCreate(savedInstanceState);
    }

    @Override
    public void onNewIntent(Intent intent) {
        Intent normalized = PlayerControlIntent.normalize(intent);
        setIntent(normalized);
        super.onNewIntent(normalized);
    }

    @Override protected void onStart() {
        super.onStart();
        ImmersiveLyricsService.setActivityVisible(true);
    }

    @Override protected void onStop() {
        ImmersiveLyricsService.setActivityVisible(false);
        super.onStop();
    }
}
