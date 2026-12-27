package com.lxnetease.music.mobile.glshader;

import java.util.ArrayList;

/** Bounded four-colour quantizer; output is perceptual OkLab, never sRGB. */
public final class CoverPalette {
  private CoverPalette() {}
  public static float[] defaults() {
    return fromPixels(new int[] {0xff314553, 0xff526362, 0xff45364f, 0xff26313d});
  }
  public static float[] lab(int color) {
    double r=linear((color >> 16) & 255), g=linear((color >> 8) & 255), b=linear(color & 255);
    double l=Math.cbrt(0.4122214708*r+0.5363325363*g+0.0514459929*b);
    double m=Math.cbrt(0.2119034982*r+0.6806995451*g+0.1073969566*b);
    double s=Math.cbrt(0.0883024619*r+0.2817188376*g+0.6299787005*b);
    return new float[] {(float)(0.2104542553*l+0.7936177850*m-0.0040720468*s),
      (float)(1.9779984951*l-2.4285922050*m+0.4505937099*s),
      (float)(0.0259040371*l+0.7827717662*m-0.8086757660*s)};
  }
  private static double linear(int c) { double v=c/255.0; return v<=0.04045?v/12.92:Math.pow((v+0.055)/1.055,2.4); }
  public static float[] fromPixels(int[] pixels) {
    int[] counts=new int[512]; long[][] sums=new long[512][3];
    for (int color:pixels) {
      if ((color >>> 24)<128) continue;
      int r=(color>>16)&255,g=(color>>8)&255,b=color&255;
      int bucket=((r>>5)<<6)|((g>>5)<<3)|(b>>5);
      counts[bucket]++; sums[bucket][0]+=r; sums[bucket][1]+=g; sums[bucket][2]+=b;
    }
    ArrayList<Integer> buckets=new ArrayList<>();
    for(int i=0;i<counts.length;i++) if(counts[i]>0) buckets.add(i);
    if(buckets.isEmpty()) return defaults();
    buckets.sort((a,b)->Integer.compare(counts[b],counts[a]));
    ArrayList<float[]> chosen=new ArrayList<>();
    for(int bucket:buckets) {
      int n=counts[bucket];
      float[] value=lab(0xff000000|((int)(sums[bucket][0]/n)<<16)|((int)(sums[bucket][1]/n)<<8)|(int)(sums[bucket][2]/n));
      boolean distinct=true;
      for(float[] old:chosen) if(distance(value,old)<0.055f) { distinct=false; break; }
      if(distinct) chosen.add(value);
      if(chosen.size()==4) break;
    }
    float[] result=new float[12];
    for(int i=0;i<4;i++) System.arraycopy(chosen.get(i%chosen.size()),0,result,i*3,3);
    return result;
  }
  private static float distance(float[] a,float[] b) {
    float sum=0; for(int i=0;i<3;i++) sum+=(a[i]-b[i])*(a[i]-b[i]); return (float)Math.sqrt(sum);
  }
}
