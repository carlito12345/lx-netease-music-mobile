import android.content.Context;
import android.content.ContextWrapper;
import android.os.Looper;
import org.json.*;
import java.io.*;
import java.lang.reflect.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.*;

/** Runs only in an owned Android emulator via app_process, against the actual R8 APK. */
public final class NativePluginCheck {
  static Class<?> type;
  static Object store, progress;
  static JSONObject mapping;
  static final JSONArray cases = new JSONArray();
  static Object call(String original, Object... values) throws Exception {
    String name = mapping.getJSONObject("methods").getString(original);
    for (Method method : type.getDeclaredMethods()) if (method.getName().equals(name) && method.getParameterCount() == values.length) {
      boolean matches=true;
      for(int i=0;i<values.length;i++) if(values[i]!=null && !method.getParameterTypes()[i].isInstance(values[i])) { matches=false; break; }
      if(!matches) continue;
      method.setAccessible(true);
      try { return method.invoke(store, values); }
      catch (InvocationTargetException error) { throw (Exception)error.getCause(); }
    }
    throw new NoSuchMethodException(original);
  }
  static JSONObject state() throws Exception { return new JSONObject((String)call("snapshot")); }
  static JSONObject plugin(String id) throws Exception {
    JSONArray installed = state().getJSONArray("installed");
    for (int i=0;i<installed.length();i++) if (installed.getJSONObject(i).getString("id").equals(id)) return installed.getJSONObject(i);
    return null;
  }
  static void check(boolean value, String message) { if (!value) throw new AssertionError(message); }
  static void record(String name) { cases.put(name); System.out.println("PASS " + name); }
  static void install(File file) throws Exception { call("importFile", file.toURI().toString(), progress); }
  public static void main(String[] args) {
    try {
      check("1".equals(Class.forName("android.os.SystemProperties").getMethod("get",String.class).invoke(null,"ro.kernel.qemu")), "Owned emulator required");
      if (Looper.getMainLooper()==null) Looper.prepareMainLooper();
      File metadata = new File(args[0]), inputs = new File(args[1]), storage = new File(args[2]);
      check(storage.getCanonicalPath().startsWith("/data/local/tmp/lx-plugin62-") || storage.getCanonicalPath().equals("/data/user/0/com.lxmusic.car"), "Unexpected fixture storage");
      mapping = new JSONObject(new String(Files.readAllBytes(metadata.toPath()), StandardCharsets.UTF_8));
      Class<?> activity = Class.forName("android.app.ActivityThread");
      Method systemMain=activity.getDeclaredMethod("systemMain"); systemMain.setAccessible(true);
      Object thread=systemMain.invoke(null);
      Context system = (Context)activity.getMethod("getSystemContext").invoke(thread);
      Context application=system.createPackageContext("com.lxmusic.car", Context.CONTEXT_INCLUDE_CODE | Context.CONTEXT_IGNORE_SECURITY);
      Context fixture = new ContextWrapper(application) {
        @Override public Context getApplicationContext() { return this; }
        @Override public File getFilesDir() { File value=new File(storage,"files"); value.mkdirs(); return value; }
        @Override public File getCacheDir() { File value=new File(storage,"cache"); value.mkdirs(); return value; }
      };
      ClassLoader loader=application.getClassLoader();
      type=Class.forName(mapping.getString("class"),true,loader);
      Class<?> progressType=Class.forName(mapping.getString("progress"),true,loader);
      progress=Proxy.newProxyInstance(loader,new Class<?>[]{progressType},(proxy,method,values)->null);
      if (mapping.getJSONObject("methods").has("get")) store=call("get",fixture);
      else { Constructor<?> constructor=type.getDeclaredConstructor(Context.class); constructor.setAccessible(true); store=constructor.newInstance(fixture); }
      String mode=args.length>3?args[3]:"check";
      JSONArray inputCatalog=new JSONObject(new String(Files.readAllBytes(new File(inputs,"packages.json").toPath()), StandardCharsets.UTF_8)).getJSONArray("plugins");
      int baseVersion=0;
      for(int i=0;i<inputCatalog.length();i++) if(inputCatalog.getJSONObject(i).getString("id").equals("equalizer.graphic")) baseVersion=inputCatalog.getJSONObject(i).getInt("version");
      if (!mode.equals("seed")) check(baseVersion>0,"EQ fixture revision");
      File catalogueCache=new File(fixture.getFilesDir(),"lx-plugins-v1/catalog.json");
      if(mode.equals("check")) Files.write(catalogueCache.toPath(),Files.readAllBytes(new File(inputs,"catalog-old.json").toPath()));
      if(mode.equals("persist")) Files.write(catalogueCache.toPath(),"{damaged cache".getBytes(StandardCharsets.UTF_8));
      if(mode.equals("future")) Files.write(catalogueCache.toPath(),Files.readAllBytes(new File(inputs,"catalog-future.json").toPath()));
      JSONArray listed=state().getJSONArray("catalog");
      if(mode.equals("future")) { check(listed.getJSONObject(0).getString("name").equals("Private catalogue cache fixture"),"Newer signed cached catalogue"); record("newer signed catalogue cache wins"); }
      else if (!mode.equals("seed")) {
        check(listed.getJSONObject(0).getString("name").equals(inputCatalog.getJSONObject(0).getString("name")),"Stale cached catalogue cannot replace host seed");
        for(int i=0;i<listed.length();i++) if(listed.getJSONObject(i).getString("id").equals("equalizer.graphic")) check(listed.getJSONObject(i).getInt("version")==baseVersion,"Old/damaged cache must preserve host catalogue");
        record(mode.equals("persist")?"damaged catalogue cache falls back to signed seed":"old catalogue cache cannot downgrade host seed");
      }
      if (mode.equals("check")) {
        check(state().getJSONArray("catalog").length()==inputCatalog.length(),"Every independent catalogue entry");
        check(!state().getJSONArray("catalog").toString().contains("visual.folia"),"Folia retired"); record("signed catalogue and Folia removal");
        check(state().getJSONArray("installed").length()==0,"Use a new isolated fixture directory");
        install(new File(inputs,"equalizer.graphic-"+baseVersion+".lxpack"));
        check(plugin("equalizer.graphic").getInt("version")==baseVersion,"Native current activation");
        check(((File)call("runtimeFile","equalizer.graphic")).isFile(),"Verified code entry"); record("AES-GCM import and signed runtime entry");
        for (String name:new String[]{"bad-signature","bad-cipher","bad-path","bad-host","bad-sdk","bad-feature","missing-eq-entry","truncated","appended"}) {
          File invalidFixture=new File(inputs,name+".lxpack");check(invalidFixture.isFile(),"Rejection fixture missing: "+name);
          boolean rejected=false;
          try { install(invalidFixture); } catch (Exception expected) { rejected=true; }
          check(rejected,"Reject "+name); check(plugin("equalizer.graphic").getInt("version")==baseVersion,"Preserve current after "+name);
          record("reject "+name+" and retain installed revision");
        }
        install(new File(inputs,"upgrade.lxpack"));
        check(plugin("equalizer.graphic").getInt("version")==baseVersion+1 && plugin("equalizer.graphic").getBoolean("rollback"),"Upgrade and previous revision");
        File code=(File)call("runtimeFile","equalizer.graphic"); byte[] valid=Files.readAllBytes(code.toPath());
        try {
          Files.write(code.toPath(),new byte[]{1}); boolean rejected=false;
          try { call("runtimeFile","equalizer.graphic"); } catch(Exception expected) { rejected=true; }
          check(rejected,"Recheck activated runtime digest");
        } finally { Files.write(code.toPath(),valid); }
        record("runtime digest recheck before execution");
        boolean rejected=false;
        try { install(new File(inputs,"downgrade.lxpack")); } catch(Exception expected) { rejected=true; }
        check(rejected,"Reject accidental downgrade");
        call("rollback","equalizer.graphic"); check(plugin("equalizer.graphic").getInt("version")==baseVersion,"Rollback current");
        record("native upgrade rollback and downgrade protection");
        call("remove","equalizer.graphic"); check(plugin("equalizer.graphic")==null,"Native removal"); record("native removal");
      }
      if (mode.equals("check") || mode.equals("seed")) for(int i=0;i<inputCatalog.length();i++) {
        JSONObject item=inputCatalog.getJSONObject(i); System.out.println("IMPORT " + item.getString("id")); install(new File(inputs,item.getString("filename")));
      }
      check(state().getJSONArray("installed").length()==inputCatalog.length(),"Every independent package activates");
      for(int i=0;i<inputCatalog.length();i++) {
        JSONObject item=inputCatalog.getJSONObject(i), active=plugin(item.getString("id"));
        check(active!=null && active.getInt("version")==item.getInt("version"),"Installed version: "+item.getString("id"));
      }
      if (mode.equals("check")) {
        call("remove","visual.cover-ring");
        check(plugin("visual.cover-ring")==null && plugin("visual.particle-lyrics")!=null && plugin("visual.recommendation-wall")!=null,"Removing one visual function preserves other functions");
        for(int i=0;i<inputCatalog.length();i++) if(inputCatalog.getJSONObject(i).getString("id").equals("visual.cover-ring")) install(new File(inputs,inputCatalog.getJSONObject(i).getString("filename")));
        record("independent removal preserves particle lyrics and recommendation wall");
        boolean retiredRejected=false;try { install(new File(inputs,"retired-bundle.lxpack")); } catch(Exception expected) { retiredRejected=true; }
        check(retiredRejected,"Retired category bundle rejected");record("retired category bundle cannot return");
        String file=(String)call("loadFont","font.longcang"); check(new File(file).isFile(),"Android typeface parser and registration");
      }
      record(mode.equals("check") || mode.equals("seed")?"all independent packages through Android installer":"offline registry after fresh process");
      File report=new File(storage,"native-check-"+mode+".json");
      Files.write(report.toPath(),new JSONObject().put("cases",cases).put("installed",inputCatalog.length()).put("realR8Apk",true).put("mode",mode).toString(2).getBytes(StandardCharsets.UTF_8));
      System.out.println("NATIVE_PLUGIN_CHECK_OK"); System.exit(0);
    } catch(Throwable error) { error.printStackTrace(); System.exit(1); }
  }
}
