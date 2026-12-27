// Replays the real G636 DOWN/UP/UP trace against the installed native input class.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const source = process.env.LX_STEERING_SOURCE || 'node_modules/react-native-track-player/android/src/main/java/com/guichaguri/trackplayer/service/LxSteeringInput.java'
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'lx-steering-'))
const files = {
  'android/content/ComponentName.java': `package android.content; public class ComponentName {
    public final String pkg, cls; public ComponentName(String p,String c){pkg=p;cls=c;}
  }`,
  'android/content/Context.java': `package android.content; public class Context {
    public static final int BIND_AUTO_CREATE=1;
    public final android.content.pm.PackageManager pm=new android.content.pm.PackageManager();
    public Context getApplicationContext(){return this;} public String getPackageName(){return "com.lxmusic.car";}
    public ClassLoader getClassLoader(){return getClass().getClassLoader();}
    public android.content.pm.PackageManager getPackageManager(){return pm;}
    public boolean bindService(Intent i,ServiceConnection c,int flags){return false;}
    public void unbindService(ServiceConnection c){}
  }`,
  'android/content/Intent.java': 'package android.content; public class Intent { public Intent setClassName(String p,String c){return this;} }',
  'android/content/ServiceConnection.java': `package android.content; public interface ServiceConnection {
    void onServiceConnected(ComponentName n,android.os.IBinder b); void onServiceDisconnected(ComponentName n);
    default void onNullBinding(ComponentName n){} default void onBindingDied(ComponentName n){}
  }`,
  'android/content/pm/ApplicationInfo.java': 'package android.content.pm; public class ApplicationInfo { public static final int FLAG_STOPPED=0x200000; public boolean enabled=true; public int flags; }',
  'android/content/pm/ServiceInfo.java': 'package android.content.pm; public class ServiceInfo { public boolean enabled=true; public ApplicationInfo applicationInfo=new ApplicationInfo(); }',
  'android/content/pm/PackageManager.java': `package android.content.pm; public class PackageManager {
    public final java.util.Map<String,ServiceInfo> services=new java.util.HashMap<>();
    public ServiceInfo getServiceInfo(android.content.ComponentName n,int flags) throws NameNotFoundException {
      if(android.os.Looper.myLooper()==android.os.Looper.getMainLooper())throw new AssertionError("Controller query blocked the main looper");
      ServiceInfo s=services.get(n.cls); if(s==null)throw new NameNotFoundException(); return s;
    }
    public static class NameNotFoundException extends Exception {}
  }`,
  'android/os/IBinder.java': `package android.os; public interface IBinder {
    boolean transact(int c,Parcel d,Parcel r,int f) throws RemoteException; boolean isBinderAlive();
  }`,
  'android/os/IInterface.java': 'package android.os; public interface IInterface { IBinder asBinder(); }',
  'android/os/Binder.java': `package android.os; public class Binder implements IBinder {
    public void attachInterface(IInterface i,String s){} public boolean isBinderAlive(){return true;}
    protected boolean onTransact(int c,Parcel d,Parcel r,int f) throws RemoteException {return false;}
    public boolean transact(int c,Parcel d,Parcel r,int f) throws RemoteException {return onTransact(c,d,r,f);}
  }`,
  'android/os/Parcel.java': `package android.os; public class Parcel {
    final java.util.List<Object> values=new java.util.ArrayList<>(); int index;
    public static Parcel obtain(){return new Parcel();} public void recycle(){} public void readException(){}
    public void writeInterfaceToken(String t){} public void enforceInterface(String t){} public void writeNoException(){}
    public int readInt(){return (Integer)values.get(index++);} public void writeInt(int i){values.add(i);}
    public IBinder readStrongBinder(){return (IBinder)values.get(index++);} public void writeStrongBinder(IBinder b){values.add(b);}
    public void writeString(String s){} public void writeIntArray(int[] a){}
  }`,
  'android/os/RemoteException.java': 'package android.os; public class RemoteException extends Exception {}',
  'android/os/Looper.java': `package android.os; public class Looper {
    static final Looper MAIN=new Looper(); static Looper current=MAIN;
    public static Looper getMainLooper(){return MAIN;} public static Looper myLooper(){return current;}
  }`,
  'android/os/HandlerThread.java': `package android.os; public class HandlerThread {
    final Looper looper=new Looper(); public HandlerThread(String name){} public void start(){}
    public Looper getLooper(){return looper;} public boolean quitSafely(){return true;}
  }`,
  'android/os/Handler.java': `package android.os; public class Handler {
    final Looper looper; public Handler(Looper l){looper=l;} public boolean post(Runnable r){Looper before=Looper.current;Looper.current=looper;try{r.run();}finally{Looper.current=before;}return true;}
    public boolean postDelayed(Runnable r,long t){return true;} public void removeCallbacks(Runnable r){} public void removeCallbacksAndMessages(Object token){}
  }`,
  'android/os/SystemClock.java': 'package android.os; public class SystemClock { public static long now; public static long uptimeMillis(){return now;} }',
  'android/os/Build.java': 'package android.os; public class Build { public static String MODEL="G636",DEVICE="fx11_low",PRODUCT="qa"; }',
  'android/util/Log.java': 'package android.util; public class Log { public static int d(String t,String m){return 0;} public static int d(String t,String m,Throwable e){return 0;} }',
  'android/view/KeyEvent.java': `package android.view; public class KeyEvent {
    public static final int ACTION_DOWN=0,ACTION_UP=1,KEYCODE_BUTTON_MODE=110;
    final int action,key,repeat; final long time; final boolean canceled;
    public KeyEvent(int a,int k,long t,int r,boolean c){action=a;key=k;time=t;repeat=r;canceled=c;}
    public int getAction(){return action;} public int getKeyCode(){return key;} public long getEventTime(){return time;}
    public int getRepeatCount(){return repeat;} public boolean isCanceled(){return canceled;}
  }`,
  'dalvik/system/PathClassLoader.java': 'package dalvik.system; public class PathClassLoader extends ClassLoader { public PathClassLoader(String p,ClassLoader c){super(c);} }',
  'com/ecarx/xui/adaptapi/input/IKeyCallback.java': `package com.ecarx.xui.adaptapi.input; public interface IKeyCallback {
    boolean onKeyPressed(int key); boolean onKeyReleased(int key);
  }`,
  'com/ecarx/xui/adaptapi/input/Input.java': `package com.ecarx.xui.adaptapi.input; public class Input {
    public static IKeyCallback callback; public static int requests,releases;
    public static Input create(android.content.Context c){return new Input();}
    public void connect(){} public int[] requestKeysInterception(int[] keys,IKeyCallback c){requests++;callback=c;return keys;}
    public boolean abandonKeysInterception(IKeyCallback c){releases++;return true;}
  }`,
  'com/guichaguri/trackplayer/service/SteeringCheck.java': `package com.guichaguri.trackplayer.service;
import android.content.Context; import android.content.pm.*; import android.os.SystemClock; import android.view.KeyEvent;
import com.ecarx.xui.adaptapi.input.Input; import java.lang.reflect.*; import java.util.*;
public final class SteeringCheck {
  static void check(boolean ok,String text){if(!ok)throw new AssertionError(text);}
  static void down(int key,long time){SystemClock.now=time;Input.callback.onKeyPressed(key);}
  static void up(int key,long time){SystemClock.now=time;Input.callback.onKeyReleased(key);}
  static void owner(LxSteeringInput input) throws Exception {Method m=LxSteeringInput.class.getDeclaredMethod("syncOwnership");m.setAccessible(true);m.invoke(input);}
  static boolean activity(LxSteeringInput input,int action,int key,long time,int repeat,boolean canceled) throws Exception {
    Method m=LxSteeringInput.class.getDeclaredMethod("handleActivityKey",KeyEvent.class);m.setAccessible(true);
    return (Boolean)m.invoke(input,new KeyEvent(action,key,time,repeat,canceled));
  }
  static void phase(LxSteeringInput input,String origin,int action,int key,long time) throws Exception {
    Class o=Class.forName("com.guichaguri.trackplayer.service.LxSteeringInput$Origin");
    Method m=LxSteeringInput.class.getDeclaredMethod("phase",int.class,o,int.class,long.class,boolean.class);m.setAccessible(true);
    m.invoke(input,key,Enum.valueOf(o,origin),action,time,false);
  }
  public static void main(String[] args) throws Exception {
    Context context=new Context();List<Integer> commands=new ArrayList<>();
    LxSteeringInput input=new LxSteeringInput(context,commands::add); input.setTransportEnabled(true);
    check(Input.requests>0,"Standalone LX did not acquire hardware keys");
    down(200085,657);up(200085,821);up(200085,852);
    check(commands.equals(Arrays.asList(85)),"Real G636 one-DOWN/two-UP trace executed more than once: "+commands);
    down(200085,900);up(200085,930);down(200085,950);up(200085,980);
    check(commands.size()==3,"Fast separate presses were lost");
    down(210005,2000);down(210005,2100);down(210005,2200);up(210005,2500);up(210005,2532);
    check(commands.size()==4 && commands.get(3)==87,"Held key or alias executed twice");
    down(200088,3000);activity(input,0,210006,3001,0,false);
    input.handleMediaSessionKey(new KeyEvent(0,88,3002,0,false));
    up(200088,3100);activity(input,1,210006,3101,0,false);
    input.handleMediaSessionKey(new KeyEvent(1,88,3102,0,false));up(200088,3132);
    check(commands.size()==5 && commands.get(4)==88,"Activity/AMS/SDK copies escaped shared coalescing");
    activity(input,0,200085,4000,0,false);activity(input,0,200085,4050,1,false);
    activity(input,1,200085,4100,0,true);activity(input,1,200085,4132,0,false);
    check(commands.size()==5,"Canceled key executed");
    phase(input,"ONEOS_RAW",0,85,5000);phase(input,"ONEOS_RAW",1,85,5100);
    phase(input,"ONEOS_RAW",1,85,5132);phase(input,"ONEOS_SHORT",1,85,5133);
    check(commands.size()==6,"OneOS raw/short duplicate executed");
    phase(input,"ONEOS_SHORT",1,87,6000);phase(input,"ONEOS_SHORT",1,87,6032);
    check(commands.size()==7,"Release-only firmware duplicate executed");
    System.out.println("PASS real DOWN/UP/UP trace, rapid presses, hold, aliases, cancellation, Activity/AMS/XUI/OneOS coalescing");
    ServiceInfo bridge=new ServiceInfo();context.pm.services.put("com.geely.desktop.vehicle.bridge.VehicleBridgeService",bridge);
    // Before the periodic owner check, no already-queued callback may execute.
    down(200085,7000);up(200085,7100);up(200085,7132);
    check(commands.size()==7 && Input.releases>0,"External startup did not release LX interception");
    check(activity(input,0,200085,7200,0,false) && activity(input,1,200085,7300,0,false),"Foreground raw keys were not consumed during yield");
    check(input.handleMediaSessionKey(new KeyEvent(0,85,7200,0,false)) && input.handleMediaSessionKey(new KeyEvent(1,85,7300,0,false)),"AMS raw keys escaped yield");
    check(commands.size()==7,"External owner and LX both executed");
    check(!activity(input,1,200110,7400,0,false),"MODE must remain with factory");
    check(!input.handleMediaSessionKey(new KeyEvent(1,24,7400,0,false)),"Volume must remain with factory");
    input.setTransportEnabled(false);
    check(input.handleMediaSessionKey(new KeyEvent(1,85,7500,0,false)),"Factory raw AMS copy bypassed external-owner guard");
    check(commands.size()==7,"Factory yield executed LX transport");
    input.setTransportEnabled(true);int requests=Input.requests;
    bridge.applicationInfo.flags=ApplicationInfo.FLAG_STOPPED;owner(input);
    check(Input.requests>requests,"Stopped controller blocked standalone fallback");
    down(200085,8000);up(200085,8100);up(200085,8132);check(commands.size()==8,"Fallback key failed");
    bridge.applicationInfo.flags=0;bridge.enabled=false;owner(input);
    down(200085,9000);up(200085,9100);check(commands.size()==9,"Disabled service blocked fallback");
    bridge.enabled=true;bridge.applicationInfo.enabled=false;owner(input);
    down(200085,10000);up(200085,10100);check(commands.size()==10,"Disabled app blocked fallback");
    context.pm.services.clear();ServiceInfo gd=new ServiceInfo();context.pm.services.put("com.geely.desktop.VehicleVoiceService",gd);owner(input);
    check(activity(input,1,200085,11000,0,false) && commands.size()==10,"GD desktop did not take priority");
    context.pm.services.clear();activity(input,0,200085,12000,0,false);activity(input,1,200085,12100,0,false);
    check(commands.size()==11,"Uninstalled controller blocked fallback");
    input.setTransportEnabled(false);
    check(!activity(input,1,200085,13000,0,false),"Factory ownership was intercepted without an external controller");
    input.close();check(!input.handleMediaSessionKey(new KeyEvent(1,85,14000,0,false)),"Closed input still consumed keys");
    System.out.println("PASS external owner priority in foreground/background and factory AMS; service/app disable, stop, uninstall fallback; MODE/volume unchanged");
  }
}`,
}

