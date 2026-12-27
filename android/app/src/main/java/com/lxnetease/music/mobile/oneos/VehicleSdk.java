package com.lxnetease.music.mobile.oneos;

import android.content.Context;
import dalvik.system.PathClassLoader;
import java.io.File;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;

/** Load the vehicle interfaces supplied by the installed firmware. */
public final class VehicleSdk {
  private static final String[] JARS = {
    "/system/framework/ecarx.car.jar", "/system/framework/autolink.adapterservice.jar",
    "/system/framework/ecarx.adaptapi.jar", "/system/framework/ecarx.xui.adaptapi.jar"
  };
  private static ClassLoader loader;

  private VehicleSdk() {}

  public static synchronized Class<?> load(Context context, String name) throws ClassNotFoundException {
    if (loader == null) {
      StringBuilder paths = new StringBuilder();
      for (String path : JARS) {
        if (!new File(path).canRead()) continue;
        if (paths.length() > 0) paths.append(File.pathSeparator);
        paths.append(path);
      }
      ClassLoader parent = context.getApplicationContext().getClassLoader();
      loader = paths.length() == 0 ? parent : new PathClassLoader(paths.toString(), parent);
    }
    return Class.forName(name, true, loader);
  }

  public static Object invoke(Method method, Object target, Object... args) throws ReflectiveOperationException {
    try {
      return method.invoke(target, args);
    } catch (InvocationTargetException error) {
      Throwable cause = error.getCause();
      if (cause instanceof RuntimeException) throw (RuntimeException) cause;
      if (cause instanceof LinkageError) throw (LinkageError) cause;
      throw error;
    }
  }
}
