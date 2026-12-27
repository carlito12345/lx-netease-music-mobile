const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const native = 'node_modules/react-native-track-player/android/src/main/java/com/guichaguri/trackplayer/service/'
const manager = fs.readFileSync(native + 'MusicManager.java', 'utf8')
assert.match(fs.readFileSync(native + 'MusicService.java', 'utf8'), /steering\.setTransportEnabled\(MusicManager\.isLxTransportOwner\(\) &&/)
const ownership = manager.slice(manager.indexOf('    private static volatile boolean lxPlaybackRequested;'), manager.indexOf('    // One MediaSession/token'))
assert.match(ownership, /isLxTransportOwner/)
assert.match(manager, /public void beginLxPlayback\(\) \{\s*setLxTransportOwner\(true\)/)
assert.match(manager, /public void onPlay\(\) \{\s*setLxTransportOwner\(true\)/)
assert.match(manager, /public void onStop\(\) \{\s*yieldLxTransport\(\)/)
assert.match(manager, /if \(paused && !ducking\) \{ yieldLxTransport\(\);/)
assert.match(manager, /info != null && \(isLxPlaybackActive\(\) \|\| isLxTransportOwner\(\)\)/)
const files = {
  'android/os/Bundle.java': `package android.os;
public class Bundle extends java.util.HashMap<String,Object> {
 public Bundle(){} public Bundle(Bundle b){super(b);}
 public void putString(String k,String v){put(k,v);} public String getString(String k){return (String)get(k);}
 public String getString(String k,String d){Object v=get(k);return v instanceof String?(String)v:d;}
 public void putLong(String k,long v){put(k,v);} public long getLong(String k){return ((Number)getOrDefault(k,0L)).longValue();}
 public void putInt(String k,int v){put(k,v);} public int getInt(String k){return ((Number)getOrDefault(k,0)).intValue();}
 public void putDouble(String k,double v){put(k,v);} public void putBoolean(String k,boolean v){put(k,v);}
}`,
  'android/os/ResultReceiver.java': `package android.os; public class ResultReceiver {
 public void send(int c,Bundle b){onReceiveResult(c,b);} protected void onReceiveResult(int c,Bundle b){}
}`,
  'com/guichaguri/trackplayer/service/LxMediaHandshake.java': fs.readFileSync(native + 'LxMediaHandshake.java', 'utf8'),
  'com/guichaguri/trackplayer/service/MusicManager.java': `package com.guichaguri.trackplayer.service;
import android.os.Bundle;import java.lang.ref.WeakReference;
public class MusicManager {
 static WeakReference<MusicManager> lxCurrentManager = new WeakReference<>(null);
 static boolean lxNativePlaying; final Service service=new Service();
 static class Handler {java.util.List<Runnable> pending=new java.util.ArrayList<>();void post(Runnable r){pending.add(r);} void drain(){for(Runnable r:new java.util.ArrayList<>(pending))r.run();pending.clear();}}
 static class Service {Handler handler=new Handler();void emit(String s,Bundle b){}void syncLxSteering(){}}
 ${ownership}
 public static void main(String[] args){
  MusicManager m=new MusicManager();lxCurrentManager=new WeakReference<>(m);setLxTransportOwner(true);
  long first=getLxOwnerRevision();if(!isLxTransportOwner())throw new AssertionError("claim");
  // A pause changes engine state, not source selection.
  lxNativePlaying=false;lxPlaybackRequested=false;
  if(!isLxTransportOwner()||getLxOwnerRevision()!=first)throw new AssertionError("pause lost owner");
  onLxFactorySourceSelected();yieldLxTransport();setLxTransportOwner(true);m.service.handler.drain();
  if(!isLxTransportOwner())throw new AssertionError("old source event seized a newer claim");
  lxNativePlaying=true;onLxFactorySourceSelected();m.service.handler.drain();
  if(!isLxTransportOwner())throw new AssertionError("observation seized playing LX");
  lxNativePlaying=false;onLxFactorySourceSelected();m.service.handler.drain();
  if(isLxTransportOwner())throw new AssertionError("real source selection failed to hand off paused LX");
  System.out.println("PASS actual native paused reservation and source-selection generation checks");
 }
}`,
  'com/guichaguri/trackplayer/service/HandshakeCheck.java': `package com.guichaguri.trackplayer.service;
import android.os.*;import java.util.*;
public class HandshakeCheck {
 static class Receipt extends ResultReceiver {int code;Bundle state;protected void onReceiveResult(int c,Bundle b){code=c;state=new Bundle(b);}}
 static void check(boolean b,String s){if(!b)throw new AssertionError(s);}
 public static void main(String[] args){
  LxMediaHandshake h=new LxMediaHandshake();Bundle current=new Bundle();current.putString("owner","lx");current.putLong("revision",1);current.putLong("actions",62);current.putInt("state",2);
  List<String> calls=new ArrayList<>();Receipt r=new Receipt();Bundle hello=new Bundle();hello.putInt("version",1);
  check(!h.handle("unknown",hello,r,()->new Bundle(current),calls::add),"unknown command swallowed");
  h.handle(LxMediaHandshake.HELLO,hello,r,()->new Bundle(current),calls::add);check(r.code==0 && "capabilities".equals(r.state.getString("receipt")),"HELLO");
  Bundle request=new Bundle(r.state);request.putString("client","bridge-test");request.putString("action","PAUSE");request.putLong("sequence",1);
  h.handle(LxMediaHandshake.CONTROL,request,r,()->new Bundle(current),calls::add);
  h.handle(LxMediaHandshake.CONTROL,request,r,()->new Bundle(current),calls::add);
  check(calls.equals(Arrays.asList("PAUSE")) && "duplicate".equals(r.state.getString("receipt")),"repeated hardware command dispatched twice");
  request.putString("action","PLAY");request.putLong("sequence",2);h.handle(LxMediaHandshake.CONTROL,request,r,()->new Bundle(current),calls::add);check(calls.size()==2,"new press lost");
  request.putLong("sequence",3);current.putString("owner","oneos:3");current.putLong("revision",2);h.handle(LxMediaHandshake.CONTROL,request,r,()->new Bundle(current),calls::add);check(r.code==-2 && calls.size()==2,"stale LX command reached FM");
  request.putString("owner","oneos:3");request.putLong("revision",2);request.putString("session","old-process");h.handle(LxMediaHandshake.CONTROL,request,r,()->new Bundle(current),calls::add);check(r.code==-2,"old session accepted");
  h.handle(LxMediaHandshake.HELLO,hello,r,()->new Bundle(current),calls::add);request.putString("session",r.state.getString("session"));
  request.putString("action","TOGGLE");h.handle(LxMediaHandshake.CONTROL,request,r,()->new Bundle(current),calls::add);check(r.code==-1,"ambiguous toggle accepted");
  request.putString("action","NEXT");current.putLong("actions",6);h.handle(LxMediaHandshake.CONTROL,request,r,()->new Bundle(current),calls::add);check(r.code==-1,"unsupported capability accepted");
  request.putString("action","PAUSE");request.put("sequence","3");h.handle(LxMediaHandshake.CONTROL,request,r,()->new Bundle(current),calls::add);check(r.code==-1,"malformed sequence accepted");
  request.putLong("sequence",3);h.handle(LxMediaHandshake.CONTROL,request,null,()->new Bundle(current),calls::add);check(calls.size()==2,"no-receipt command executed");
  hello.putInt("version",2);h.handle(LxMediaHandshake.HELLO,hello,r,()->new Bundle(current),calls::add);check(r.code==-1,"unsupported version accepted");
  System.out.println("PASS actual handshake: capabilities, paused owner, receipts, duplicate/new presses, stale source/session, invalid fields and unsupported commands");
 }
}`,
}
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'lx-handshake-'))
try {
  const names = Object.entries(files).map(([name, value]) => {
    const p = path.join(directory, name);fs.mkdirSync(path.dirname(p), { recursive: true });fs.writeFileSync(p, value);return p
  })
  for (const [command, args] of [['javac', ['-d', directory, ...names]],
    ['java', ['-cp', directory, 'com.guichaguri.trackplayer.service.MusicManager']],
    ['java', ['-cp', directory, 'com.guichaguri.trackplayer.service.HandshakeCheck']]]) {
    assert.equal(spawnSync(command, args, { stdio: 'inherit' }).status, 0, command)
  }
} finally { fs.rmSync(directory, { recursive: true, force: true }) }