try {
  files['com/guichaguri/trackplayer/service/LxSteeringInput.java'] = fs.readFileSync(source, 'utf8')
  const names = Object.entries(files).map(([name, text]) => {
    const file = path.join(directory, name)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, text)
    return file
  })
  for (const [command, args] of [['javac', ['-Xlint:none', '-d', directory, ...names]], ['java', ['-cp', directory, 'com.guichaguri.trackplayer.service.SteeringCheck']]]) {
    const result = spawnSync(command, args, { stdio: 'inherit' })
    assert.equal(result.status, 0, command + ' native steering replay failed')
  }
  if (!process.env.LX_STEERING_SOURCE) {
    const root = 'node_modules/react-native-track-player/android/src/main/java/com/guichaguri/trackplayer/'
    const buttons = fs.readFileSync(root + 'service/metadata/ButtonEvents.java', 'utf8')
    const activity = fs.readFileSync('android/app/src/main/java/com/lxnetease/music/mobile/MainActivity.java', 'utf8')
    assert.match(activity, /return MusicManager.handleLxSteeringKey\(event\) \|\| super.dispatchKeyEvent\(event\)/)
    assert.doesNotMatch(activity, /case 200085|command = "togglePlay"/)
    assert.doesNotMatch(buttons, /hasLxExternalMedia\(\)\) return super.onMediaButtonEvent/)
    for (const [method, command] of [['onPlay', 'PLAY'], ['onPause', 'PAUSE'], ['onSkipToNext', 'NEXT'], ['onSkipToPrevious', 'PREVIOUS']]) {
      assert.match(buttons, new RegExp('public void ' + method + '\\(\\) \\{\\s*if \\(manager.getMetadata\\(\\).dispatchLxExternalTransport\\("' + command + '"\\)\\) return;'))
    }
    console.log('PASS foreground uses shared input; four explicit MediaSession transport commands remain available during hardware yield')
  }
} finally {
  assert.ok(directory.startsWith(path.join(os.tmpdir(), 'lx-steering-')))
  fs.rmSync(directory, { recursive: true, force: true })
}
