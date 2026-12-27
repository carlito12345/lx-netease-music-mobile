const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const source = process.env.LX_EXO_PAUSE_SOURCE || 'node_modules/react-native-track-player/android/src/main/java/com/guichaguri/trackplayer/service/player/ExoPlayback.java'
const method = fs.readFileSync(source, 'utf8').match(/public void pause\(\)\s*\{[\s\S]*?\n    \}/)?.[0]
assert.ok(method, 'The installed ExoPlayback pause method must be present')
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'lx-playback-pause-'))
try {
  fs.writeFileSync(path.join(directory, 'PlaybackPauseCheck.java'), `
public final class PlaybackPauseCheck {
  static final class Player {
    boolean playing;
    int changes;
    boolean getPlayWhenReady() { return playing; }
    void setPlayWhenReady(boolean ready) {
      if (!playing && !ready) throw new AssertionError("Repeated pause can echo audio-focus loss");
      playing = ready;
      changes++;
    }
  }
  final Player player = new Player();
  ${method}
  public static void main(String[] args) {
    PlaybackPauseCheck playback = new PlaybackPauseCheck();
    playback.pause(); // The engine already paused itself after an audio-focus loss.
    if (playback.player.changes != 0) throw new AssertionError("Already-paused engine was changed");
    for (int i = 1; i <= 8; i++) {
      playback.player.playing = true;
      playback.pause();
      playback.pause();
      if (playback.player.playing || playback.player.changes != i) throw new AssertionError("Pause did not settle once");
    }
    System.out.println("PASS installed native pause is idempotent after focus loss and across eight play/pause cycles");
  }
}`)
  for (const [command, args] of [['javac', ['-d', directory, path.join(directory, 'PlaybackPauseCheck.java')]], ['java', ['-cp', directory, 'PlaybackPauseCheck']]]) {
    const result = spawnSync(command, args, { stdio: 'inherit' })
    assert.equal(result.status, 0, command + ' pause regression failed')
  }
} finally {
  assert.ok(directory.startsWith(path.join(os.tmpdir(), 'lx-playback-pause-')))
  fs.rmSync(directory, { recursive: true, force: true })
}
